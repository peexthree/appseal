/**
 * Durable store (Supabase Postgres), optional by design: every helper is a
 * no-op unless DATABASE_URL is set. Redis stays the hot path (quotas, locks,
 * pass gating, registry feed); this module is the "eternal memory":
 * scan archive (findings outlive the 7-day Redis TTL), purchase ledger,
 * pass mirror, API-token mirror.
 *
 * All helpers swallow errors and resolve to null - a DB outage must never
 * break the scan or payment flows it piggybacks on.
 *
 * 152-FZ: only non-personal references are written (tg chat id, payment id,
 * domain, grade). No emails, no names.
 */

import postgres from "postgres";
import type { ScanResult } from "../scanner/types.ts";
import type { PassRecord } from "../passes.ts";

const DDL_STATEMENTS = [
  `create table if not exists users (
     tg_chat_id text primary key,
     lang text default 'ru',
     created_at timestamptz not null default now()
   )`,
  `create table if not exists scans (
     id text primary key,
     host text not null,
     score integer not null default 0,
     grade text not null,
     is_public boolean not null default true,
     lang text,
     platform text,
     result jsonb,
     started_at timestamptz,
     finished_at timestamptz not null default now()
   )`,
  `create index if not exists scans_host_finished_idx on scans (host, finished_at desc)`,
  `create table if not exists purchases (
     payment_id text primary key,
     provider text not null,
     plan text not null,
     amount numeric,
     currency text,
     tg_chat_id text,
     status text not null default 'pending',
     created_at timestamptz not null default now()
   )`,
  `create table if not exists passes (
     host text primary key,
     chat_id text,
     kind text not null,
     purchase_id text,
     days integer,
     expires_at timestamptz not null,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists passes_expires_idx on passes (expires_at desc)`,
  `create table if not exists api_tokens (
     token_hash text primary key,
     chat_id text not null,
     plan text not null default 'pro',
     created_at timestamptz not null default now(),
     expires_at timestamptz,
     revoked_at timestamptz
   )`,
  `create table if not exists reviews (
     id uuid primary key default gen_random_uuid(),
     name text not null,
     rating integer not null,
     host text,
     body text not null,
     lang text not null default 'ru',
     status text not null default 'pending',
     featured boolean not null default false,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists reviews_status_idx on reviews (status, created_at desc)`,
  // fresh installs get the column from the create-table above; already
  // provisioned tables (migration 0001) pick it up here - both idempotent
  `alter table reviews add column if not exists featured boolean not null default false`,
];

// tables that carry RLS (see below) - the pre-check in ensureSchema reads
// pg_class instead of re-issuing these ALTERs on every cold start
const RLS_TABLES = ["users", "scans", "purchases", "passes", "api_tokens", "reviews"];

// RLS on every table: the Supabase anon key (REST API) gets deny-all -
// this app only reads/writes through the direct server-side connection,
// which runs as the table owner and bypasses RLS. Kept separate from the
// base DDL because these are the statements the cold-start pre-check skips.
const RLS_DDL = RLS_TABLES.map(
  (t) => `alter table ${t} enable row level security`,
);

let client: postgres.Sql | null = null;
let schemaReady = false;
// one shared DDL promise: concurrent first queries must not race CREATE INDEX
let schemaPromise: Promise<void> | null = null;

export function isDbEnabled(): boolean {
  const url = process.env.DATABASE_URL ?? "";
  // only a real Postgres URL enables the store: a template placeholder
  // (file:./db/custom.db) or a REST url must degrade to "no database"
  return url.startsWith("postgres://") || url.startsWith("postgresql://");
}

function db(): postgres.Sql | null {
  const url = process.env.DATABASE_URL;
  if (!url || !isDbEnabled()) return null;
  if (!client) {
    try {
      // prepare: false - required behind the Supabase transaction pooler;
      // a small pool keeps serverless instances inside connection limits
      client = postgres(url, { prepare: false, max: 5, idle_timeout: 20, connect_timeout: 10 });
    } catch {
      client = null;
    }
  }
  return client;
}

