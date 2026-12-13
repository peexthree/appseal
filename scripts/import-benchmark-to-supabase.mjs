import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL?.startsWith("postgres")) return process.env.DATABASE_URL;
  for (const f of [".env.prod.tmp", ".env.local", ".env"]) {
    if (!fs.existsSync(f)) continue;
    const text = fs.readFileSync(f, "utf8");
    const m = text.match(/^DATABASE_URL=["']?(postgres(?:ql)?:\/\/[^"'\r\n]+)["']?/m);
    if (m) return m[1];
  }
  return null;
}

const url = loadDatabaseUrl();
if (!url) {
  console.error("DATABASE_URL not found");
  process.exit(1);
}

const dir = path.resolve("scripts/benchmark_data");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
console.log(`Found ${files.length} JSON files in ${dir}`);

const sql = postgres(url, { prepare: false, max: 3, connect_timeout: 15 });

const BATCH = 500;
let batch = [];
let inserted = 0;
let skipped = 0;

async function flush() {
  if (!batch.length) return;
  const rows = batch;
  batch = [];
  await sql`
    insert into scans ${sql(
      rows,
      "id",
      "host",
      "score",
      "grade",
      "is_public",
      "lang",
      "platform",
      "started_at",
      "finished_at",
    )}
    on conflict (id) do nothing
  `;
  inserted += rows.length;
}

try {
  for (let i = 0; i < files.length; i++) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(dir, files[i]), "utf8"));
      if (
        !raw ||
        raw.status !== "done" ||
        !raw.id ||
        !raw.host ||
        !raw.grade ||
        typeof raw.score !== "number"
      ) {
        skipped++;
        continue;
      }
      const host = String(raw.host).toLowerCase().replace(/^www\./, "");
      batch.push({
        id: String(raw.id),
        host,
        score: Math.max(0, Math.min(100, Math.round(raw.score))),
        grade: String(raw.grade),
        is_public: true,
        lang: raw.lang ? String(raw.lang) : "ru",
        platform: typeof raw.platform === "string" ? raw.platform : null,
        started_at: raw.startedAt ? new Date(raw.startedAt) : null,
        finished_at: raw.finishedAt ? new Date(raw.finishedAt) : new Date(),
      });
      if (batch.length >= BATCH) {
        await flush();
        if (inserted % 5000 === 0) {
          console.log(`Processed ${i + 1}/${files.length} (sent ${inserted}, skipped ${skipped})`);
        }
      }
    } catch {
      skipped++;
    }
  }
  await flush();

  const [totals] = await sql`
    select count(*)::int as scans, count(distinct host)::int as hosts
    from scans
    where is_public and grade is not null
  `;
  console.log(`DONE! Sent ${inserted}, skipped ${skipped}. Supabase totals:`, totals);
} finally {
  await sql.end();
}
