import { NextResponse } from "next/server";
import { query } from "@/lib/postgres";

export const runtime = "nodejs";

export async function GET() {
  try {
    const result = await query<{ pengguna: string; ahli: string; konsultasi: string; ikan: string }>(`
      SELECT
        (SELECT COUNT(*) FROM Pengguna)::text AS pengguna,
        (SELECT COUNT(*) FROM Ahli)::text AS ahli,
        (SELECT COUNT(*) FROM Konsultasi)::text AS konsultasi,
        (SELECT COUNT(*) FROM Ikan)::text AS ikan
    `);
    return NextResponse.json(result.rows[0] || { pengguna: "0", ahli: "0", konsultasi: "0", ikan: "0" });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Dashboard PostgreSQL gagal dimuat." }, { status: 503 });
  }
}
