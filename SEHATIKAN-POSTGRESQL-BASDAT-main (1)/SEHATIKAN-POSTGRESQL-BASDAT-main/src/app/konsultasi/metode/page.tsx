"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";

type SelectedFish = { species: string; nickname: string; pond: string };

function isSelectedFish(value: unknown): value is SelectedFish {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.species === "string" && typeof record.nickname === "string" && typeof record.pond === "string";
}

export default function ConsultationMethod() {
  const router = useRouter();
  const [selectedFish, setSelectedFish] = useState<SelectedFish | null>(null);
  const [contextError, setContextError] = useState("");

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("sehatikan-selected-fish");
      if (!saved) return;
      const parsed: unknown = JSON.parse(saved);
      if (!isSelectedFish(parsed)) throw new Error("Konteks ikan tidak valid. Kembali dan pilih ikan serta wadah.");
      setSelectedFish(parsed);
    } catch (error) {
      setContextError(error instanceof Error ? error.message : "Konteks ikan gagal dimuat.");
    }
  }, []);

  return <><AppNav active="konsultasi"/><main className="consult-page">
    <header className="consult-top"><button onClick={() => router.push("/konsultasi")} aria-label="Kembali">←</button><span>Pilih metode konsultasi yang<br/>kamu butuhkan</span><span/></header>
    {selectedFish && <div className="method-fish-context"><strong>{selectedFish.nickname || selectedFish.species}</strong><span>{selectedFish.pond}</span></div>}
    {contextError && <p className="sample-note" role="alert">{contextError}</p>}
    <section className="consult-methods">
      <button className="consult-method-card" onClick={() => router.push("/konsultasi/bot")}><span className="method-avatar bot-avatar">🤖</span><span><strong>Konsultasi Bot AI</strong><small>Dapatkan informasi awal mengenai kondisi ikanmu secara cepat dan mudah.</small></span><b>›</b></button>
      <button className="consult-method-card" onClick={() => router.push("/konsultasi/ahli")}><span className="method-avatar expert-avatar">👩‍⚕️</span><span><strong>Konsultasi Ahli</strong><small>Konsultasi langsung dengan spesialis kesehatan ikan.</small></span><b>›</b></button>
    </section>
  </main></>;
}
