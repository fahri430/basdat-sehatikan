import { NextResponse } from "next/server";
import { query } from "@/lib/postgres";

export const runtime = "nodejs";

export async function GET() {
  try {
    const result = await query<{ now: string }>("SELECT NOW() AS now");
    return NextResponse.json({ ok: true, provider: "postgresql", serverTime: result.rows[0]?.now ?? null });
  } catch (error) {
    return NextResponse.json({ ok: false, provider: "postgresql", error: error instanceof Error ? error.message : "PostgreSQL tidak dapat dihubungi." }, { status: 503 });
  }
}
