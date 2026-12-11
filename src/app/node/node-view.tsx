"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CopyCode } from "../fixes/copy-code";
import { useLang } from "@/lib/use-lang";
import { CodeXml, Globe, Lock, ShieldCheck, Sparkles, Zap } from "@/components/icons/appseal-icons";

interface NodeHealth {
  online: boolean;
  status: string;
  available: boolean;
  queue_depth?: number;
  network?: string;
  version?: string;
}

const MCP_ENDPOINT = "https://mcp.appseal.online/mcp";
const MCP_MANIFEST = "https://mcp.appseal.online/.well-known/mcp.json";

const API_KEY_CONFIG_JSON = `{
  "mcpServers": {
    "appseal-node": {
      "type": "streamable-http",
      "url": "https://mcp.appseal.online/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_APPSEAL_KEY"
      }
    }
  }
}`;

const X402_FETCH_SNIPPET = `import { wrapFetchWithPayment } from "@x402/fetch";

// 1. POST /mcp -> 402 Payment Required
// 2. Sign EIP-3009 USDC transfer on Base (eip155:8453)
// 3. Retry with _meta["x402/payment"]
const paidFetch = wrapFetchWithPayment(fetch, signer);
const res = await paidFetch("https://mcp.appseal.online/mcp", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "win_gpu_browser_qa", arguments: { url: "https://example.com" } }
  })
});`;

const AGENT_SPEC = `SERVICE: Appseal Node (MCP Server)
TRANSPORT: Streamable HTTP (JSON-RPC 2.0)
ENDPOINT: https://mcp.appseal.online/mcp
DISCOVERY: https://mcp.appseal.online/.well-known/mcp.json
HEALTH: https://mcp.appseal.online/health
DEMO_SANDBOX: POST https://mcp.appseal.online/demo/run (3/day per IP, 30/hr global)
AUTH_MODES:
  1. Bearer API Key: Authorization: Bearer <asn_live_...> (prepaid $5 / $15 packs)
  2. x402 v2: USDC on Base (eip155:8453), pay-per-call
FREE_METHODS: initialize, ping, tools/list, server/discover
FLAGSHIP_TOOLS:
  - win_office_fidelity_qa ($0.04 + $0.005/page): Native MS Office COM (DOCX/XLSX/PPTX) formula recalc + renders
  - win_doc_convert ($0.03): Native MS Office COM conversion (PDF/HTML/TXT/CSV)
  - win_office_template_fill ($0.035): Fill {{variable}} placeholders in DOCX/XLSX + export PDF
  - win_gpu_browser_qa ($0.03 + $0.01/action): Real Windows Chrome/Edge + Direct3D WebGL, FPS, screenshots
  - win_local_gpu_media ($0.02+): NVIDIA NVENC video trim/subtitles, faster-whisper CUDA, PDF OCR`;

