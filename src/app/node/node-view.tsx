"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CopyCode } from "../fixes/copy-code";
import { useLang } from "@/lib/use-lang";
import { CodeXml, Globe, ShieldCheck, Sparkles, Zap } from "@/components/icons/appseal-icons";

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

const CLIENT_CONFIG_JSON = `{
  "mcpServers": {
    "appseal-node": {
      "type": "streamable-http",
      "url": "https://mcp.appseal.online/mcp"
    }
  }
}`;

const CURL_DISCOVER = `# 1. Read discovery manifest & live prices
curl -fsS https://mcp.appseal.online/.well-known/mcp.json | jq .

# 2. List MCP tools (free JSON-RPC call)
curl -fsS -X POST https://mcp.appseal.online/mcp \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq .`;

const AGENT_SPEC = `SERVICE: Appseal Node (MCP Server)
TRANSPORT: Streamable HTTP (JSON-RPC 2.0)
ENDPOINT: https://mcp.appseal.online/mcp
DISCOVERY: https://mcp.appseal.online/.well-known/mcp.json
HEALTH: https://mcp.appseal.online/health
PAYMENT: x402 v2 (USDC on Base, eip155:8453)
FREE_METHODS: initialize, ping, tools/list, server/discover
PAID_TOOLS:
  - win_gpu_browser_qa ($0.03 + $0.01/action): Real Windows Chrome/Edge + Direct3D WebGL, FPS, DOM overlap, screenshots
  - win_office_fidelity_qa ($0.04 + $0.005/extra page): Native MS Office COM (DOCX/XLSX/PPTX) formula recalc + page renders
  - win_local_gpu_media ($0.02+): NVIDIA NVENC video trim/subtitles, faster-whisper CUDA transcribe, PDF OCR
  - win_html_to_pdf ($0.02+): Print-ready PDF via Windows Edge/Chrome with CSS Paged Media & Windows fonts
  - win_website_perf_audit ($0.035): Real desktop Windows Core Web Vitals (TTFB/FCP/LCP/CLS) + SEO/a11y audit
  - win_doc_convert ($0.03): Native MS Office COM conversion (DOCX/XLSX/PPTX -> PDF/HTML/TXT/CSV)
  - win_image_pipeline ($0.015): libvips/sharp resize, sharpen, strip EXIF, WebP/AVIF/PNG/JPEG conversion
  - win_js_render_markdown ($0.015): Render any SPA or bot-protected URL in Windows Chrome/Edge and return clean Markdown + links
  - win_visual_diff_qa ($0.04): Pixel-level visual diff between two URLs in desktop Chrome/Edge with highlighted WebP diff
  - win_video_storyboard ($0.02): ffprobe metadata + 2-12 keyframes composited into a single WebP storyboard grid for LLMs
  - win_page_full_pack ($0.05): Composite Markdown + Core Web Vitals + SEO/A11y + WebP screenshot in a single call
  - win_ssl_dns_headers_inspect ($0.01): Fast (<500ms) TLS cert, DNS records, redirect chain & security headers inspector
  - win_dom_table_scraper ($0.02): Extract HTML <table> arrays, JSON-LD, and OpenGraph from any SPA in Windows Chrome/Edge
  - win_image_watermark_and_collage ($0.02): Combine 2-9 images into a WebP grid collage with optional watermark
  - win_office_template_fill ($0.035): Fill {{variable}} placeholders in DOCX/XLSX templates via MS Office COM + export PDF`;

