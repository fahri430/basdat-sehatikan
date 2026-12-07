"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";
import { getPostgres } from "@/lib/database";

type Expert = {
  user_id: string;
  full_name: string;
  specialty: string;
  consultation_fee: number | null;
  availability: { days?: number[]; slots?: string[] } | null;
  is_verified: boolean;
  accepting_consultations: boolean;
  simulated?: boolean;
};

const weekdays = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const fallbackSlots = ["09:00", "10:00", "11:00", "13:00", "14:00", "16:00"];

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function endTime(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const totalMinutes = (hours * 60 + minutes + 30) % (24 * 60);
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}.${String(totalMinutes % 60).padStart(2, "0")} WIB`;
}

export default function ExpertSchedulePage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const [expert, setExpert] = useState<Expert | null>(null);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [monthOffset, setMonthOffset] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const db = getPostgres();
        const { data, error: queryError } = await db
          .from("expert_profiles")
          .select("user_id,full_name,specialty,consultation_fee,availability,is_verified,accepting_consultations,avatar_path")
          .eq("user_id", slug)
          .maybeSingle();
        if (queryError) throw queryError;
        if (!data) throw new Error("Profil ahli tidak ditemukan.");
        const profile = data as Expert & { avatar_path: string | null };
        if (alive) setExpert(profile);
        if (profile.avatar_path) {
          const { data: signed } = await db.storage.from("profile-avatars").createSignedUrl(profile.avatar_path, 3600);
          if (alive && signed?.signedUrl) setAvatarUrl(signed.signedUrl);
        }
      } catch (loadError) {
        if (alive) setError(loadError instanceof Error ? loadError.message : "Jadwal gagal dimuat.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [slug]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const monthStart = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const lastBookableDay = new Date(today);
  lastBookableDay.setDate(today.getDate() + 30);
  const dayOptions = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const month = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const first = monthOffset === 0 ? now : month;
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const count = Math.min(7, daysInMonth - first.getDate() + 1);
    return Array.from({ length: count }, (_, index) => {
      const current = new Date(first);
      current.setDate(first.getDate() + index);
      return current;
    });
  }, [monthOffset]);

  const slots = expert?.availability?.slots?.length ? expert.availability.slots : fallbackSlots;
  const fee = expert?.consultation_fee != null ? `Rp${expert.consultation_fee.toLocaleString("id-ID")}` : "Tarif belum tersedia";
  const selectedDate = date ? new Date(`${date}T00:00:00`) : null;
  const maxMonthOffset = lastBookableDay.getFullYear() > today.getFullYear() || lastBookableDay.getMonth() > today.getMonth() ? 1 : 0;

  function isAvailable(day: Date) {
    const availableWeekdays = expert?.availability?.days;
    return day >= today && day <= lastBookableDay && (availableWeekdays == null || availableWeekdays.includes(day.getDay()));
  }

  function continueToCondition() {
    if (!expert || !selectedDate || !slot) return;
    if (!isAvailable(selectedDate)) {
      setError("Tanggal tersebut tidak tersedia. Pilih tanggal lain.");
      setDate("");
      setSlot("");
      return;
    }
    const label = selectedDate.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    router.push(`/konsultasi/kondisi?expert=${encodeURIComponent(expert.full_name)}&specialty=${encodeURIComponent(expert.specialty)}&expertId=${encodeURIComponent(expert.user_id)}&day=${encodeURIComponent(label)}&time=${encodeURIComponent(slot)}`);
  }

  return <>
    <AppNav active="konsultasi" showBottomNav={false} showMobileNotification={false}/>
    <main className="expert-detail-page schedule-page">
      <button className="profile-back" onClick={() => router.push(`/konsultasi/ahli/${slug}`)}>‹ Kembali ke profil ahli</button>
      <h1 className="section-title-blue">Pilih Jadwal Konsultasi</h1>
      {loading ? <p>Memuat jadwal…</p> : error && !expert ? <p className="sample-note" role="alert">{error}</p> : expert && <>
        <section className="schedule-expert-card">
          <span className="expert-profile-avatar">{avatarUrl ? <img src={avatarUrl} alt=""/> : expert.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
          <span><strong>{expert.full_name}</strong><small>{expert.specialty}</small><small>Durasi konsultasi 30 menit</small><b>{fee} / sesi</b></span>
        </section>
        {(!expert.is_verified || !expert.accepting_consultations) && <p className="sample-note" role="alert">Ahli belum terverifikasi atau sedang tidak menerima booking.</p>}
        {expert.is_verified && expert.accepting_consultations && <>
          <section className="schedule-section">
            <h2>Pilih tanggal</h2>
            <div className="schedule-month-control">
              <button type="button" aria-label="Bulan sebelumnya" disabled={monthOffset === 0} onClick={() => { setMonthOffset(0); setDate(""); setSlot(""); }}>‹</button>
              <strong>{monthStart.toLocaleDateString("id-ID", { month: "long", year: "numeric" })}</strong>
              <button type="button" aria-label="Bulan berikutnya" disabled={monthOffset >= maxMonthOffset} onClick={() => { setMonthOffset((current) => Math.min(current + 1, maxMonthOffset)); setDate(""); setSlot(""); }}>›</button>
            </div>
            <div className="schedule-days">
              {dayOptions.map((day) => {
                const key = dateKey(day);
                const available = isAvailable(day);
                return <button type="button" className={date === key ? "chosen" : ""} key={key} disabled={!available} aria-pressed={date === key} onClick={() => { setDate(key); setSlot(""); setError(""); }}>
                  <span>{weekdays[day.getDay()]}</span><b>{day.getDate()}</b>
                </button>;
              })}
            </div>
          </section>
          <section className="schedule-section">
            <h2>Pilih waktu</h2>
            <div className="schedule-legend"><span><i/> Tersedia</span><span><i className="unavailable"/> Tidak tersedia</span><span><i className="selected"/> Dipilih</span></div>
            <div className="schedule-times">
              {slots.map((time) => <button type="button" className={slot === time ? "chosen" : ""} key={time} disabled={!date} aria-pressed={slot === time} onClick={() => { setSlot(time); setError(""); }}>{time.replace(":", ".")}</button>)}
            </div>
            <small className="schedule-caption">Semua waktu dalam WIB · Durasi konsultasi 30 menit</small>
          </section>
          {selectedDate && slot && <section className="schedule-summary">
            <h2>Ringkasan jadwal</h2>
            <p><span>◷</span>{selectedDate.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
            <p><span>◷</span>{slot.replace(":", ".")}–{endTime(slot)}</p>
            <p><span>◷</span>30 menit</p>
            <strong><span>◇</span>{fee}</strong>
          </section>}
          {error && <p className="sample-note" role="alert">{error}</p>}
          <button className="primary schedule-continue" disabled={!date || !slot} onClick={continueToCondition}>Lanjut ke data konsultasi</button>
          <p className="schedule-next-note">Isi kondisi ikan sebelum konfirmasi jadwal dan pembayaran.</p>
        </>}
      </>}
    </main>
  </>;
}