const FLAGSHIP_TOOLS = [
  {
    name: "win_office_fidelity_qa",
    price: "$0.04 + $0.005/page",
    badge: "MS Office COM",
    ru: "Нативный движок Microsoft Office (Word, Excel, PowerPoint): полный пересчёт сложных формул (#REF!, #DIV/0!, #NAME?), проверка шрифтов и попиксельный рендер страниц.",
    en: "Native Microsoft Office COM engine (Word, Excel, PowerPoint): full formula recalculation (#REF!, #DIV/0!, #NAME?), font warnings, and pixel-accurate renders.",
    sample: `{
  "file_type": "xlsx",
  "page_count": 3,
  "formula_errors": [],
  "font_substitutions": [],
  "rendered_pages": [{ "page_index": 1, "image_webp_base64": "[attached as MCP image block]" }]
}`,
  },
  {
    name: "win_doc_convert",
    price: "$0.03 flat",
    badge: "Office → PDF/CSV",
    ru: "Конвертация DOCX, XLSX и PPTX через настоящий Microsoft Office COM (в PDF, HTML, TXT или CSV) без поехавшей вёрстки LibreOffice.",
    en: "Converts DOCX, XLSX, or PPTX via genuine Microsoft Office COM (to PDF, HTML, TXT, or CSV) without LibreOffice layout drift.",
    sample: `{
  "source_type": "pptx",
  "target_format": "pdf",
  "size_bytes": 482190,
  "download_artifact_url": "https://mcp.appseal.online/artifacts/job-123/output.pdf"
}`,
  },
  {
    name: "win_office_template_fill",
    price: "$0.035 flat",
    badge: "DOCX/XLSX Template",
    ru: "Заполняет {{переменные}} в шаблонах Word и Excel через MS Office COM, пересчитывает формулы и отдаёт готовый документ + PDF.",
    en: "Fills {{variable}} placeholders in DOCX/XLSX templates via MS Office COM, recalculates formulas, and returns doc + PDF URLs.",
    sample: `{
  "file_type": "docx",
  "replacements_applied": 7,
  "filled_doc_url": "https://mcp.appseal.online/artifacts/job-456/filled.docx",
  "rendered_pdf_url": "https://mcp.appseal.online/artifacts/job-456/filled.pdf"
}`,
  },
  {
    name: "win_gpu_browser_qa",
    price: "$0.03 + $0.01/action",
    badge: "Direct3D 11 · WebGL",
    ru: "Реальный десктопный Chrome/Edge на Windows с аппаратным WebGL, системными шрифтами, замером FPS, поиском перекрытий и скриншотами.",
    en: "Real desktop Windows Chrome/Edge with hardware WebGL, genuine Windows fonts, rAF FPS telemetry, occlusion detection, and screenshots.",
    sample: `{
  "http_status": 200,
  "webgl_renderer": "ANGLE (NVIDIA GeForce RTX, Direct3D11)",
  "avg_fps": 59.8,
  "overlapping_elements": 0,
  "screenshot_webp_base64": "[attached as MCP image block]"
}`,
  },
  {
    name: "win_local_gpu_media",
    price: "$0.02+",
    badge: "NVENC · CUDA Whisper",
    ru: "Аппаратная нарезка видео и вшивание субтитров через NVIDIA NVENC, транскрибация faster-whisper на CUDA с таймкодами и OCR сканов PDF.",
    en: "NVIDIA NVENC video trimming & subtitle burning, faster-whisper CUDA transcription with word timestamps, and scanned PDF OCR.",
    sample: `{
  "mode": "transcribe",
  "duration_seconds": 42.6,
  "detected_language": "en",
  "segments": [{ "start": 0.0, "end": 3.4, "text": "Welcome to Appseal Node." }]
}`,
  },
] as const;

const UTILITY_TOOLS = [
  { name: "win_ssl_dns_headers_inspect", price: "$0.01", ru: "TLS-сертификат, DNS (A/AAAA/MX/TXT), редиректы и CSP/HSTS (<500 мс)", en: "TLS cert, DNS records, redirect chain & security headers (<500ms)" },
  { name: "win_js_render_markdown", price: "$0.015", ru: "Рендер SPA/защищённых сайтов в Chrome/Edge и выдача чистого Markdown", en: "Render SPA/protected sites in Windows Chrome/Edge to clean Markdown" },
  { name: "win_image_pipeline", price: "$0.015", ru: "Ресайз, WebP/AVIF/PNG/JPEG, удаление EXIF, резкость (libvips/sharp)", en: "Resize, WebP/AVIF/PNG/JPEG, EXIF strip & sharpen (libvips/sharp)" },
  { name: "win_html_to_pdf", price: "$0.02+", ru: "Печатный PDF из URL или HTML с @media print и шрифтами Windows", en: "Print-ready PDF from URL or HTML with @media print & Windows fonts" },
  { name: "win_video_storyboard", price: "$0.02", ru: "Метаданные ffprobe + 2–12 ключевых кадров видео в одной WebP-сетке", en: "ffprobe metadata + 2-12 keyframes in a single WebP storyboard grid" },
  { name: "win_dom_table_scraper", price: "$0.02", ru: "Извлечение HTML-таблиц (<table>), JSON-LD и OpenGraph в JSON", en: "Extract HTML <table> arrays, JSON-LD & OpenGraph as structured JSON" },
  { name: "win_image_watermark_and_collage", price: "$0.02", ru: "Склейка 2–9 картинок в WebP-коллаж с водяным знаком", en: "Combine 2-9 images into a WebP grid collage with watermark" },
  { name: "win_website_perf_audit", price: "$0.035", ru: "Core Web Vitals (TTFB, FCP, LCP, CLS), вес ресурсов и SEO-аудит", en: "Core Web Vitals (TTFB, FCP, LCP, CLS), asset breakdown & SEO audit" },
  { name: "win_visual_diff_qa", price: "$0.04", ru: "Попиксельное сравнение двух URL (до/после) + WebP-карта отличий", en: "Pixel-level visual diff between two URLs + highlighted WebP diff" },
  { name: "win_page_full_pack", price: "$0.05", ru: "Композит: Markdown + Core Web Vitals + SEO/A11y + WebP-скриншот", en: "All-in-one: Markdown + Core Web Vitals + SEO/A11y + WebP screenshot" },
] as const;