const TOOLS = [
  {
    name: "win_gpu_browser_qa",
    price: "$0.03 + $0.01/action",
    badge: "Direct3D 11 · WebGL",
    ru: "Реальный десктопный Chrome/Edge на Windows с аппаратным WebGL, системными шрифтами, замером FPS, поиском перекрытий/переполнений и скриншотами после кликов.",
    en: "Real desktop Windows Chrome/Edge with hardware WebGL, genuine Windows fonts, rAF FPS telemetry, occlusion/overflow detection, and post-action screenshots.",
    args: "url, viewport, wait_ms, actions[], measure_fps_ms, include_screenshot",
  },
  {
    name: "win_office_fidelity_qa",
    price: "$0.04 + $0.005/page",
    badge: "MS Office COM",
    ru: "Нативный движок Microsoft Office (Word, Excel, PowerPoint): полный пересчёт формул (#REF!, #DIV/0!, #NAME?), проверка шрифтов и попиксельный рендер страниц/слайдов.",
    en: "Native Microsoft Office COM engine (Word, Excel, PowerPoint): full formula recalculation (#REF!, #DIV/0!, #NAME?), font substitution warnings, and pixel-accurate renders.",
    args: "file_url, file_type (docx|xlsx|pptx), recalculate_formulas, max_pages",
  },
  {
    name: "win_local_gpu_media",
    price: "$0.02+",
    badge: "NVENC · CUDA Whisper",
    ru: "Аппаратная нарезка видео и вшивание субтитров через NVIDIA NVENC, транскрибация faster-whisper на CUDA с таймкодами слов и OCR сканированных PDF.",
    en: "NVIDIA NVENC video trimming & subtitle burning, faster-whisper CUDA audio transcription with word timestamps, and scanned PDF OCR without monthly API plans.",
    args: "mode (transcribe|trim_and_subtitles|ocr_pdf), media_url, language, subtitles_srt",
  },
  {
    name: "win_html_to_pdf",
    price: "$0.02+",
    badge: "Print Media",
    ru: "Рендер любого URL или сырого HTML в печатный PDF через реальный Windows Edge/Chrome с поддержкой @media print, SVG/Canvas и шрифтов Windows.",
    en: "Renders any public URL or raw HTML into a print-ready PDF via Windows Edge/Chrome with CSS Paged Media, SVG/Canvas, and Windows system fonts.",
    args: "url | html, format (A4|Letter|Legal|A3), landscape, margin_mm",
  },
  {
    name: "win_website_perf_audit",
    price: "$0.035 flat",
    badge: "Core Web Vitals",
    ru: "Аудит производительности, сети и SEO/Accessibility на реальном десктопе Windows: TTFB, FCP, LCP, CLS, разбор ассетов, mixed content и итоговая оценка.",
    en: "Desktop Windows Core Web Vitals, network resource, and SEO/Accessibility audit (TTFB, FCP, LCP, CLS, asset breakdown, mixed content) with actionable score.",
    args: "url, viewport, include_screenshot",
  },
  {
    name: "win_doc_convert",
    price: "$0.03 flat",
    badge: "Office → PDF/CSV",
    ru: "Конвертация DOCX, XLSX и PPTX через нативный Microsoft Office COM (в PDF, HTML, TXT или CSV) без поехавшей вёрстки LibreOffice.",
    en: "Converts DOCX, XLSX, or PPTX via native Microsoft Office COM (to PDF, HTML, TXT, or CSV) with genuine Windows fonts and layout fidelity.",
    args: "file_url, source_type (docx|xlsx|pptx), target_format (pdf|html|txt|csv)",
  },
  {
    name: "win_image_pipeline",
    price: "$0.015 flat",
    badge: "libvips / sharp",
    ru: "Быстрая оптимизация, ресайз, повышение резкости, удаление EXIF и конвертация изображений (WebP, AVIF, PNG, JPEG) с выдачей ссылки и inline-превью.",
    en: "High-speed image optimization, resizing, sharpening, metadata stripping, and format conversion (WebP, AVIF, PNG, JPEG) with artifact URL & inline preview.",
    args: "image_url, format (webp|avif|png|jpeg), width, height, quality, strip_metadata",
  },
  {
    name: "win_js_render_markdown",
    price: "$0.015 flat",
    badge: "SPA → Markdown",
    ru: "Открывает любой SPA или защищённый сайт в реальном Windows Chrome/Edge, ждёт гидратации и отдаёт чистый структурированный Markdown, метаданные и ссылки.",
    en: "Renders any SPA or bot-protected URL in real desktop Windows Chrome/Edge and returns clean structured Markdown, metadata, and extracted links.",
    args: "url, wait_ms, scroll_to_bottom, include_links, max_chars",
  },
  {
    name: "win_visual_diff_qa",
    price: "$0.04 flat",
    badge: "Pixel Visual Diff",
    ru: "Сравнивает два URL (до/после) в реальном десктопном Chrome/Edge, считает процент расхождения пикселей и возвращает WebP-карту изменений.",
    en: "Captures two public URLs (baseline vs candidate) in real Windows Chrome/Edge, computes pixel diff %, and returns a highlighted WebP diff image.",
    args: "url_a, url_b, viewport, wait_ms, full_page",
  },
  {
    name: "win_video_storyboard",
    price: "$0.02 flat",
    badge: "Video → Grid",
    ru: "Снимает метаданные через ffprobe и собирает 2–12 равномерных ключевых кадров видео в одну WebP-сетку, чтобы LLM поняла видео за один вызов.",
    en: "Probes a video URL with ffprobe and composites 2-12 evenly spaced keyframes into a single WebP storyboard grid for one-call LLM inspection.",
    args: "video_url, frame_count (2..12)",
  },
  {
    name: "win_page_full_pack",
    price: "$0.05 flat",
    badge: "All-in-One Pack",
    ru: "Композитный аудит за один вызов: чистый Markdown страницы + Core Web Vitals + SEO/A11y-проверки + WebP-скриншот реального Windows-браузера.",
    en: "Composite all-in-one inspection: clean Markdown + Core Web Vitals + SEO/A11y audit + WebP screenshot in a single browser call.",
    args: "url, viewport, wait_ms, max_chars",
  },
  {
    name: "win_ssl_dns_headers_inspect",
    price: "$0.01 flat",
    badge: "TLS · DNS · Headers",
    ru: "Быстрый (<500 мс) инспектор домена: TLS-сертификат и срок действия, DNS-записи (A/AAAA/MX/TXT), цепочка редиректов и security-заголовки.",
    en: "Fast (<500ms) domain inspector: TLS cert expiry/SANs, A/AAAA/MX/TXT DNS records, HTTP redirect chain, and security headers (CSP, HSTS, CORS).",
    args: "url",
  },
  {
    name: "win_dom_table_scraper",
    price: "$0.02 flat",
    badge: "Tables · JSON-LD",
    ru: "Открывает SPA/сайт в реальном Windows Chrome/Edge и извлекает все HTML-таблицы в структурированный JSON вместе с JSON-LD и OpenGraph.",
    en: "Renders any SPA in Windows Chrome/Edge and extracts all HTML <table> elements as structured JSON alongside JSON-LD and OpenGraph.",
    args: "url, wait_ms, max_tables, max_rows_per_table",
  },
  {
    name: "win_image_watermark_and_collage",
    price: "$0.02 flat",
    badge: "Collage · Watermark",
    ru: "Скачивает 2–9 изображений, выравнивает по сетке, добавляет опциональный водяной знак и склеивает в единый WebP-коллаж.",
    en: "Downloads 2-9 image URLs, resizes uniformly, optionally stamps a watermark, and composites them into a single WebP grid collage.",
    args: "image_urls[], columns, cell_width, cell_height, watermark_text",
  },
  {
    name: "win_office_template_fill",
    price: "$0.035 flat",
    badge: "DOCX/XLSX Template",
    ru: "Заполняет {{переменные}} в шаблонах Word и Excel через нативный MS Office COM, пересчитывает формулы и отдаёт готовый документ + PDF.",
    en: "Fills {{variable}} placeholders in DOCX/XLSX templates via native MS Office COM, recalculates formulas, and returns doc + PDF URLs.",
    args: "template_url, file_type (docx|xlsx), variables{}",
  },
] as const;