// RLS statements run on every cold start unless pre-checked away: each
// `alter table ... enable row level security` takes an AccessExclusiveLock,
// and a burst of cold lambda instances would queue behind each other's
// ALTERs (the "DDL storm"). The pre-check below reads relrowsecurity (no
// locks, one round trip) and only ALTERs tables that still need it.
async function ensureSchema(sql: postgres.Sql): Promise<void> {
  if (schemaReady) return;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      // which RLS ALTERs are still needed? (relnamespace pinned to public -
      // Supabase keeps its own auth.users with RLS already on; relkind 'r'
      // excludes views). Steady state: zero ALTERs, no exclusive locks.
      let needRls: Set<string>;
      try {
        const on = (await sql`
          select relname from pg_class
          where relrowsecurity and relkind = 'r'
            and relnamespace = 'public'::regnamespace
            and relname in ${sql(RLS_TABLES)}
        `) as Array<{ relname: string }>;
        needRls = new Set(RLS_TABLES.filter((t) => !on.some((row) => row.relname === t)));
      } catch {
        needRls = new Set(RLS_TABLES); // pre-check failed: run the full set
      }
      const stmts = [...DDL_STATEMENTS, ...RLS_DDL.filter((_, i) => needRls.has(RLS_TABLES[i]))];
      for (const stmt of stmts) {
        await sql.unsafe(stmt);
      }
    })()
      .then(() => {
        schemaReady = true;
      })
      .catch((e) => {
        schemaPromise = null; // a failed attempt may be retried on the next query
        throw e;
      });
  }
  await schemaPromise;
}