export function NodeView() {
  const lang = useLang();
  const [health, setHealth] = useState<NodeHealth | null>(null);
  const [connectTab, setConnectTab] = useState<"apikey" | "x402">("apikey");
  const [openSample, setOpenSample] = useState<string | null>(null);

  // Try Live sandbox state
  const [demoTool, setDemoTool] = useState<"win_website_perf_audit" | "win_gpu_browser_qa">("win_website_perf_audit");
  const [demoUrl, setDemoUrl] = useState("https://example.com");
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoResult, setDemoResult] = useState<{ ok: boolean; data: unknown } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/node-health")
      .then((r) => r.json())
      .then((d: NodeHealth) => {
        if (active) setHealth(d);
      })
      .catch(() => {
        if (active) setHealth({ online: false, status: "offline", available: false });
      });
    return () => {
      active = false;
    };
  }, []);

  async function runDemo(e: React.FormEvent) {
    e.preventDefault();
    setDemoLoading(true);
    setDemoResult(null);
    try {
      const res = await fetch("https://mcp.appseal.online/demo/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: demoTool,
          arguments:
            demoTool === "win_gpu_browser_qa"
              ? { url: demoUrl.trim(), viewport: "1366x768", wait_ms: 1000, include_screenshot: true }
              : { url: demoUrl.trim(), viewport: "1366x768", include_screenshot: true },
        }),
      });
      const json = await res.json();
      setDemoResult({ ok: Boolean(json.ok), data: json.ok ? json.result : json.error || json });
    } catch (err: unknown) {
      setDemoResult({ ok: false, data: String(err) });
    } finally {
      setDemoLoading(false);
    }
  }

  const isOnline = health?.online && health?.available;
  const demoObj =
    demoResult?.ok && typeof demoResult.data === "object" && demoResult.data !== null
      ? (demoResult.data as Record<string, unknown>)
      : null;
  const demoScreenshot = typeof demoObj?.screenshot_webp_base64 === "string" ? demoObj.screenshot_webp_base64 : null;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-24 sm:px-6 sm:pt-28">
      {/* 1. Hero + Live Status */}
      <section className="relative">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            {lang === "ru" ? "Appseal Node · Windows MCP + API Keys + x402" : "Appseal Node · Windows MCP + API Keys + x402"}
          </span>
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs ${
              health === null
                ? "border-slate-700 bg-slate-900/70 text-slate-400"
                : isOnline
                  ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                  : "border-amber-400/30 bg-amber-400/10 text-amber-300"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health === null ? "bg-slate-500" : isOnline ? "animate-pulse bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {health === null
              ? lang === "ru" ? "Проверка..." : "Checking..."
              : isOnline
                ? `${lang === "ru" ? "Нода онлайн" : "Node Online"} · ${lang === "ru" ? "Очередь" : "Queue"}: ${health.queue_depth ?? 0}`
                : lang === "ru" ? "Нода офлайн" : "Node Offline"}
          </span>
        </div>

        <h1 className="font-display mt-5 text-3xl font-extrabold leading-tight tracking-tight text-slate-50 sm:text-5xl">
          {lang === "ru" ? "Нативный Windows-узел для " : "Native Windows Execution Node for "}
          <span className="appseal-gradient-text">
            {lang === "ru" ? "Cursor, Claude и ИИ-агентов" : "Cursor, Claude & AI Agents"}
          </span>
        </h1>

        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-300">
          {lang === "ru"
            ? "Облачные Linux-контейнеры слепнут на WebGL, ломают формулы Excel/PowerPoint и не имеют GPU. Подключайте Appseal Node по API-ключу (от $5) или по x402 USDC на Base — 15 инструментов без подписок."
            : "Cloud Linux containers fail on WebGL, break Excel/PowerPoint formulas, and lack local GPUs. Connect Appseal Node via Bearer API Key (from $5) or x402 USDC on Base — 15 tools, zero subscriptions."}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a href="#try-live" className="btn-premium inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold text-[#090d16]">
            <Zap className="h-4 w-4" />
            {lang === "ru" ? "Попробовать бесплатно" : "Try Free Sandbox"}
          </a>
          <a
            href="#connect"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-5 py-2.5 text-sm font-bold text-slate-100 transition hover:border-sky-400/50 hover:text-sky-300"
          >
            <CodeXml className="h-4 w-4 text-sky-400" />
            {lang === "ru" ? "Получить API-ключ / x402" : "Get API Key / x402"}
          </a>
        </div>
      </section>

      {/* 2. Before / After Proof */}
      <section className="mt-14">
        <h2 className="text-xl font-bold text-slate-100 sm:text-2xl">
          {lang === "ru" ? "Почему Linux-контейнеров недостаточно" : "Why Linux Containers Fall Short"}
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="appseal-card rounded-xl border border-rose-500/20 p-5">
            <span className="rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-300">
              {lang === "ru" ? "Обычный Linux / LibreOffice" : "Cloud Linux / LibreOffice"}
            </span>
            <ul className="mt-3 space-y-2 text-sm text-slate-300">
              <li>• {lang === "ru" ? "Сложные формулы Excel не пересчитываются или падают в #NAME?" : "Complex Excel formulas fail to recalculate or return #NAME?"}</li>
              <li>• {lang === "ru" ? "Шрифты Calibri/Segoe UI заменяются, таблицы и слайды едут" : "Windows fonts get substituted; tables and slides shift"}</li>
              <li>• {lang === "ru" ? "Headless Chromium без GPU падает на WebGL / 3D / антибот-проверках" : "Software-rendered headless Chromium fails on WebGL / 3D scenes"}</li>
            </ul>
          </div>
          <div className="appseal-card rounded-xl border border-emerald-500/25 p-5">
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
              Appseal Node (Windows + Office COM + Direct3D)
            </span>
            <ul className="mt-3 space-y-2 text-sm text-slate-200">
              <li>• {lang === "ru" ? "Нативный Microsoft Office COM с полным CalculateFullRebuild()" : "Genuine Microsoft Office COM with full CalculateFullRebuild()"}</li>
              <li>• {lang === "ru" ? "Попиксельный рендер DOCX/XLSX/PPTX с родными шрифтами Windows" : "Pixel-accurate DOCX/XLSX/PPTX renders with native Windows fonts"}</li>
              <li>• {lang === "ru" ? "Реальный Desktop Chrome/Edge с Direct3D 11 WebGL и замером FPS" : "Real Desktop Chrome/Edge with Direct3D 11 WebGL & rAF FPS telemetry"}</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 3. Try Live Sandbox */}
      <section id="try-live" className="mt-14 scroll-mt-24">
        <div className="appseal-glass-outer rounded-2xl border border-sky-400/25 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-slate-100">
                {lang === "ru" ? "Интерактивная песочница (Try Live)" : "Interactive Sandbox (Try Live)"}
              </h2>
              <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                {lang === "ru"
                  ? "До 3 бесплатных вызовов в сутки на IP. Реальный запуск на Windows-ноде без регистрации."
                  : "Up to 3 free calls/day per IP. Real execution on the Windows node, no signup required."}
              </p>
            </div>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 font-mono text-[11px] text-emerald-300">
              Free Sandbox
            </span>
          </div>

          <form onSubmit={runDemo} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <select
              value={demoTool}
              onChange={(e) => setDemoTool(e.target.value as "win_website_perf_audit" | "win_gpu_browser_qa")}
              className="rounded-lg border border-slate-700 bg-[#070b13] px-3 py-2.5 font-mono text-xs text-slate-100"
            >
              <option value="win_website_perf_audit">win_website_perf_audit</option>
              <option value="win_gpu_browser_qa">win_gpu_browser_qa</option>
            </select>
            <input
              type="url"
              required
              value={demoUrl}
              onChange={(e) => setDemoUrl(e.target.value)}
              placeholder="https://example.com"
              className="flex-1 rounded-lg border border-slate-700 bg-[#070b13] px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={demoLoading}
              className="btn-premium inline-flex shrink-0 items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold text-[#090d16] disabled:opacity-60"
            >
              {demoLoading ? (lang === "ru" ? "Выполняется..." : "Running...") : lang === "ru" ? "Запустить тест" : "Run Test"}
            </button>
          </form>

          {demoResult && (
            <div className="mt-4 space-y-3 rounded-xl border border-slate-800 bg-[#070b13] p-4">
              {demoScreenshot && (
                <img
                  src={demoScreenshot}
                  alt="Appseal Node Live Screenshot"
                  className="max-h-72 w-auto rounded-lg border border-slate-800"
                />
              )}
              <pre className="max-h-64 overflow-auto font-mono text-xs text-slate-300">
                {JSON.stringify(
                  demoObj ? { ...demoObj, screenshot_webp_base64: demoScreenshot ? "[rendered above]" : null } : demoResult.data,
                  null,
                  2,
                )}
              </pre>
            </div>
          )}
        </div>
      </section>

      {/* 4. 5 Flagship Windows Tools */}
      <section className="mt-14">
        <h2 className="text-xl font-bold text-slate-100 sm:text-2xl">
          {lang === "ru" ? "5 флагманских Windows-инструментов" : "5 Flagship Windows Tools"}
        </h2>
        <p className="mt-1.5 text-sm text-slate-400">
          {lang === "ru"
            ? "Уникальные возможности Windows-железа, которые невозможно дёшево повторить в облачном Linux."
            : "Unique Windows capabilities that cannot be reliably or cheaply replicated in cloud Linux."}
        </p>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {FLAGSHIP_TOOLS.map((tool) => {
            const isOpen = openSample === tool.name;
            return (
              <div key={tool.name} className="appseal-card flex flex-col justify-between rounded-xl p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <code className="font-mono text-sm font-bold text-sky-300">{tool.name}</code>
                    <span className="rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-300">
                      {tool.price}
                    </span>
                  </div>
                  <span className="mt-2 inline-block rounded bg-slate-800/90 px-2 py-0.5 font-mono text-[11px] text-slate-400">
                    {tool.badge}
                  </span>
                  <p className="mt-3 text-sm leading-relaxed text-slate-300">{tool[lang]}</p>
                </div>

                <div className="mt-4 border-t border-slate-800/80 pt-3">
                  <button
                    type="button"
                    onClick={() => setOpenSample(isOpen ? null : tool.name)}
                    className="font-mono text-xs font-semibold text-sky-400 hover:text-sky-300"
                  >
                    {isOpen
                      ? lang === "ru" ? "Скрыть пример ответа ▲" : "Hide sample response ▲"
                      : lang === "ru" ? "Пример ответа ▼" : "Sample response ▼"}
                  </button>
                  {isOpen && (
                    <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-800 bg-[#070b13] p-3 font-mono text-[11px] text-slate-300">
                      <code>{tool.sample}</code>
                    </pre>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Other 10 Utilities (Compact) */}
      <section className="mt-14">
        <h2 className="text-xl font-bold text-slate-100 sm:text-2xl">
          {lang === "ru" ? "Дополнительные 10 утилит" : "10 Additional Utilities"}
        </h2>
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-800/80 bg-[#070b13]/70">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Tool</th>
                <th className="px-4 py-3">{lang === "ru" ? "Цена" : "Price"}</th>
                <th className="px-4 py-3">{lang === "ru" ? "Назначение" : "Description"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {UTILITY_TOOLS.map((u) => (
                <tr key={u.name} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-2.5 font-mono text-xs font-semibold text-sky-300">{u.name}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-emerald-300">{u.price}</td>
                  <td className="px-4 py-2.5 text-slate-300">{u[lang]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 6. Connect (2 Tabs: API Key vs x402) */}
      <section id="connect" className="mt-14 scroll-mt-24">
        <h2 className="text-xl font-bold text-slate-100 sm:text-2xl">
          {lang === "ru" ? "Подключение за 1 минуту" : "Connect in 1 Minute"}
        </h2>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setConnectTab("apikey")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              connectTab === "apikey"
                ? "bg-sky-400/20 text-sky-300 border border-sky-400/40"
                : "border border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200"
            }`}
          >
            {lang === "ru" ? "Cursor / Claude / Windsurf (API-ключ)" : "Cursor / Claude / Windsurf (API Key)"}
          </button>
          <button
            type="button"
            onClick={() => setConnectTab("x402")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              connectTab === "x402"
                ? "bg-emerald-400/20 text-emerald-300 border border-emerald-400/40"
                : "border border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200"
            }`}
          >
            {lang === "ru" ? "Автономные агенты (x402 USDC / Base)" : "Autonomous Agents (x402 USDC / Base)"}
          </button>
        </div>

        <div className="appseal-card mt-3 rounded-xl p-5">
          {connectTab === "apikey" ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-slate-300">
                  {lang === "ru"
                    ? "Вставьте конфиг с вашим Bearer-ключом в Cursor или Windsurf (для Claude Desktop нужен мост mcp-remote — бот пришлёт готовый конфиг):"
                    : "Paste this config with your Bearer API key into Cursor or Windsurf (Claude Desktop uses the mcp-remote bridge — the bot sends the ready config):"}
                </p>
                <CopyCode code={API_KEY_CONFIG_JSON} label="JSON" copiedLabel={lang === "ru" ? "Скопировано" : "Copied"} />
              </div>
              <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-[#070b13] p-4 font-mono text-xs text-slate-200">
                <code>{API_KEY_CONFIG_JSON}</code>
              </pre>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-slate-300">
                  {lang === "ru"
                    ? "Поток x402 v2: POST /mcp → 402 → подпись EIP-3009 USDC в сети eip155:8453 → повторный запрос:"
                    : "x402 v2 flow: POST /mcp → 402 → EIP-3009 USDC signature on Base (eip155:8453) → retry:"}
                </p>
                <CopyCode code={X402_FETCH_SNIPPET} label="TypeScript" copiedLabel={lang === "ru" ? "Скопировано" : "Copied"} />
              </div>
              <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-[#070b13] p-4 font-mono text-xs text-slate-200">
                <code>{X402_FETCH_SNIPPET}</code>
              </pre>
            </>
          )}
        </div>
      </section>

      {/* 7. Pricing & Top-up */}
      <section id="pricing" className="mt-14 scroll-mt-24">
        <h2 className="text-xl font-bold text-slate-100 sm:text-2xl">
          {lang === "ru" ? "Тарифы и пополнение" : "Pricing & Top-Up"}
        </h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-400">
          {lang === "ru"
            ? "Пак добавляет деньги на твой действующий ключ - конфиг в Cursor менять не нужно. Весь флоу - в боте: он спросит email для чека и пришлёт ключ с готовым конфигом прямо в чат."
            : "A pack adds credit to your current key - no config change in Cursor. The whole flow runs in the bot: it asks for the receipt email and delivers the key with a ready-to-paste config right into the chat."}
        </p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="appseal-card rounded-xl border border-emerald-400/25 p-6">
            <h3 className="text-lg font-bold text-slate-100">
              {lang === "ru" ? "Пробный ключ - $0.50 бесплатно" : "Trial key - $0.50 free"}
            </h3>
            <p className="mt-2 text-sm text-slate-300">
              {lang === "ru"
                ? "Без карты и регистрации. ~15-30 вызовов на любые инструменты - хватит проверить всё на своих задачах. Один на чат."
                : "No card, no signup. ~15-30 calls on any tools - enough to test everything on your tasks. One per chat."}
            </p>
            <a
              href="https://t.me/AppSeal_Monitor_Bot?start=node_key"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-4 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-400/20"
            >
              {lang === "ru" ? "Получить в @AppSeal_Monitor_Bot" : "Get it via @AppSeal_Monitor_Bot"}
            </a>
          </div>
          <div className="appseal-card rounded-xl border border-sky-400/25 p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/covers/node-pack-5.jpg"
              alt="Appseal Node API Key Pack $5"
              className="mb-4 aspect-[5/2] w-full rounded-lg border border-slate-800 object-cover"
            />
            <h3 className="text-lg font-bold text-slate-100">
              {lang === "ru" ? "Пак $5 - ~150 вызовов" : "$5 pack - ~150 calls"}
            </h3>
            <p className="mt-2 text-sm text-slate-300">
              {lang === "ru"
                ? "490 ₽ картой РФ (ЮKassa) или $5 зарубежной картой. Кредит придёт на твой ключ автоматически после оплаты."
                : "$5 by international card. The credit lands on your key automatically right after the payment."}
            </p>
            <details className="mt-3 text-xs text-slate-400">
              <summary className="cursor-pointer font-medium text-sky-400 hover:text-sky-300">
                {lang === "ru" ? "Подробнее о паке и подключении" : "Pack & setup details"}
              </summary>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>{lang === "ru" ? "Баланс $5.00 без срока сгорания (~150 вызовов инструментов Windows MCP)." : "$5.00 balance with no expiration (~150 Windows MCP tool calls)."}</li>
                <li>{lang === "ru" ? "Если у тебя уже есть ключ в боте, сумма добавится на него — конфиг менять не нужно." : "If you already have a key in the bot, credit is added to it — no config change needed."}</li>
                <li>{lang === "ru" ? "Работает в Cursor, Windsurf и Claude Desktop (через mcp-remote)." : "Works in Cursor, Windsurf, and Claude Desktop (via mcp-remote)."}</li>
              </ul>
            </details>
            <a
              href="https://t.me/AppSeal_Monitor_Bot?start=node_pack5"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-premium mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold text-[#090d16]"
            >
              {lang === "ru" ? "Купить пак $5 через бот" : "Buy the $5 pack via the bot"}
            </a>
          </div>
          <div className="appseal-card rounded-xl border border-sky-400/25 p-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/covers/node-pack-15.jpg"
              alt="Appseal Node API Key Pack $15"
              className="mb-4 aspect-[5/2] w-full rounded-lg border border-slate-800 object-cover"
            />
            <h3 className="text-lg font-bold text-slate-100">
              {lang === "ru" ? "Пак $15 - ~500 вызовов" : "$15 pack - ~500 calls"}
            </h3>
            <p className="mt-2 text-sm text-slate-300">
              {lang === "ru"
                ? "1 490 ₽ картой РФ (ЮKassa) или $15 зарубежной картой. Тот же ключ, тот же конфиг - просто больше баланса."
                : "$15 by international card. Same key, same config - just more balance."}
            </p>
            <details className="mt-3 text-xs text-slate-400">
              <summary className="cursor-pointer font-medium text-sky-400 hover:text-sky-300">
                {lang === "ru" ? "Подробнее о паке и подключении" : "Pack & setup details"}
              </summary>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>{lang === "ru" ? "Баланс $15.00 без срока сгорания (~500 вызовов — выгодно для регулярной работы)." : "$15.00 balance with no expiration (~500 calls — best for regular workflows)."}</li>
                <li>{lang === "ru" ? "Пополняет действующий ключ или выдаёт новый с готовым конфигом прямо в чат." : "Tops up your active key or issues a new one with a ready config right in chat."}</li>
                <li>{lang === "ru" ? "Оплата картой РФ (ЮKassa) или зарубежной картой (Lava.top)." : "Pay via Russian card (YooKassa) or international card (Lava.top)."}</li>
              </ul>
            </details>
            <a
              href="https://t.me/AppSeal_Monitor_Bot?start=node_pack15"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-premium mt-4 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold text-[#090d16]"
            >
              {lang === "ru" ? "Купить пак $15 через бот" : "Buy the $15 pack via the bot"}
            </a>
          </div>
          <div className="appseal-card rounded-xl p-6">
            <h3 className="text-lg font-bold text-slate-100">Pay-per-call x402 (USDC / Base)</h3>
            <p className="mt-2 text-sm text-slate-300">
              {lang === "ru"
                ? "Для автономных ИИ-агентов без регистрации. Списание строго по факту успешного выполнения задачи от $0.01 за вызов."
                : "For autonomous AI agents with zero signup. Charged per successful call starting at $0.01 in USDC on Base."}
            </p>
            <p className="mt-4 font-mono text-xs text-emerald-300">
              Endpoint: {MCP_ENDPOINT}
            </p>
          </div>
        </div>
      </section>

      {/* 8. Privacy, Security & SLA */}
      <section className="mt-14">
        <div className="appseal-card rounded-xl p-6">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-400" />
            <h2 className="text-lg font-bold text-slate-100">
              {lang === "ru" ? "Приватность, безопасность и Zero-Retention" : "Privacy, Security & Zero-Retention"}
            </h2>
          </div>
          <div className="mt-4 grid gap-4 text-sm text-slate-300 sm:grid-cols-3">
            <div>
              <strong className="text-slate-100">Zero-Retention:</strong>{" "}
              {lang === "ru"
                ? "Временные файлы изолируются в песочнице и удаляются сразу после ответа. Содержимое документов не логируется."
                : "Temp files are isolated per job and wiped immediately after response. Document contents are never logged."}
            </div>
            <div>
              <strong className="text-slate-100">Macro-Safe Office COM:</strong>{" "}
              {lang === "ru"
                ? "AutomationSecurity = 3 принудительно блокирует все макросы и внешние ссылки перед открытием."
                : "AutomationSecurity = 3 force-disables all macros and external links before opening any file."}
            </div>
            <div>
              <strong className="text-slate-100">SSRF Guard:</strong>{" "}
              {lang === "ru"
                ? "Жёсткие лимиты размера файлов и блокировка локальных/приватных подсетей на каждом редиректе."
                : "Strict file size caps and private/loopback IP blocking on every redirect hop."}
            </div>
          </div>
        </div>
      </section>

      {/* 9. Machine-Readable Spec */}
      <section id="agent-spec" className="mt-14 scroll-mt-24">
        <div className="appseal-glass-outer rounded-2xl border border-sky-400/20 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-100 sm:text-xl">
                {lang === "ru" ? "Машиночитаемая спецификация для ИИ-агентов" : "Machine-Readable Agent Specification"}
              </h2>
              <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                {lang === "ru"
                  ? "Оптимизировано для автономных агентов и LLM-краулеров (WebFetch, Perplexity, ChatGPT Search)."
                  : "Formatted for autonomous agents and LLM crawlers (WebFetch, Perplexity, ChatGPT Search)."}
              </p>
            </div>
            <CopyCode code={AGENT_SPEC} label="Spec" copiedLabel={lang === "ru" ? "Скопировано" : "Copied"} />
          </div>

          <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-[#070b13] p-4 font-mono text-xs leading-relaxed text-sky-100">
            <code>{AGENT_SPEC}</code>
          </pre>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs font-semibold">
            <a href="/llms.txt" target="_blank" rel="noopener" className="text-sky-400 underline-offset-4 hover:underline">
              /llms.txt
            </a>
            <a href={MCP_MANIFEST} target="_blank" rel="noopener" className="text-sky-400 underline-offset-4 hover:underline">
              /.well-known/mcp.json
            </a>
            <Link href="/" className="ml-auto text-slate-400 hover:text-slate-200">
              {lang === "ru" ? "← Вернуться к AppSeal" : "← Back to AppSeal"}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