const D = {
  eyebrow: {
    ru: "Appseal Node · MCP-сервер для ИИ-агентов",
    en: "Appseal Node · MCP Server for AI Agents",
  },
  h1: {
    ru: "Нативный Windows-узел,",
    en: "Native Windows Execution Node",
  },
  h1Accent: {
    ru: "который агенты вызывают по x402",
    en: "for AI Agents over x402",
  },
  intro: {
    ru: "Облачные Linux-контейнеры слепнут на WebGL, ломают вёрстку Excel/PowerPoint и не имеют GPU. Appseal Node даёт любому ИИ-агенту прямой доступ к реальному Windows-железу по протоколу MCP с микрооплатой в USDC на Base — без подписок и API-ключей.",
    en: "Cloud Linux containers fail on WebGL, break Excel/PowerPoint layouts, and lack local GPUs. Appseal Node gives any AI agent direct access to real Windows hardware over Streamable HTTP MCP with pay-per-call USDC micropayments on Base — no subscriptions or API keys.",
  },
  ctaCopy: {
    ru: "Скопировать MCP URL",
    en: "Copy MCP URL",
  },
  ctaSpec: {
    ru: "Спецификация для агента",
    en: "Agent Spec",
  },
  statusOnline: {
    ru: "Нода онлайн",
    en: "Node Online",
  },
  statusOffline: {
    ru: "Нода офлайн",
    en: "Node Offline",
  },
  statusChecking: {
    ru: "Проверка статуса...",
    en: "Checking status...",
  },
  whyTitle: {
    ru: "Почему ИИ-агенты платят за Appseal Node",
    en: "Why AI Agents Pay for Appseal Node",
  },
  whyCards: [
    {
      title: { ru: "Реальный GPU-браузер", en: "Real GPU Browser" },
      body: {
        ru: "Десктопный Edge/Chrome с Direct3D 11 WebGL, настоящими шрифтами Windows и резидентным IP — видит то, что не видят headless-контейнеры.",
        en: "Desktop Edge/Chrome with Direct3D 11 WebGL, genuine Windows fonts, and real viewport rendering — catches UI bugs headless Linux misses.",
      },
    },
    {
      title: { ru: "Нативный Microsoft Office", en: "Native Microsoft Office" },
      body: {
        ru: "Запускает настоящий Word, Excel и PowerPoint через COM. Пересчитывает сложные формулы и рендерит слайды 1-в-1 без искажений LibreOffice.",
        en: "Runs genuine Word, Excel, and PowerPoint via COM. Recalculates complex formulas and renders slides 1:1 without LibreOffice layout drift.",
      },
    },
    {
      title: { ru: "Pay-per-call через x402", en: "Pay-per-call via x402" },
      body: {
        ru: "Никаких ежемесячных тарифов: agent discovery бесплатно (tools/list, /.well-known/mcp.json), оплата только за успешный вызов в USDC на Base.",
        en: "Zero monthly subscriptions: discovery is free (tools/list, /.well-known/mcp.json), agents pay per successful call in USDC on Base.",
      },
    },
  ],
  toolsTitle: {
    ru: "15 инструментов и прозрачный прайс (x402 USDC)",
    en: "15 Tools & Transparent Pricing (x402 USDC)",
  },
  toolsSub: {
    ru: "Discovery-методы (initialize, ping, tools/list, server/discover) работают бесплатно (< 50 мс). Оплата списывается только при вызове tools/call.",
    en: "Discovery methods (initialize, ping, tools/list, server/discover) are free (< 50 ms). Payment applies only to tools/call.",
  },
  connectTitle: {
    ru: "Быстрое подключение (для разработчиков и клиентов)",
    en: "Quick Connect (for Developers & MCP Clients)",
  },
  connectConfigNote: {
    ru: "Добавьте Appseal Node в Claude Desktop, Cursor, Windsurf или свой агентный фреймворк:",
    en: "Add Appseal Node to Claude Desktop, Cursor, Windsurf, or your custom agent framework:",
  },
  connectCurlNote: {
    ru: "Проверка манифеста и списка инструментов из терминала:",
    en: "Inspect the discovery manifest and tool list from the terminal:",
  },
  specTitle: {
    ru: "Машиночитаемая спецификация для ИИ-агентов",
    en: "Machine-Readable Agent Specification",
  },
  specSub: {
    ru: "Этот блок и файл /llms.txt оптимизированы для автономных агентов и LLM-краулеров (WebFetch, Perplexity, ChatGPT Search).",
    en: "This block and /llms.txt are formatted for autonomous agents and LLM crawlers (WebFetch, Perplexity, ChatGPT Search).",
  },
  llmsLink: {
    ru: "Открыть /llms.txt",
    en: "Open /llms.txt",
  },
  manifestLink: {
    ru: "Открыть /.well-known/mcp.json",
    en: "Open /.well-known/mcp.json",
  },
  backHome: {
    ru: "← Вернуться к техосмотру AppSeal",
    en: "← Back to AppSeal Scanner",
  },
} as const;

