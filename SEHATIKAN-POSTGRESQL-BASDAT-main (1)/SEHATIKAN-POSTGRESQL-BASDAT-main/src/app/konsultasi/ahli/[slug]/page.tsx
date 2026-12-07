"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";
import { getPostgres } from "@/lib/database";

type Expert = { user_id:string; full_name:string; specialty:string; bio:string; qualification:string; experience_years:number|null; consultation_fee:number|null; rating:number; review_count:number; is_verified:boolean; accepting_consultations:boolean; availability:{days?:number[];slots?:string[]}; avatar_path:string|null; simulated?:boolean };
const sampleProfiles:Record<string,Expert>={
 "demo-rina":{user_id:"demo-rina",full_name:"Dr. Rina Maharani, S.Pi, M.Si",specialty:"Spesialis Kesehatan Ikan",bio:"Berpengalaman membantu penanganan kesehatan ikan air tawar dan koi.",qualification:"S.Pi, M.Si",experience_years:8,consultation_fee:75000,rating:4.9,review_count:124,is_verified:false,accepting_consultations:false,availability:{days:[1,2,3,4,5],slots:["09:00","11:00","14:00"]},avatar_path:null,simulated:true},
 "demo-budi":{user_id:"demo-budi",full_name:"Budi Santoso, S.Pi",specialty:"Ahli Budidaya Ikan",bio:"Fokus pada manajemen kolam, pemeliharaan, dan budidaya ikan.",qualification:"S.Pi",experience_years:6,consultation_fee:60000,rating:4.8,review_count:98,is_verified:false,accepting_consultations:false,availability:{days:[1,2,3,4,5,6],slots:["10:00","13:00","15:00"]},avatar_path:null,simulated:true},
 "demo-dewi":{user_id:"demo-dewi",full_name:"Dewi Lestari, S.Pi, M.Si",specialty:"Spesialis Penyakit Ikan",bio:"Fokus pada pengamatan gejala dan langkah awal kesehatan ikan.",qualification:"S.Pi, M.Si",experience_years:7,consultation_fee:80000,rating:4.7,review_count:76,is_verified:false,accepting_consultations:false,availability:{days:[1,2,3,4,5],slots:["09:00","11:00","14:00"]},avatar_path:null,simulated:true},
};
function Detail(){
  const {slug}=useParams<{slug:string}>(); const router=useRouter();
  const [expert,setExpert]=useState<Expert|null>(null); const [avatarUrl,setAvatarUrl]=useState(""); const [loading,setLoading]=useState(true); const [error,setError]=useState("");
  useEffect(()=>{let alive=true;if(sampleProfiles[slug]){setExpert(sampleProfiles[slug]);setLoading(false);return()=>{alive=false;};}(async()=>{try{const db=getPostgres();const {data,error}=await db.from("expert_profiles").select("user_id,full_name,specialty,bio,qualification,experience_years,consultation_fee,rating,review_count,is_verified,accepting_consultations,availability,avatar_path").eq("user_id",slug).maybeSingle();if(!alive)return;if(error)setError(error.message.includes("expert_profiles")?"Direktori ahli belum aktif. Jalankan migrasi database 005 terlebih dahulu.":error.message);else if(!data)setError("Profil ahli tidak ditemukan.");else{const profile=data as Expert;setExpert(profile);if(profile.avatar_path){const {data:signed}=await db.storage.from("profile-avatars").createSignedUrl(profile.avatar_path,3600);if(alive&&signed?.signedUrl)setAvatarUrl(signed.signedUrl);}}}catch(e){if(alive)setError(e instanceof Error?e.message:"Profil ahli gagal dimuat.");}finally{if(alive)setLoading(false);}})();return()=>{alive=false;}},[slug]);
  if(loading)return <><AppNav active="konsultasi"/><main className="expert-detail-page">Memuat profil ahli…</main></>;
  if(!expert)return <><AppNav active="konsultasi"/><main className="expert-detail-page"><button className="profile-back" onClick={()=>router.push("/konsultasi/ahli")}>← Kembali ke daftar ahli</button><p className="sample-note">{error}</p></main></>;
  const price=expert.consultation_fee!=null?`Rp${expert.consultation_fee.toLocaleString("id-ID")}`:"Tarif belum tersedia";
  const canBook=!expert.simulated&&expert.is_verified&&expert.accepting_consultations;
  return <><AppNav active="konsultasi"/><main className="expert-detail-page">
    <header className="expert-detail-heading"><button className="profile-back" onClick={()=>router.push("/konsultasi/ahli")} aria-label="Kembali ke daftar ahli">‹</button><h1>Detail Ahli</h1></header>
    <section className="expert-profile-card"><div className="expert-profile-identity"><span className="expert-profile-avatar">{avatarUrl?<img src={avatarUrl} alt=""/>:expert.full_name.split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()}</span><span className="expert-profile-copy"><strong>{expert.full_name}</strong><small>{expert.specialty}</small><span className="expert-rating">★ <b>{expert.review_count?expert.rating.toFixed(1):"—"}</b>{expert.review_count?` (${expert.review_count}) ulasan`:" Belum ada ulasan"}</span></span></div><span className={expert.simulated?"simulated-label":expert.is_verified?"expert-verified":"expert-pending"}>{expert.simulated?"PROFIL CONTOH · SIMULASI":expert.is_verified?"✓ Ahli Terverifikasi":"Menunggu verifikasi"}</span></section>
    <section className="expert-detail-card"><h2>Tentang Ahli</h2><p>{expert.bio||"Informasi tentang ahli belum dicantumkan."}</p></section>
    <section className="expert-detail-card expert-education-card"><h2>Pendidikan dan Pengalaman</h2><div><strong>Pendidikan</strong><p>{expert.qualification||"Riwayat pendidikan belum dicantumkan."}</p></div><div><strong>Sertifikasi</strong><p>Informasi sertifikasi belum dicantumkan.</p></div><div><strong>Pengalaman profesional</strong><p>{expert.experience_years!=null?`${expert.experience_years} tahun pengalaman.`:"Pengalaman belum dicantumkan."}</p></div></section>
    <section className="expert-detail-card expert-price-card"><h2>Tarif Konsultasi</h2><strong>{price} / sesi</strong><p>Durasi konsultasi 30 menit</p>{expert.simulated&&<small>Contoh nominal · bukan tarif sebenarnya.</small>}</section>
    {expert.simulated&&<p className="sample-note">Profil ini hanya untuk pratinjau. Booking tersedia setelah ahli terdaftar dan terverifikasi.</p>}
    {!expert.simulated&&!expert.is_verified&&<p className="sample-note">Ahli harus terverifikasi sebelum konsultasi dapat dipesan.</p>}
    {!expert.accepting_consultations&&!expert.simulated&&<p className="sample-note">Ahli sedang tidak menerima konsultasi baru.</p>}
    <button className="primary expert-book-button" disabled={!canBook} onClick={()=>router.push(`/konsultasi/ahli/${expert.user_id}/jadwal`)}>{canBook?"Pilih Jadwal Konsultasi":expert.simulated?"Contoh simulasi · tidak dapat dipesan":"Jadwal belum tersedia"}</button>
  </main></>;
}
export default function ExpertDetail(){return <Suspense fallback={<main className="expert-detail-page">Memuat profil ahli…</main>}><Detail/></Suspense>}