/** DDL + liveness probe for the migrate script and healthz. */
export async function ensureSchemaNow(): Promise<{ ok: boolean; detail: string }> {
  const sql = db();
  if (!sql) return { ok: false, detail: "DATABASE_URL not set" };
  try {
    await ensureSchema(sql);
    await sql`select 1`;
    return { ok: true, detail: "schema ready" };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

/** Archive one finished scan (full findings JSONB) - the durable twin of the
 *  7-day Redis record. Called from the scan pipeline after runScan. The scan
 *  engine reports grade as a plain string, so the archive input relaxes the
 *  union - the column is text anyway. */
export async function archiveScan(
  scan: Omit<ScanResult, "grade"> & { grade: string },
  isPublic: boolean,
): Promise<boolean> {
  const sql = db();
  if (!sql) return false;
  try {
    await ensureSchema(sql);
    const platform = typeof scan.platform === "string" ? scan.platform : null;
    await sql`
      insert into scans (id, host, score, grade, is_public, lang, platform, result, started_at, finished_at)
      values (${scan.id}, ${scan.host}, ${scan.score}, ${scan.grade}, ${isPublic}, ${scan.lang ?? null},
              ${platform}, ${sql.json(scan)}, ${scan.startedAt}, ${scan.finishedAt})
      on conflict (id) do update set
        score = excluded.score, grade = excluded.grade, is_public = excluded.is_public,
        result = excluded.result, finished_at = excluded.finished_at
    `.execute();
    return true;
  } catch (e) {
    console.error("[db] archiveScan failed:", e instanceof Error ? e.message : String(e));
    return false;
  }
}

/** Lightweight public scan insert for batch registry ingest (no heavy result JSONB). */
export async function archiveRegistryEntry(entry: {
  id: string;
  host: string;
  score: number;
  grade: string;
  ts: number;
  platform?: string;
}): Promise<boolean> {
  const sql = db();
  if (!sql) return false;
  try {
    await ensureSchema(sql);
    const finishedAt = new Date(entry.ts);
    await sql`
      insert into scans (id, host, score, grade, is_public, platform, finished_at)
      values (${entry.id}, ${entry.host}, ${entry.score}, ${entry.grade}, true, ${entry.platform ?? null}, ${finishedAt})
      on conflict (id) do nothing
    `.execute();
    return true;
  } catch (e) {
    console.error("[db] archiveScan failed:", e instanceof Error ? e.message : String(e));
    return false;
  }
}

export interface GradeMovementRow {
  host: string;
  grade: string;
  ts: number;
}

/**
 * Scan history for the /stats rescan-dynamics block: one row per public scan
 * of every host that was scanned more than once, newest first. The registry
 * list keeps a bounded window, so real first-to-last grade movement (including
 * the pre-registry rescans) has to come from the durable scans archive.
 * Null on no-database or query failure - the caller falls back to the
 * registry-window computation.
 */
export async function gradeMovementRows(): Promise<GradeMovementRow[] | null> {
  const sql = db();
  if (!sql) return null;
  try {
    await ensureSchema(sql);
    const rows = await sql`
      with multi as (
        select host from scans
        where is_public and grade is not null and finished_at is not null
        group by host having count(*) > 1
      )
      select s.host, s.grade, s.finished_at
      from scans s
      join multi m on m.host = s.host
      where s.is_public and s.grade is not null and s.finished_at is not null
      order by s.finished_at desc
      limit 20000
    `;
    return rows.map((r) => ({
      host: String(r.host),
      grade: String(r.grade),
      ts: new Date(r.finished_at).getTime(),
    }));
  } catch {
    return null;
  }
}

export interface HostScanRow {
  id: string;
  host: string;
  score: number;
  grade: string;
  ts: number;
}

/**
 * Public scan history of one host, oldest first - the /verified profile
 * chart. Replaces the full-registry scan the page used to do (the 16k+-entry
 * LRANGE per profile view) with an indexed per-host query. Null on
 * no-database or query failure, so the caller can fall back to Redis.
 */
export async function hostScanHistory(host: string, limit = 20): Promise<HostScanRow[] | null> {
  const sql = db();
  if (!sql) return null;
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select id, host, score, grade, finished_at
      from scans
      where host = ${host} and is_public and grade is not null
      order by finished_at asc
      limit ${limit}
    `;
    return rows.map((r) => ({
      id: String(r.id),
      host: String(r.host),
      score: Number(r.score),
      grade: String(r.grade),
      ts: new Date(r.finished_at).getTime(),
    }));
  } catch {
    return null;
  }
}

export interface DbRegistryRow {
  id: string;
  host: string;
  grade: string;
  score: number;
  ts: number;
  desc?: string;
  platform?: string;
}

/**
 * Public registry feed straight from Postgres (lightweight columns only, no
 * full findings JSONB). Offloads the heavy catalog reads from Upstash Redis
 * (10 GB/mo bandwidth cap) onto Supabase Postgres. Returns null when DB is
 * disabled or unreachable so the caller can fall back to Redis/file.
 */
export async function listRegistryFromDb(limit: number): Promise<DbRegistryRow[] | null> {
  const sql = db();
  if (!sql) return null;
  try {
    await ensureSchema(sql);
    // Cap to 2000 recent rows and avoid touching the TOASTed `result` JSONB
    // column so serverless cold starts stay fast (<200ms).
    const cap = Math.max(1, Math.min(2000, limit));
    const rows = await sql`
      select id, host, grade, score, platform, finished_at
      from scans
      where is_public and grade is not null and finished_at is not null
      order by finished_at desc
      limit ${cap}
    `;
    return rows.map((r) => ({
      id: String(r.id),
      host: String(r.host),
      grade: String(r.grade),
      score: Number(r.score),
      ts: new Date(r.finished_at as string).getTime(),
      ...(r.platform ? { platform: String(r.platform) } : {}),
    }));
  } catch {
    return null;
  }
}

/** Indexed latest public scan for one canonical host (Postgres fallback when Redis misses). */
export async function getLatestHostFromDb(host: string): Promise<DbRegistryRow | null> {
  const sql = db();
  if (!sql) return null;
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select id, host, grade, score, platform,
             coalesce(result->>'pageDesc', result->>'pageTitle') as descr,
             finished_at
      from scans
      where host = ${host} and is_public and grade is not null
      order by finished_at desc
      limit 1
    `;
    const r = rows[0];
    if (!r) return null;
    return {
      id: String(r.id),
      host: String(r.host),
      grade: String(r.grade),
      score: Number(r.score),
      ts: new Date(r.finished_at as string).getTime(),
      ...(r.descr ? { desc: String(r.descr) } : {}),
      ...(r.platform ? { platform: String(r.platform) } : {}),
    };
  } catch {
    return null;
  }
}

/** Durable scan lookup by id (serves reports after Redis 7-day TTL or Redis reset). */
export async function getScanFromDb(id: string): Promise<ScanResult | null> {
  const sql = db();
  if (!sql) return null;
  try {
    await ensureSchema(sql);
    const rows = await sql`select result from scans where id = ${id} limit 1`;
    const r = rows[0];
    if (!r || !r.result) return null;
    return (typeof r.result === "string" ? JSON.parse(r.result) : r.result) as ScanResult;
  } catch {
    return null;
  }
}

/** Aggregate public totals from Postgres (fallback when Redis counters are empty/reset). */
export async function getLiveTotalsFromDb(): Promise<{ scans: number; hosts: number } | null> {
  const sql = db();
  if (!sql) return null;
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select count(*)::int as scans, count(distinct host)::int as hosts
      from scans
      where is_public and grade is not null
    `;
    const r = rows[0];
    if (!r) return null;
    const scans = Number(r.scans) || 0;
    const hosts = Number(r.hosts) || 0;
    return scans || hosts ? { scans, hosts } : null;
  } catch {
    return null;
  }
}

export interface DbLiveStats {
  scans: number;
  sites: number;
  grades: Map<string, number>;
  scoresFlat: string[];
  hours: number[];
  days30: number[];
}

const STATS_DB_CACHE_MS = 60_000;
let statsDbCache: { at: number; value: DbLiveStats | null } | null = null;

/**
 * Full /stats aggregates from Supabase Postgres (totals, grade distribution,
 * score histogram, 24h & 30d activity pulse). Cached in-process for 10 min
 * and bounded with a 4s timeout so /stats never hangs on cold starts.
 */
export async function getStatsFromDb(): Promise<DbLiveStats | null> {
  if (statsDbCache && Date.now() - statsDbCache.at < STATS_DB_CACHE_MS) {
    return statsDbCache.value;
  }
  const sql = db();
  if (!sql) return null;
  try {
    await ensureSchema(sql);
    const run = async (): Promise<DbLiveStats | null> => {
      const [totalsRows, gradeRows, scoreRows, hourRows, dayRows] = await Promise.all([
        sql`
          select count(*)::int as scans, count(distinct host)::int as sites
          from scans
          where is_public and grade is not null
        `,
        sql`
          select grade, count(*)::int as cnt
          from scans
          where is_public and grade is not null
          group by grade
        `,
        sql`
          select score, count(*)::int as cnt
          from scans
          where is_public and grade is not null and score between 0 and 100
          group by score
        `,
        sql`
          select date_trunc('hour', finished_at at time zone 'UTC') as bucket, count(*)::int as cnt
          from scans
          where is_public and grade is not null and finished_at >= now() - interval '24 hours'
          group by 1
        `,
        sql`
          select date_trunc('day', finished_at at time zone 'UTC') as bucket, count(*)::int as cnt
          from scans
          where is_public and grade is not null and finished_at >= now() - interval '30 days'
          group by 1
        `,
      ]);

      const t = totalsRows[0];
      const scans = Number(t?.scans) || 0;
      const sites = Number(t?.sites) || 0;
      if (scans <= 0) return null;

      const grades = new Map<string, number>();
      for (const r of gradeRows) {
        if (r.grade) grades.set(String(r.grade), Number(r.cnt) || 0);
      }

      const scoresFlat: string[] = [];
      for (const r of scoreRows) {
        scoresFlat.push(String(r.score), String(r.cnt));
      }

      const now = new Date();
      const hourMap = new Map<string, number>();
      for (const r of hourRows) {
        const d = new Date(r.bucket as string);
        const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}-${d.getUTCHours()}`;
        hourMap.set(key, Number(r.cnt) || 0);
      }
      const hours = Array.from({ length: 24 }, (_, i) => {
        const d = new Date(now.getTime() - (23 - i) * 3600 * 1000);
        const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}-${d.getUTCHours()}`;
        return hourMap.get(key) ?? 0;
      });

      const dayMap = new Map<string, number>();
      for (const r of dayRows) {
        const d = new Date(r.bucket as string);
        const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
        dayMap.set(key, Number(r.cnt) || 0);
      }
      const days30 = Array.from({ length: 30 }, (_, i) => {
        const d = new Date(now.getTime() - (29 - i) * 24 * 3600 * 1000);
        const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
        return dayMap.get(key) ?? 0;
      });

      return { scans, sites, grades, scoresFlat, hours, days30 };
    };

    const value = await Promise.race([
      run(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
    if (value) statsDbCache = { at: Date.now(), value };
    return value;
  } catch {
    return null;
  }
}

export interface PurchaseLedgerRow {
  paymentId: string;
  provider: "yookassa" | "lava";
  plan: "lpass" | "lpro" | "lpack" | "node5" | "node15";
  amount?: number | null;
  currency?: string | null;
  chatId?: string | null;
  status: "pending" | "succeeded" | "canceled";
}

/** Purchase ledger, upserted by payment id: the webhook sets the final status,
 *  the invoice-creation path records "pending" first. Idempotent on replays. */
export async function ledgerPurchase(row: PurchaseLedgerRow): Promise<boolean> {
  const sql = db();
  if (!sql) return false;
  try {
    await ensureSchema(sql);
    await sql`
      insert into purchases (payment_id, provider, plan, amount, currency, tg_chat_id, status)
      values (${row.paymentId}, ${row.provider}, ${row.plan}, ${row.amount ?? null},
              ${row.currency ?? null}, ${row.chatId ?? null}, ${row.status})
      on conflict (payment_id) do update set
        status = excluded.status, tg_chat_id = coalesce(excluded.tg_chat_id, purchases.tg_chat_id)
    `.execute();
    return true;
  } catch (e) {
    console.error("[db] archiveScan failed:", e instanceof Error ? e.message : String(e));
    return false;
  }
}

/** Pass mirror: one row per host, the latest purchase wins. Redis stays the
 *  gating source; this row feeds expiry queries and the audit trail. */
export async function mirrorPass(record: PassRecord): Promise<boolean> {
  const sql = db();
  if (!sql) return false;
  try {
    await ensureSchema(sql);
    const kind = record.days === 30 ? "pro" : record.days === 7 ? "launch" : "launch";
    await sql`
      insert into passes (host, kind, purchase_id, days, expires_at)
      values (${record.host}, ${kind}, ${record.paymentId}, ${record.days ?? null}, ${record.until})
      on conflict (host) do update set
        kind = excluded.kind, purchase_id = excluded.purchase_id,
        days = excluded.days, expires_at = excluded.expires_at
    `.execute();
    return true;
  } catch (e) {
    console.error("[db] archiveScan failed:", e instanceof Error ? e.message : String(e));
    return false;
  }
}

export async function saveApiTokenRow(
  tokenHash: string,
  chatId: string,
  expiresAt: string,
): Promise<boolean> {
  const sql = db();
  if (!sql) return false;
  try {
    await ensureSchema(sql);
    await sql`
      insert into api_tokens (token_hash, chat_id, expires_at)
      values (${tokenHash}, ${chatId}, ${expiresAt})
      on conflict (token_hash) do update set chat_id = excluded.chat_id, expires_at = excluded.expires_at
    `.execute();
    return true;
  } catch (e) {
    console.error("[db] archiveScan failed:", e instanceof Error ? e.message : String(e));
    return false;
  }
}

/** PG fallback for token lookup (Redis is the primary, see api-tokens.ts). */
export async function findApiTokenRow(
  tokenHash: string,
): Promise<{ chatId: string; expiresAt: string | null } | null> {
  const sql = db();
  if (!sql) return null;
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select chat_id, expires_at from api_tokens
      where token_hash = ${tokenHash} and revoked_at is null
      and (expires_at is null or expires_at > now())
      limit 1
    `;
    const r = rows[0];
    return r ? { chatId: String(r.chat_id), expiresAt: r.expires_at ? String(r.expires_at) : null } : null;
  } catch {
    return null;
  }
}

