"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";

type SelectedFish = { species: string; nickname: string; pond: string; pondType: "Kolam Hias" | "Akuarium" };

function isSelectedFish(value: unknown): value is SelectedFish {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.species === "string" &&
    typeof record.nickname === "string" &&
    typeof record.pond === "string" &&
    (record.pondType === "Kolam Hias" || record.pondType === "Akuarium");
}

function ConditionForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [complaint, setComplaint] = useState("");
  const [started, setStarted] = useState("");
  const [affected, setAffected] = useState("");
  const [fish, setFish] = useState("Koi");
  const [nickname, setNickname] = useState("");
  const [pond, setPond] = useState("Kolam A");
  const [pondType, setPondType] = useState<SelectedFish["pondType"]>("Kolam Hias");
  const [preview, setPreview] = useState("");
  const [temperature, setTemperature] = useState("");
  const [ph, setPh] = useState("");
  const [ammonia, setAmmonia] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("sehatikan-selected-fish");
      if (!saved) return;
      const parsed: unknown = JSON.parse(saved);
      if (!isSelectedFish(parsed)) throw new Error("Data ikan terpilih tidak valid. Pilih ulang jenis ikan dan wadah.");
      const selected = parsed;
      setFish(selected.species);
      setNickname(typeof selected.nickname === "string" ? selected.nickname : "");
      setPond(selected.pond);
      setPondType(selected.pondType);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Data ikan terpilih gagal dimuat.");
    }
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams({
      expert: params.get("expert") || "Ahli SehatiKan",
      expertId: params.get("expertId") || "",
      day: params.get("day") || "Senin, 2 November 2026",
      time: params.get("time") || "11.00",
      fish,
      nickname,
      pond,
      pondType,
      complaint,
      started,
      affected,
      temp: temperature,
      ph,
      ammonia,
    });
    router.push(`/konsultasi/konfirmasi?${query.toString()}`);
  }

  return <main className="expert-detail-page">
    <button className="profile-back" onClick={() => router.back()}>← Kembali ke pilih jadwal</button>
    <header className="profile-header"><h1>Kondisi Ikan</h1><span>Tahap 2 dari 3 · Jadwal dipilih → Kondisi ikan → Konfirmasi</span></header>
    <div className="consult-progress"><i/><i className="active"/><i/></div>
    <p className="condition-intro">Ceritakan kondisi ikanmu agar ahli memiliki informasi pendukung yang lebih jelas.</p>
    <section className="expert-detail-head"><span className="expert-avatar-placeholder">♟</span><span><h2>{params.get("expert") || "Ahli SehatiKan"}</h2><p>{params.get("specialty") || "Spesialis Kesehatan Ikan"} · {params.get("day")} · {params.get("time")} WIB</p></span></section>
    <form className="profile-form condition-form" onSubmit={submit}>
      <h2>Data Ikan</h2>
      <label>Terpilih<input value={`${nickname || fish} · ${pond}`} readOnly/></label>
      <small className="selected-fish-type">{pondType}</small>
      <button className="outline-button" type="button" onClick={() => router.push("/konsultasi")}>Pilih ikan lain / tambah wadah</button>
      {error && <p className="feedback" role="alert">{error}</p>}
      <h2>Keluhan ikan · Wajib</h2>
      <label>Keluhan<textarea required value={complaint} onChange={(event) => setComplaint(event.target.value)} placeholder="Contoh: ikan kurang aktif dan nafsu makan menurun"/></label>
      <label>Mulai kapan?<input required value={started} onChange={(event) => setStarted(event.target.value)} placeholder="Contoh: sejak kemarin"/></label>
      <label>Jumlah terdampak<input value={affected} onChange={(event) => setAffected(event.target.value)} placeholder="Belum diketahui"/></label>
      <label>Foto ikan · Opsional<input type="file" accept="image/*" onChange={(event) => {const file = event.target.files?.[0]; if (file) {const reader = new FileReader(); reader.onload = () => setPreview(String(reader.result || "")); reader.readAsDataURL(file);}}}/></label>
      {preview && <img className="fish-form-preview" src={preview} alt="Pratinjau foto"/>}
      <section className="water-parameters">
        <strong>Parameter air · Opsional</strong><p>Isi bila diketahui, bukan pembacaan sensor.</p>
        <label>Suhu<input value={temperature} onChange={(event) => setTemperature(event.target.value)} placeholder="Belum diketahui"/></label>
        <label>pH<input value={ph} onChange={(event) => setPh(event.target.value)} placeholder="Belum diketahui"/></label>
        <label>Amonia / nitrit<input value={ammonia} onChange={(event) => setAmmonia(event.target.value)} placeholder="Belum diketahui"/></label>
      </section>
      <div className="sample-note">Keluhan adalah catatan pengguna, bukan diagnosis.</div>
      <button className="primary">Tinjau Konsultasi</button>
    </form>
  </main>;
}

export default function ConsultationCondition() {
  return <><AppNav active="konsultasi"/><Suspense fallback={<main className="expert-detail-page">Memuat...</main>}><ConditionForm/></Suspense></>;
}
