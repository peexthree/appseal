import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { NodeView } from "./node-view";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Appseal Node — нативный Windows MCP-сервер для ИИ-агентов (x402 USDC)",
  description:
    "Автономный MCP-сервер на Windows для ИИ-агентов: реальный Chrome/Edge с Direct3D WebGL, нативный Microsoft Office COM и NVIDIA NVENC/Whisper с оплатой за вызов в USDC на Base.",
  keywords: [
    "MCP server",
    "x402",
    "AI agents",
    "Appseal Node",
    "Windows MCP",
    "WebGL QA",
    "Office COM",
    "Base USDC",
  ],
  openGraph: {
    title: "Appseal Node — Native Windows MCP Server for AI Agents",
    description:
      "Real Windows GPU Chrome/Edge, native MS Office COM formula recalc, and NVENC/Whisper over Streamable HTTP MCP with x402 USDC micropayments.",
    type: "website",
    images: ["/OG1.jpg"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Appseal Node — Native Windows MCP Server for AI Agents",
    description:
      "Real Windows GPU Chrome/Edge, native MS Office COM formula recalc, and NVENC/Whisper over Streamable HTTP MCP with x402 USDC micropayments.",
    images: ["/OG1.jpg"],
  },
  alternates: {
    canonical: "/node",
    languages: {
      ru: "/node",
      en: "/en/node",
      "x-default": "/node",
    },
  },
};

const NODE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Appseal Node",
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Windows 10, Windows 11",
  url: "https://appseal.online/node",
  description:
    "Autonomous paid x402 Model Context Protocol (MCP) server on Windows providing real GPU WebGL browser QA, native Microsoft Office COM fidelity QA, NVENC media processing, HTML-to-PDF, Core Web Vitals audits, and image pipelines.",
  offers: {
    "@type": "Offer",
    price: "0.015",
    priceCurrency: "USD",
    description: "Pay-per-call USDC micropayments via x402 v2 on Base (eip155:8453)",
  },
  softwareHelp: {
    "@type": "CreativeWork",
    url: "https://mcp.appseal.online/.well-known/mcp.json",
  },
};

export default function NodePage() {
  return (
    <div className="flex min-h-screen flex-col text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(NODE_JSON_LD) }}
      />
      <SiteHeader />
      <NodeView />
      <footer className="mt-auto border-t border-slate-800/70 bg-[#070b13]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-slate-500 sm:px-6">
          <span>Appseal Node · Streamable HTTP MCP + x402 (Base)</span>
          <div className="flex items-center gap-4">
            <a href="/llms.txt" className="hover:text-slate-300">
              llms.txt
            </a>
            <a href="https://mcp.appseal.online/.well-known/mcp.json" className="hover:text-slate-300">
              mcp.json
            </a>
            <Link href="/" className="hover:text-slate-300">
              AppSeal Scanner
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
