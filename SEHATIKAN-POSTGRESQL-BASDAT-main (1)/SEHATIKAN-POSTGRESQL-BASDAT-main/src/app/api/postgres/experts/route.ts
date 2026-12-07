import { NextResponse } from "next/server";
import { query } from "@/lib/postgres";

export const runtime = "nodejs";

export async function GET() {
  try {
    const result = await query(`SELECT a.id_pengguna, p.nama_lengkap, a.spesialisasi, a.pendidikan, a.pengalaman, a.tarif_konsultasi, a.status_verifikasi FROM Ahli a JOIN Pengguna p ON p.id_pengguna = a.id_pengguna ORDER BY p.nama_lengkap`);
    return NextResponse.json({ data: result.rows });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Data ahli gagal dimuat." }, { status: 503 });
  }
}
