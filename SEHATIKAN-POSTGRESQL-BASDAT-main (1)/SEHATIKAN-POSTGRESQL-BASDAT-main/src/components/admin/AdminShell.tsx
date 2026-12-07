"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { getPostgres } from "@/lib/database";

type AdminSection =
  | "dashboard"
  | "users"
  | "experts"
  | "consultations"
  | "diseases"
  | "articles"
  | "analytics"
  | "settings";

const navigation: { id: AdminSection; label: string; icon: string; href: string }[] = [
  { id: "dashboard", label: "Dashboard", icon: "▦", href: "/admin" },
  { id: "users", label: "Manajemen Pengguna", icon: "♙", href: "/admin/pengguna" },
  { id: "experts", label: "Manajemen Ahli", icon: "✓", href: "/admin?view=experts" },
  { id: "consultations", label: "Konsultasi", icon: "◉", href: "/admin/konsultasi" },
  { id: "diseases", label: "Basis Data Penyakit", icon: "▤", href: "/admin?view=diseases" },
  { id: "analytics", label: "Laporan & Analitik", icon: "◷", href: "/admin/pantauan" },
  { id: "settings", label: "Pengaturan Sistem", icon: "⚙", href: "/admin?view=settings" },
];

export default function AdminShell({
  active,
  title,
  children,
}: {
  active: AdminSection;
  title: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [name, setName] = useState("Administrator");
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;

    async function verifyAdmin() {
      try {
        const { data, error: authError } = await getPostgres().auth.getUser();
        if (authError) throw authError;
        if (!data.user) {
          router.replace("/login-admin");
          return;
        }
        if (data.user.app_metadata?.role !== "admin") {
          await getPostgres().auth.signOut();
          router.replace("/login-admin?unauthorized=1");
          return;
        }
        if (alive) {
          setName(data.user.user_metadata?.full_name || data.user.email || "Administrator");
          setAuthorized(true);
        }
      } catch (authError) {
        if (alive) setError(authError instanceof Error ? authError.message : "Akses admin gagal diperiksa.");
      }
    }

    void verifyAdmin();
    return () => {
      alive = false;
    };
  }, [router]);

  async function logout() {
    const { error: logoutError } = await getPostgres().auth.signOut();
    if (logoutError) {
      setError(logoutError.message);
      return;
    }
    router.replace("/login-admin");
  }

  if (!authorized) {
    return (
      <main className="admin-auth-check" aria-busy={!error}>
        {error ? <p className="admin-error">{error}</p> : <p>Memeriksa akses administrator…</p>}
      </main>
    );
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <button className="admin-brand" onClick={() => router.push("/admin")}>
          <img src="/assets/fish-mascot.png" alt="" />
          <strong>
            Sehati<span>Kan</span>
          </strong>
        </button>
        <span className="admin-kicker">ADMIN SYSTEM</span>
        <nav aria-label="Navigasi administrasi">
          {navigation.map((item) => (
            <button
              className={active === item.id ? "active" : ""}
              key={item.id}
              onClick={() => router.push(item.href)}
            >
              <span>{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="admin-help">
          <b>Pusat bantuan</b>
          <p>Panduan pengelolaan platform dan keamanan data.</p>
          <a href="mailto:support@sehatikan.id">Buka panduan →</a>
        </div>
        <div className="admin-user">
          <span>{name.slice(0, 1).toUpperCase()}</span>
          <div>
            <b>{name}</b>
            <small>Administrator</small>
          </div>
          <button onClick={() => void logout()} aria-label="Keluar">
            ↪
          </button>
        </div>
      </aside>
      <section className="admin-main">
        <header className="admin-topbar">
          <span>Administrasi / {title}</span>
          <div>
            <span className="admin-status">● Sistem normal</span>
            <span className="admin-topbar-date">
              {new Intl.DateTimeFormat("id-ID", {
                day: "numeric",
                month: "long",
                year: "numeric",
              }).format(new Date())}
            </span>
          </div>
        </header>
        {error && <p className="admin-error admin-shell-error">{error}</p>}
        <div className="admin-content">{children}</div>
      </section>
    </div>
  );
}
