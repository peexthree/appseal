import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MCP_HEALTH_URL = "https://mcp.appseal.online/health";

export async function GET() {
  try {
    const res = await fetch(MCP_HEALTH_URL, {
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json(
        { online: false, status: "unreachable", available: false },
        { status: 200, headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } },
      );
    }
    const data = (await res.json()) as {
      status?: string;
      available?: boolean;
      queue_depth?: number;
      network?: string;
      version?: string;
    };
    return NextResponse.json(
      {
        online: true,
        status: data.status ?? "ok",
        available: Boolean(data.available),
        queue_depth: data.queue_depth ?? 0,
        network: data.network ?? "eip155:8453",
        version: data.version ?? "1.0.0",
      },
      { status: 200, headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } },
    );
  } catch {
    return NextResponse.json(
      { online: false, status: "offline", available: false },
      { status: 200, headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } },
    );
  }
}