export function NodeView() {
  const lang = useLang();
  const [health, setHealth] = useState<NodeHealth | null>(null);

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

  const isOnline = health?.online && health?.available;
  const networkLabel =
    health?.network === "eip155:8453"
      ? "Base Mainnet"
      : health?.network === "eip155:84532"
        ? "Base Sepolia"
        : (health?.network ?? "Base");

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-20 pt-24 sm:px-6 sm:pt-28">
      {/* Hero */}
      <section className="relative">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            {D.eyebrow[lang]}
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
                health === null
                  ? "bg-slate-500"
                  : isOnline
                    ? "animate-pulse bg-emerald-400"
                    : "bg-amber-400"
              }`}
            />
            {health === null
              ? D.statusChecking[lang]
              : isOnline
                ? `${D.statusOnline[lang]} · ${networkLabel}`
                : D.statusOffline[lang]}
          </span>
        </div>

        <h1 className="font-display mt-5 text-3xl font-extrabold leading-tight tracking-tight text-slate-50 sm:text-5xl">
          {D.h1[lang]}{" "}
          <span className="appseal-gradient-text">{D.h1Accent[lang]}</span>
        </h1>

        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-300">
          {D.intro[lang]}
        </p>

        {/* Endpoint bar */}
        <div className="appseal-glass-outer mt-7 rounded-2xl border border-slate-800/80 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                Streamable HTTP MCP Endpoint
              </p>
              <p className="mt-1 truncate font-mono text-sm font-semibold text-sky-300 sm:text-base">
                {MCP_ENDPOINT}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <CopyCode code={MCP_ENDPOINT} label={D.ctaCopy[lang]} />
              <a
                href="#agent-spec"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-slate-200 transition hover:border-sky-400/40 hover:text-sky-300"
              >
                <CodeXml className="h-3.5 w-3.5 text-sky-400" />
                {D.ctaSpec[lang]}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Why Windows */}
      <section className="mt-14">
        <h2 className="text-xl font-bold text-slate-100 sm:text-2xl">{D.whyTitle[lang]}</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {D.whyCards.map((card, i) => {
            const Icon = i === 0 ? Globe : i === 1 ? ShieldCheck : Zap;
            return (
              <div key={card.title.en} className="appseal-card rounded-xl p-5">
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/20 bg-sky-400/10 text-sky-400">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-3.5 text-base font-bold text-slate-100">{card.title[lang]}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{card.body[lang]}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tools Catalog */}
      <section className="mt-14">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-100 sm:text-2xl">{D.toolsTitle[lang]}</h2>
            <p className="mt-1.5 text-sm text-slate-400">{D.toolsSub[lang]}</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {TOOLS.map((tool) => (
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
              <p className="mt-4 border-t border-slate-800/80 pt-3 font-mono text-[11px] text-slate-500">
                args: {tool.args}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Connect */}
      <section className="mt-14 space-y-6">
        <h2 className="text-xl font-bold text-slate-100 sm:text-2xl">{D.connectTitle[lang]}</h2>

        <div className="appseal-card rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-300">{D.connectConfigNote[lang]}</p>
            <CopyCode code={CLIENT_CONFIG_JSON} label="JSON" />
          </div>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-[#070b13] p-4 font-mono text-xs leading-relaxed text-slate-200">
            <code>{CLIENT_CONFIG_JSON}</code>
          </pre>
        </div>

        <div className="appseal-card rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-300">{D.connectCurlNote[lang]}</p>
            <CopyCode code={CURL_DISCOVER} label="cURL" />
          </div>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-[#070b13] p-4 font-mono text-xs leading-relaxed text-slate-200">
            <code>{CURL_DISCOVER}</code>
          </pre>
        </div>
      </section>

      {/* Machine-Readable Spec */}
      <section id="agent-spec" className="mt-14 scroll-mt-24">
        <div className="appseal-glass-outer rounded-2xl border border-sky-400/20 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-100 sm:text-xl">{D.specTitle[lang]}</h2>
              <p className="mt-1 text-xs text-slate-400 sm:text-sm">{D.specSub[lang]}</p>
            </div>
            <CopyCode code={AGENT_SPEC} label="Spec" />
          </div>

          <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-[#070b13] p-4 font-mono text-xs leading-relaxed text-sky-100">
            <code>{AGENT_SPEC}</code>
          </pre>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs font-semibold">
            <a
              href="/llms.txt"
              target="_blank"
              rel="noopener"
              className="text-sky-400 underline-offset-4 hover:underline"
            >
              {D.llmsLink[lang]}
            </a>
            <a
              href={MCP_MANIFEST}
              target="_blank"
              rel="noopener"
              className="text-sky-400 underline-offset-4 hover:underline"
            >
              {D.manifestLink[lang]}
            </a>
            <Link href="/" className="ml-auto text-slate-400 hover:text-slate-200">
              {D.backHome[lang]}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
