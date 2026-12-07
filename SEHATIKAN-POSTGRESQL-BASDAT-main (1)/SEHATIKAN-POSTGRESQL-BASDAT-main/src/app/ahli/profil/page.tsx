"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ExpertNav from "@/components/ExpertNav";
import { getPostgres } from "@/lib/database";

const menu = [
  ["data-akun", "▣", "Data Akun", "Kelola informasi akun dan identitas ahli"],
  ["data-ikan", "▥", "Data Ikan", "Dokumentasi ikan yang pernah ditangani"],
  ["pembayaran", "▤", "Riwayat Pembayaran", "Lihat transaksi layanan konsultasi"],
  ["wallet", "◈", "Wallet", "Daftarkan wallet untuk pencairan layanan"],
  ["konsultasi", "◉", "Riwayat Konsultasi", "Buka kasus yang pernah ditangani"],
  ["pengaturan", "⚙", "Pengaturan Akun", "Keamanan dan preferensi akun"],
  ["bantuan", "?", "Bantuan", "Panduan penggunaan portal ahli"],
  ["tentang", "ⓘ", "Tentang", "Informasi SehatiKan"],
] as const;

export default function ExpertProfileHome() {
  const router = useRouter(); const [name, setName] = useState("Ahli Ikan"); const [email, setEmail] = useState(""); const [specialty, setSpecialty] = useState("Ahli kesehatan ikan");
  useEffect(() => { (async () => { const { data } = await getPostgres().auth.getUser(); if (data.user) { setName(data.user.user_metadata?.full_name || data.user.email?.split("@")[0] || "Ahli Ikan"); setEmail(data.user.email || ""); } const { data: profile } = await getPostgres().from("expert_profiles").select("full_name,specialty").eq("user_id", data.user?.id || "").maybeSingle(); if (profile) { setName(profile.full_name || name); setSpecialty(profile.specialty || specialty); } })(); }, []);
  async function logout() { await getPostgres().auth.signOut(); router.replace("/"); }
  return <><ExpertNav active="profil"/><main className="expert-dashboard expert-profile-home"><section className="expert-profile-hero"><div className="expert-profile-avatar">{name.slice(0, 2).toUpperCase()}</div><div><h1>{name}</h1><p>{email}</p><span>{specialty}</span></div><button className="outline-button" onClick={() => router.push("/ahli/profil/edit")}>Edit Profil</button></section><section className="expert-profile-menu">{menu.map(([id, icon, label, description]) => <button key={id} onClick={() => router.push(`/ahli/profil/${id}`)}><span className="expert-menu-icon">{icon}</span><span><b>{label}</b><small>{description}</small></span><strong>›</strong></button>)}<button className="expert-profile-logout" onClick={() => void logout()}><span className="expert-menu-icon">↪</span><span><b>Logout</b><small>Keluar dari akun SehatiKan</small></span></button></section></main></>;
}
