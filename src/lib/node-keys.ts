/**
 * Appseal Node pack settlement - the bridge between a settled pack payment
 * ($5 / $15) and the Windows node's /internal/bot/* endpoints.
 *
 * What a pack does: it tops up the chat's newest active key, so the buyer
 * keeps the config already pasted into Cursor; with no active key a fresh one
 * is issued. Either way the outcome is pinned under node:done:{paymentId}
 * (30d) and every replay - the buyer's "check payment" press, a provider
 * webhook retry, the monitor-tick - serves that record without touching the
 * node again. A 90s SET NX claim only serialises concurrent callers and is
 * short on purpose: a caller that dies mid-flight never blocks a paid pack,
 * the next one re-claims. The node is idempotent on its side too - a top-up
 * carries the payment id as its transaction note and is never applied twice.
 *
 * Node offline at payment time: the pack parks in the node:retry hash and
 * monitor-tick retries it every half hour until the key lands; the owner is
 * alerted once per payment.
 *
 * Delivery: the key only ever travels as a Telegram message into the buyer's
 * own chat. Redis holds it for the 30-day delivery window (re-show on
 * request); the ledger never does.
 */

import type { BotLang } from "./telegram-bot.ts";
import { botNodeGuideText, botNodeNewText, botNodeTopupText } from "./telegram-bot.ts";
import { redisCommand } from "./passes.ts";
import { sendTelegramAlert, sendTelegramMessage } from "./telegram.ts";

/** prepaid pack sizes: the USD amount lands on the key balance */
export type NodePackSize = 5 | 15;

/** YooKassa price per pack (RUB, the provider wants a decimal string) */
export const NODE_PACK_RUB: Record<NodePackSize, string> = { 5: "490.00", 15: "1490.00" };

export const CHAT_RE = /^[A-Za-z0-9_-]{3,64}$/;
// node key ids are UUIDs; anything odd never travels back to the node
const KEY_ID_RE = /^[A-Za-z0-9-]{8,64}$/;

const DONE_TTL_SECONDS = 30 * 86_400;
const CLAIM_TTL_SECONDS = 90;
const RETRY_HASH = "node:retry";
const RETRY_MAX_AGE_MS = 30 * 86_400_000;
const RETRY_BATCH = 20;
const HTTP_TIMEOUT_MS = 10_000;
const POLL_TRIES = 5;
const POLL_DELAY_MS = 1000;
// literal on purpose (same rule as the bot route's HOSTED_ORIGIN): a literal
// URL keeps the outbound fetch SSRF-scannable
const ISSUE_KEY_URL = "https://mcp.appseal.online/internal/bot/issue-key";
const LIST_KEYS_URL = "https://mcp.appseal.online/internal/bot/list-keys";
const TOPUP_KEY_URL = "https://mcp.appseal.online/internal/bot/topup-key";
const DETACH_CHAT_URL = "https://mcp.appseal.online/internal/bot/detach-chat";

export interface NodeKeyInfo {
  id: string;
  keyPrefix: string;
  label: string;
  balanceUsdMicros: number;
  totalSpentMicros?: number | null;
  isActive: boolean;
  createdAt?: number | null;
  lastUsedAt?: number | null;
}

export type NodeSettleResult =
  | { state: "new"; rawKey: string; balanceUsd: number }
  | { state: "topup"; keyPrefix: string; addedUsd: number; balanceUsd: number }
  | { state: "pending" }
  | { state: "error"; message: string };

/** everything a (re)delivery needs - also the shape parked in node:retry */
export interface NodePackRef {
  paymentId: string;
  chatId: string;
  amountUsd: NodePackSize;
  lang: BotLang;
}

function nodeSecret(): string {
  return (process.env.NODE_BOT_SECRET ?? "").trim();
}

/** every bot-issued key is labeled with the chat it belongs to */
export function nodeKeyLabel(chatId: string): string {
  return `TG ${chatId}`;
}

function usd(micros: number): number {
  return Math.round(micros) / 1_000_000;
}

