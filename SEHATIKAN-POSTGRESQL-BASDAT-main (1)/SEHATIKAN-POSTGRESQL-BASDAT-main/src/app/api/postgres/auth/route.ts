import { NextRequest, NextResponse } from "next/server";
import { query, withPostgresClient } from "@/lib/postgres";

function publicUser(row: any) { return row ? { id: row.id_pengguna, email: row.email, user_metadata: { full_name: row.nama_lengkap, user_type: row.user_type || "beginner", role: row.user_type || "user" } } : null; }
async function current(request: NextRequest) { const id=request.cookies.get("sehatian_session")?.value; if(!id)return null; const r=await query("SELECT p.*,CASE WHEN a.id_pengguna IS NOT NULL THEN 'expert' WHEN pu.id_pengguna IS NOT NULL THEN 'owner' ELSE 'user' END AS user_type FROM Pengguna p LEFT JOIN Ahli a ON a.id_pengguna=p.id_pengguna LEFT JOIN Pemilik_Ikan pu ON pu.id_pengguna=p.id_pengguna WHERE p.id_pengguna=$1",[id]); return publicUser(r.rows[0]); }
function sessionResponse(user: any) { const response=NextResponse.json({user}); response.cookies.set("sehatian_session",user.id,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:60*60*24*7}); return response; }

export async function GET(request: NextRequest) { try{return NextResponse.json({user:await current(request)});}catch{return NextResponse.json({user:null,error:"Database PostgreSQL belum terhubung."},{status:503});} }
export async function POST(request: NextRequest) {
  let body: any;
  try { body=await request.json(); } catch { return NextResponse.json({error:"Format permintaan tidak valid."},{status:400}); }
  try {
    if(body.action==="register") {
      const email=String(body.email||"").trim().toLowerCase(); const password=String(body.password||""); if(!email||password.length<8)return NextResponse.json({error:"Email dan kata sandi minimal 8 karakter wajib diisi."},{status:400});
      const name=String(body.full_name||email.split("@")[0]).trim(); const userType=body.user_type==="expert"?"expert":"owner"; const id=`U${Date.now().toString().slice(-8)}`;
      const result=await withPostgresClient(async client=>{await client.query("BEGIN");try{await client.query("INSERT INTO Pengguna (id_pengguna,nama_lengkap,email,password) VALUES ($1,$2,$3,$4)",[id,name,email,password]);if(userType==="expert")await client.query("INSERT INTO Ahli (id_pengguna,spesialisasi,pendidikan,pengalaman,tarif_konsultasi,status_verifikasi) VALUES ($1,'Kesehatan ikan','Belum diisi','Belum diisi',75000,'Menunggu')",[id]);else await client.query("INSERT INTO Pemilik_Ikan (id_pengguna) VALUES ($1)",[id]);await client.query("COMMIT");return publicUser({id_pengguna:id,email,nama_lengkap:name,user_type:userType});}catch(e){await client.query("ROLLBACK");throw e;}});
      return sessionResponse(result);
    }
    const email=String(body.email||"").trim().toLowerCase(); const r=await query("SELECT p.*,CASE WHEN a.id_pengguna IS NOT NULL THEN 'expert' WHEN pu.id_pengguna IS NOT NULL THEN 'owner' ELSE 'user' END AS user_type FROM Pengguna p LEFT JOIN Ahli a ON a.id_pengguna=p.id_pengguna LEFT JOIN Pemilik_Ikan pu ON pu.id_pengguna=p.id_pengguna WHERE lower(p.email)=lower($1) AND p.password=$2",[email,body.password]); const user=publicUser(r.rows[0]); if(!user)return NextResponse.json({error:"Email atau kata sandi salah."},{status:401}); return sessionResponse(user);
  } catch(error) { const message=error instanceof Error?error.message:"Database PostgreSQL belum terhubung."; if((error as any)?.code==="23505"||message.toLowerCase().includes("unique"))return NextResponse.json({error:"Email tersebut sudah terdaftar. Gunakan email lain atau masuk dengan akun itu."},{status:409}); return NextResponse.json({error:message},{status:400}); }
}
export async function DELETE(){const response=NextResponse.json({ok:true});response.cookies.delete("sehatian_session");return response;}
export async function PATCH(request:NextRequest){try{const id=request.cookies.get("sehatian_session")?.value;if(!id)return NextResponse.json({user:null,error:"Sesi login berakhir."},{status:401});const body=await request.json();if(body.data?.full_name!==undefined)await query("UPDATE Pengguna SET nama_lengkap=$1 WHERE id_pengguna=$2",[body.data.full_name,id]);if(body.email)await query("UPDATE Pengguna SET email=$1 WHERE id_pengguna=$2",[String(body.email).toLowerCase(),id]);if(body.password)await query("UPDATE Pengguna SET password=$1 WHERE id_pengguna=$2",[body.password,id]);return NextResponse.json({user:await current(request)});}catch(error){return NextResponse.json({user:null,error:error instanceof Error?error.message:"Profil gagal disimpan."},{status:400});}}
