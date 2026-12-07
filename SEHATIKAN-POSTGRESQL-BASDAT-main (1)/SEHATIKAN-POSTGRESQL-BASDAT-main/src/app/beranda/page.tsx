"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";
import { getPostgres, databaseErrorMessage } from "@/lib/database";

type HomeConsultation = { fish:string;pond:string;note:string };

function Icon({ name }: { name: "home" | "book" | "chat" | "history" | "profile" | "arrow" }) {
  const common = { width: 23, height: 23, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  const paths = {
    home: <><path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9M9 21v-7h6v7"/></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M9 7h7"/></>,
    chat: <><path d="M21 11.5a7.5 7.5 0 0 1-8 7.5 8.5 8.5 0 0 1-3.5-.8L4 20l1.4-4A7 7 0 0 1 5 12c0-4.1 3.6-7.5 8-7.5s8 3 8 7z"/><path d="M9 12h.01M13 12h.01M17 12h.01"/></>,
    history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></>,
    profile: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
    arrow: <><path d="M4 12h15M13 5l7 7-7 7"/></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

export default function Beranda() {
  const router = useRouter();
  const [name, setName] = useState("Teman Ikan");
  const [recentConsultation, setRecentConsultation] = useState<HomeConsultation | null>(null);
  const [consultationError, setConsultationError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const db = getPostgres();
        const { data: { session } } = await db.auth.getSession();
        if (!active) return;
        if (!session) {
          router.replace("/");
          return;
        }
        const fullName = session.user.user_metadata?.full_name;
        setName(fullName || session.user.email?.split("@")[0] || "Teman Ikan");
        const { data: historyRows, error: historyError } = await db.from("consultations").select("fish_context,complaint").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(1);
        if (historyError) {
          setConsultationError(databaseErrorMessage(historyError, "Riwayat konsultasi gagal dimuat."));
        } else if (historyRows?.[0]) {
          const row = historyRows[0];
          const context = (row.fish_context || {}) as Record<string, unknown>;
          const pondContext = String(context.pond || "");
          const fish = String(context.fish || context.species || (pondContext.includes("·") ? pondContext.split("·")[0].trim() : "Ikan Koi"));
          const pond = String(context.container || (pondContext.includes("·") ? pondContext.split("·").slice(1).join("·").trim() : pondContext));
          setRecentConsultation({
            fish: fish.startsWith("Ikan ") ? fish : `Ikan ${fish}`,
            pond: pond || "Wadah belum dicantumkan",
            note: row.complaint || "Belum ada catatan kondisi.",
          });
        }
      } catch (error) {
        if (active) setConsultationError(databaseErrorMessage(error, "Riwayat konsultasi gagal dimuat."));
      }
    })();
    return () => { active = false; };
  }, [router]);

  return <><AppNav active="beranda" showBottomNav showMobileNotification/><main className="dashboard-page">
    <header className="dashboard-header">
      <span className="dashboard-brand"><img src="/assets/fish-mascot.png" alt="" /><strong>Sehati<span>Kan</span></strong></span>
    </header>
    <div className="home-water" aria-hidden="true" />
    <div className="dashboard-content">
    <section className="welcome-block"><h1>Halo, {name.split(" ")[0]}!</h1><p>Bagaimana kabar ikan hias kesayanganmu hari ini?</p></section>

    <section className="home-question-card">
      <h2>Ada yang ingin kamu tanyakan?</h2>
      <p>Ceritakan kondisi ikan hiasmu untuk mengetahui lebih lanjut tentang kesehatannya.</p>
      <button onClick={() => router.push("/konsultasi")}>Mulai Konsultasi</button>
    </section>

    <section className="recent-section">
      <h2>Riwayat Konsultasi Terakhir</h2>
      {consultationError && <p className="sample-note" role="alert">{consultationError}</p>}
      {recentConsultation ? <article className="recent-consultation-card">
        <div className="recent-consultation-head">
          <img src="/assets/beranda-underwater.png" alt="" />
          <span><strong>{recentConsultation.fish}</strong><small>{recentConsultation.pond}</small></span>
        </div>
        <div className="recent-consultation-note"><strong>Catatan</strong><p>{recentConsultation.note}</p></div>
        <button className="recent-history-button" onClick={() => router.push("/riwayat")}>Lihat Riwayat</button>
      </article> : !consultationError && <div className="recent-empty-card">
        <p>Belum ada riwayat konsultasi.</p>
        <button onClick={() => router.push("/konsultasi")}>Mulai konsultasi pertama</button>
      </div>}
    </section>

    </div>

    <nav className="bottom-nav" aria-label="Navigasi utama">
      <button className="nav-item active" onClick={() => router.push("/beranda")}><Icon name="home"/><span>Beranda</span></button>
      <button className="nav-chat" aria-label="Konsultasi" onClick={() => router.push("/konsultasi")}><Icon name="chat"/></button>
      <button className="nav-item" onClick={() => router.push("/riwayat")}><Icon name="history"/><span>Riwayat</span></button>
      <button className="nav-item" onClick={() => router.push("/profil")}><Icon name="profile"/><span>Profil</span></button>
    </nav>
  </main></>;
}