async function nodeCall<T>(
  url: string,
  body: Record<string, unknown>,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const secret = nodeSecret();
  if (!secret) return { ok: false, error: "node secret missing" };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Node-Bot-Secret": secret },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => null)) as
      | (Record<string, unknown> & { ok?: boolean; error?: string })
      | null;
    if (!res.ok || !data || data.ok !== true) {
      return { ok: false, error: data?.error ?? `HTTP ${res.status}` };
    }
    return { ok: true, data: data as T };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Fresh trial key ($0.50). The node creates a NEW key on every call - the
 *  caller owns the once-per-chat guard. */
export async function issueTrialNodeKey(
  chatId: string,
  amountUsd = 0.5,
): Promise<{ ok: true; rawKey: string } | { ok: false; error: string }> {
  const res = await nodeCall<{ rawKey?: string }>(ISSUE_KEY_URL, {
    label: nodeKeyLabel(chatId),
    amount_usd: amountUsd,
  });
  if (!res.ok) return { ok: false, error: res.error };
  return res.data.rawKey
    ? { ok: true, rawKey: res.data.rawKey }
    : { ok: false, error: "node returned no key" };
}

/** Keys issued under this chat's label (newest first). null = the node or the
 *  secret is unavailable - callers answer honestly instead of "no keys". */
export async function listNodeKeys(chatId: string): Promise<NodeKeyInfo[] | null> {
  const res = await nodeCall<{ keys?: NodeKeyInfo[] }>(LIST_KEYS_URL, { label: nodeKeyLabel(chatId) });
  if (!res.ok) return null;
  return Array.isArray(res.data.keys) ? res.data.keys : [];
}

/** 152-FZ self-service deletion on the node side: the chat id is dropped from
 *  the key labels while the keys themselves keep working. */
export async function detachNodeChat(chatId: string): Promise<boolean> {
  const res = await nodeCall(DETACH_CHAT_URL, { label: nodeKeyLabel(chatId) });
  return res.ok;
}

async function readDone(paymentId: string): Promise<NodeSettleResult | null> {
  const raw = await redisCommand<string>(["GET", `node:done:${paymentId}`]);
  if (!raw) return null;
  try {
    const done = JSON.parse(raw) as NodeSettleResult;
    return done.state === "new" || done.state === "topup" ? done : null;
  } catch {
    return null;
  }
}

async function claimPayment(paymentId: string): Promise<"ok" | "taken" | "down"> {
  const key = `node:claim:${paymentId}`;
  // redisCommand folds "key exists" and "store unreachable" into the same
  // null - the follow-up GET tells them apart, because a store hiccup must
  // never park a paid pack
  if ((await redisCommand<string>(["SET", key, "1", "NX", "EX", String(CLAIM_TTL_SECONDS)])) === "OK") return "ok";
  return (await redisCommand<string>(["GET", key])) ? "taken" : "down";
}

async function applyNodePack(ref: NodePackRef): Promise<NodeSettleResult> {
  const label = nodeKeyLabel(ref.chatId);
  const listed = await nodeCall<{ keys?: NodeKeyInfo[] }>(LIST_KEYS_URL, { label });
  if (!listed.ok) return { state: "error", message: listed.error };
  // newest active key wins (the list arrives created_at DESC); the id is
  // validated before it is sent back to the node
  const target = (listed.data.keys ?? []).find(
    (k) => k && k.isActive === true && typeof k.id === "string" && KEY_ID_RE.test(k.id),
  );
  if (target) {
    // the payment id rides as the transaction note: the node never applies
    // the same top-up twice
    const top = await nodeCall<{ keyPrefix?: string; balanceUsdMicros?: number }>(TOPUP_KEY_URL, {
      id: target.id,
      amount_usd: ref.amountUsd,
      note: `tg-pack:${ref.paymentId}`,
    });
    if (!top.ok) return { state: "error", message: top.error };
    return {
      state: "topup",
      keyPrefix: top.data.keyPrefix ?? target.keyPrefix,
      addedUsd: ref.amountUsd,
      balanceUsd: usd(Number(top.data.balanceUsdMicros ?? 0)),
    };
  }
  const issued = await nodeCall<{ rawKey?: string }>(ISSUE_KEY_URL, { label, amount_usd: ref.amountUsd });
  if (!issued.ok) return { state: "error", message: issued.error };
  if (!issued.data.rawKey) return { state: "error", message: "node returned no key" };
  return { state: "new", rawKey: issued.data.rawKey, balanceUsd: ref.amountUsd };
}

/** Settle one paid pack against the node (idempotent by payment id).
 *  wait=true (the buyer pressed "check payment") polls the pinned record for
 *  a few seconds when another caller is issuing right now. */
export async function settleNodePack(ref: NodePackRef, opts: { wait?: boolean } = {}): Promise<NodeSettleResult> {
  const done = await readDone(ref.paymentId);
  if (done) return done;
  const claim = await claimPayment(ref.paymentId);
  if (claim === "taken") {
    if (opts.wait) {
      for (let i = 0; i < POLL_TRIES; i++) {
        await new Promise((r) => setTimeout(r, POLL_DELAY_MS));
        const pinned = await readDone(ref.paymentId);
        if (pinned) return pinned;
      }
    }
    return { state: "pending" };
  }
  try {
    const result = await applyNodePack(ref);
    if (result.state === "new" || result.state === "topup") {
      await redisCommand([
        "SET",
        `node:done:${ref.paymentId}`,
        JSON.stringify(result),
        "EX",
        String(DONE_TTL_SECONDS),
      ]);
    }
    return result;
  } finally {
    if (claim === "ok") await redisCommand(["DEL", `node:claim:${ref.paymentId}`]).catch(() => null);
  }
}

/** The buyer-facing card for a settled pack. */
export async function deliverNodePack(
  ref: NodePackRef,
  result: NodeSettleResult,
): Promise<boolean> {
  if (result.state === "new") {
    const sent = await sendTelegramMessage(
      ref.chatId,
      botNodeNewText(ref.lang, result.rawKey, result.balanceUsd),
      undefined,
      "HTML",
    );
    // the other-clients guide is a bonus: its failure never reads as "no key"
    await sendTelegramMessage(ref.chatId, botNodeGuideText(ref.lang, result.rawKey), undefined, "HTML");
    return sent;
  }
  if (result.state === "topup") {
    return sendTelegramMessage(
      ref.chatId,
      botNodeTopupText(ref.lang, result.keyPrefix, result.addedUsd, result.balanceUsd),
      undefined,
      "HTML",
    );
  }
  return false;
}

/** Settle + deliver. Automatic callers (webhook, return page, tick) share a
 *  once-per-payment send guard so the buyer is not pinged twice when two
 *  triggers land together; the buyer's own "check payment" press passes
 *  resend=true. A failed settlement parks the pack for monitor-tick and
 *  alerts the owner once. */
export async function settleAndDeliverNodePack(
  ref: NodePackRef,
  opts: { wait?: boolean; resend?: boolean } = {},
): Promise<NodeSettleResult> {
  const result = await settleNodePack(ref, opts);
  if (result.state === "new" || result.state === "topup") {
    const first = opts.resend
      ? "OK"
      : await redisCommand<string>(["SET", `node:sent:${ref.paymentId}`, "1", "NX", "EX", String(DONE_TTL_SECONDS)]);
    if (first === "OK") await deliverNodePack(ref, result);
    await redisCommand(["HDEL", RETRY_HASH, ref.paymentId]);
    return result;
  }
  if (result.state === "error") {
    await parkNodeRetry(ref);
    // one alert per payment, not one per half hour
    const alertOnce = await redisCommand<string>([
      "SET",
      `node:alerted:${ref.paymentId}`,
      "1",
      "NX",
      "EX",
      String(DONE_TTL_SECONDS),
    ]);
    if (alertOnce === "OK") {
      void sendTelegramAlert(
        `⚠️ Appseal Node: оплата прошла, ключ не выдан\n` +
          `🧾 Платёж: ${ref.paymentId}\n` +
          `💬 Чат покупателя: ${ref.chatId}\n` +
          `💰 Пак: $${ref.amountUsd}\n` +
          `Причина: ${result.message}\n` +
          `Ретрай каждые 30 мин. Выдать вручную: Appseal Node → Settings → API Keys.`,
      );
    }
  }
  return result;
}

async function parkNodeRetry(ref: NodePackRef): Promise<void> {
  await redisCommand(["HSET", RETRY_HASH, ref.paymentId, JSON.stringify({ ...ref, ts: Date.now() })]).catch(
    () => null,
  );
}

/** monitor-tick side duty: settle whatever parked while the node was down. */
export async function retryParkedNodePacks(): Promise<{ attempted: number; delivered: number }> {
  const all = await redisCommand<Record<string, string>>(["HGETALL", RETRY_HASH]);
  if (!all) return { attempted: 0, delivered: 0 };
  const out = { attempted: 0, delivered: 0 };
  const now = Date.now();
  for (const [paymentId, raw] of Object.entries(all).slice(0, RETRY_BATCH)) {
    let ref: (NodePackRef & { ts?: number }) | null = null;
    try {
      ref = JSON.parse(raw) as NodePackRef & { ts?: number };
    } catch {
      ref = null;
    }
    // a pack nobody could deliver for 30 days is dropped with the record:
    // the owner was alerted on day one and holds the payment id
    if (!ref || typeof ref.ts !== "number" || now - ref.ts > RETRY_MAX_AGE_MS) {
      await redisCommand(["HDEL", RETRY_HASH, paymentId]);
      continue;
    }
    if (!CHAT_RE.test(ref.chatId ?? "") || (ref.amountUsd !== 5 && ref.amountUsd !== 15)) {
      await redisCommand(["HDEL", RETRY_HASH, paymentId]);
      continue;
    }
    out.attempted += 1;
    const result = await settleAndDeliverNodePack({
      paymentId,
      chatId: ref.chatId,
      amountUsd: ref.amountUsd,
      lang: ref.lang === "en" ? "en" : "ru",
    });
    if (result.state === "new" || result.state === "topup") out.delivered += 1;
  }
  return out;
}

/** Buyer language for the delivery card: the purchase carries it through the
 *  provider metadata (YooKassa) or the invoice marker (Lava). */
export function nodeLang(value: unknown): BotLang {
  return value === "en" ? "en" : "ru";
}

/** "node5:<chatId>[:<lang>]" invoice marker (Lava has no metadata field, the
 *  pack kind and the destination chat ride in the invoice->host map). */
export function parseNodeMarker(marker: string): { pack: NodePackSize; chatId: string; lang: BotLang } | null {
  const m = marker.match(/^node(5|15):([A-Za-z0-9_-]{3,64})(?::(ru|en))?$/);
  if (!m) return null;
  return { pack: m[1] === "15" ? 15 : 5, chatId: m[2], lang: m[3] === "en" ? "en" : "ru" };
}

export function isNodeKind(kind: unknown): kind is "node5" | "node15" {
  return kind === "node5" || kind === "node15";
}

export function nodePackOfKind(kind: "node5" | "node15"): NodePackSize {
  return kind === "node15" ? 15 : 5;
}