/** Self-service deletion (the bot /delete command): wipe the chat from users,
 *  sever the chat id from the purchase ledger (the payment_id/amount/currency
 *  row stays for the 3-year tax retention, now non-personal), drop passes and
 *  api tokens bound to the chat. Scan rows are domain-keyed (never personal)
 *  and stay; domain owners can opt out via robots.txt / registry removal.
 *  Returns true when every statement ran - the caller reports partial failure
 *  honestly if the DB was unreachable. */
export async function deleteUserData(chatId: string): Promise<boolean> {
  const sql = db();
  if (!sql) return false;
  try {
    await ensureSchema(sql);
    await sql`delete from users where tg_chat_id = ${chatId}`.execute();
    await sql`update purchases set tg_chat_id = null where tg_chat_id = ${chatId}`.execute();
    await sql`delete from api_tokens where chat_id = ${chatId}`.execute();
    await sql`delete from passes where chat_id = ${chatId}`.execute();
    return true;
  } catch (e) {
    console.error("[db] archiveScan failed:", e instanceof Error ? e.message : String(e));
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Reviews: visitor testimonials, moderated before they go public      */
/* ------------------------------------------------------------------ */

export interface ReviewInput {
  name: string;
  rating: number;
  host?: string | null;
  body: string;
  lang?: "ru" | "en";
}

/** Queue one review for moderation; returns its id (the Telegram approval
 *  buttons carry it), or null when the DB is off / the insert failed. */
export async function insertReview(row: ReviewInput): Promise<string | null> {
  const sql = db();
  if (!sql) return null;
  try {
    await ensureSchema(sql);
    const rows = await sql`
      insert into reviews (name, rating, host, body, lang)
      values (${row.name}, ${row.rating}, ${row.host ?? null}, ${row.body}, ${row.lang ?? "ru"})
      returning id
    `.execute();
    const r = rows[0];
    return r ? String(r.id) : null;
  } catch {
    return null;
  }
}

export interface PublicReview {
  id: string;
  name: string;
  rating: number;
  host: string | null;
  body: string;
  lang: string;
  featured: boolean;
  createdAt: string;
}

/** The showcase: pinned reviews first, then newest first. */
export async function listApprovedReviews(limit = 12): Promise<PublicReview[]> {
  const sql = db();
  if (!sql) return [];
  try {
    await ensureSchema(sql);
    const rows = await sql`
      select id, name, rating, host, body, lang, featured, created_at
      from reviews where status = 'approved'
      order by featured desc, created_at desc limit ${Math.max(1, Math.min(50, limit))}
    `;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      rating: Number(r.rating),
      host: r.host ? String(r.host) : null,
      body: String(r.body),
      lang: String(r.lang ?? "ru"),
      featured: Boolean(r.featured),
      createdAt: new Date(r.created_at as string).toISOString(),
    }));
  } catch {
    return [];
  }
}

