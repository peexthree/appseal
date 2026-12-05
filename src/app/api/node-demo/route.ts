import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MCP_DEMO_URL = "https://mcp.appseal.online/demo/run";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const fwdIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "";

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (fwdIp) {
      headers["CF-Connecting-IP"] = fwdIp;
    }

    const res = await fetch(MCP_DEMO_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
      cache: "no-store",
    });

    const rawText = await res.text();
    try {
      const data = JSON.parse(rawText);
      return NextResponse.json(data, { status: res.status });
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error: `Node returned non-JSON response (HTTP ${res.status}). Make sure Appseal Node is running the latest build.`,
        },
        { status: res.status >= 400 ? res.status : 502 },
      );
    }
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Demo request failed" },
      { status: 502 },
    );
  }
}
