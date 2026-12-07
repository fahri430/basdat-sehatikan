"use client";

import { useRouter } from "next/navigation";
import NotificationBell from "@/components/NotificationBell";

type Section = "beranda" | "konsultasi" | "riwayat" | "profil";
const entries: { id: Section; label: string; icon: string; href: string }[] = [
  { id: "beranda", label: "Beranda", icon: "⌂", href: "/beranda" },
  { id: "konsultasi", label: "Konsultasi", icon: "◉", href: "/konsultasi" },
  { id: "riwayat", label: "Riwayat", icon: "◷", href: "/riwayat" },
  { id: "profil", label: "Profil", icon: "◌", href: "/profil" },
];

function MobileIcon({ name }: { name: Section | "chat" }) {
  const common = { viewBox: "0 0 24 24", "aria-hidden": true as const };
  if (name === "beranda") return <svg {...common}><path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z"/></svg>;
  if (name === "chat") return <svg {...common}><path d="M21 11.5a7.5 7.5 0 0 1-8 7.5 8.5 8.5 0 0 1-3.5-.8L4 20l1.4-4A7 7 0 0 1 5 12c0-4.1 3.6-7.5 8-7.5s8 3 8 7z"/><path d="M9 12h.01M13 12h.01M17 12h.01"/></svg>;
  if (name === "riwayat") return <svg {...common}><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>;
  return <svg {...common}><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>;
}

export default function AppNav({ active, showBottomNav = true, showMobileNotification = true }: {
  active: Section;
  showBottomNav?: boolean;
  showMobileNotification?: boolean;
}) {
  const router = useRouter();
  return <>
    {showMobileNotification && <div className="mobile-notification"><NotificationBell/></div>}
    <aside className="app-sidebar">
      <button className="sidebar-brand" onClick={() => router.push("/beranda")}><img src="/assets/fish-mascot.png" alt=""/><span>Sehati<span>Kan</span></span></button>
      <div className="sidebar-notification-row"><span className="sidebar-label">MENU UTAMA</span><NotificationBell/></div>
      <nav>{entries.map((entry) => <button key={entry.id} className={active === entry.id ? "sidebar-link active" : "sidebar-link"} onClick={() => router.push(entry.href)}><span className="sidebar-icon">{entry.icon}</span>{entry.label}</button>)}</nav>
      <div className="sidebar-help"><strong>Pusat bantuan</strong><p>Panduan menggunakan SehatiKan.</p><button onClick={() => router.push("/profil#bantuan")}>Buka panduan →</button></div>
      <div className="sidebar-foot"><span className="sidebar-avatar">SK</span><span><strong>SehatiKan</strong><small>Teman kesehatan ikan</small></span></div>
    </aside>
    {showBottomNav && <nav className="bottom-nav app-bottom-nav" aria-label="Navigasi utama">
      {entries.filter((entry) => entry.id !== "konsultasi").slice(0, 2).map((entry) => <button key={entry.id} className={active === entry.id ? "nav-item active" : "nav-item"} onClick={() => router.push(entry.href)}><span className="mobile-nav-icon"><MobileIcon name={entry.id}/></span><span>{entry.label}</span></button>)}
      <button className="nav-chat" aria-label="Konsultasi" onClick={() => router.push("/konsultasi")}><MobileIcon name="chat"/></button>
      {entries.slice(3).map((entry) => <button key={entry.id} className={active === entry.id ? "nav-item active" : "nav-item"} onClick={() => router.push(entry.href)}><span className="mobile-nav-icon"><MobileIcon name={entry.id}/></span><span>{entry.label}</span></button>)}
    </nav>}
  </>;
}