/** Telegram moderation verdict: approved/rejected, re-decidable (a moderator
 *  may change their mind - the showcase always mirrors the latest verdict). */
export async function updateReviewStatus(id: string, status: "approved" | "rejected"): Promise<boolean> {
  const sql = db();
  if (!sql) return false;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  try {
    await ensureSchema(sql);
    const rows = await sql`
      update reviews set status = ${status} where id = ${id}
    `.execute();
    return rows.count > 0;
  } catch {
    return false;
  }
}

/** Moderator's showcase pin (the third ⭐ button on the Telegram alert):
 *  featured reviews lead the showcase and the landing strip. */
export async function setReviewFeatured(id: string, featured: boolean): Promise<boolean> {
  const sql = db();
  if (!sql) return false;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  try {
    await ensureSchema(sql);
    const rows = await sql`
      update reviews set featured = ${featured} where id = ${id} and status = 'approved'
    `.execute();
    return rows.count > 0;
  } catch {
    return false;
  }
}

/** Housekeeping (pipeline-tick): drop rejected reviews after the retention
 *  window stated in /legal (14 days). Returns the removed count. */
export async function deleteRejectedReviews(olderThanDays = 14): Promise<number> {
  const sql = db();
  if (!sql) return 0;
  try {
    await ensureSchema(sql);
    const rows = await sql`
      delete from reviews
      where status = 'rejected' and created_at < now() - (${olderThanDays} || ' days')::interval
      returning id
    `.execute();
    return rows.length;
  } catch {
    return 0;
  }
}
