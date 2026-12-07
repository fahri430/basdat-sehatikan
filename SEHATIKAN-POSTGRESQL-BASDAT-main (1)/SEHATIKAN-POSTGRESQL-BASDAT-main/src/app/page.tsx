"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/postgres-client";

type AuthView = "login" | "register" | "recovery";
type RecoveryStep = "email" | "otp" | "password";
type Notice = { text: string; kind: "error" | "success" | "info" } | null;
type AccountRole = "customer" | "expert";

function getPostgres(_remember: boolean): any { return createClient(); }

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" /><circle cx="12" cy="12" r="2.5" /></svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 6.2A10.7 10.7 0 0 1 12 6c6.1 0 9.5 6 9.5 6a15 15 0 0 1-3.1 3.7M6.2 6.7C3.8 8.2 2.5 12 2.5 12s3.4 6 9.5 6c1 0 1.9-.2 2.7-.5" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>
  );
}

export default function Home() {
  const router = useRouter();
  const [showSplash, setShowSplash] = useState(true);
  const [view, setView] = useState<AuthView>("login");
  const [recoveryStep, setRecoveryStep] = useState<RecoveryStep>("email");
  const [role, setRole] = useState<AccountRole>("customer");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [recoveryEmail, setRecoveryEmail] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), 2500);
    return () => window.clearTimeout(timer);
  }, []);

  function start() {
    setShowSplash(false);
    window.setTimeout(() => document.getElementById("email")?.focus(), 100);
  }

  function switchView(nextView: AuthView) {
    setView(nextView);
    setNotice(null);
    setShowPassword(false);
    if (nextView === "recovery") setRecoveryStep("email");
  }

  function getEmailFromForm(form: HTMLFormElement): string {
    return String(new FormData(form).get("email") ?? "").trim();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setNotice(null);
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    if (!email || !password) {
      setNotice({ text: "Email dan kata sandi wajib diisi.", kind: "error" });
      return;
    }
    if (view === "register" && password.length < 8) {
      setNotice({ text: "Gunakan kata sandi minimal 8 karakter.", kind: "error" });
      return;
    }
    const postgresql = getPostgres(remember);
    if (!postgresql) {
      setNotice({ text: "Konfigurasi PostgreSQL belum diisi. Lengkapi URL project dan publishable key pada .env.local, lalu mulai ulang server.", kind: "info" });
      return;
    }

    setBusy(true);
    try {
      const result = view === "login"
        ? await postgresql.auth.signInWithPassword({ email, password })
        : await postgresql.auth.signUp({ email, password, options: { data: {
            full_name: email.split("@")[0],
            user_type: role === "expert" ? "expert" : "beginner",
          } } });
      if (result.error) throw new Error(result.error.message || result.error);
      if (view === "login") {
        const isExpert = result.data.user?.user_metadata?.user_type === "expert";
        if ((role === "expert") !== isExpert) {
          await postgresql.auth.signOut();
          setNotice({ text: role === "expert" ? "Akun ini terdaftar sebagai pengguna, bukan ahli/pakar." : "Akun ini terdaftar sebagai ahli/pakar. Pilih peran Ahli/Pakar Ikan untuk masuk.", kind: "error" });
          return;
        }
        router.replace(isExpert ? "/ahli" : "/beranda");
        return;
      }
      if (result.data.session) {
        router.replace(role === "expert" ? "/ahli" : "/beranda");
        return;
      }
      setNotice({ text: "Akun berhasil dibuat. Periksa email untuk konfirmasi sebelum masuk.", kind: "success" });
    } catch (error) {
      const raw = error as { message?: string } | string | null | undefined;
      const message = (raw as { message?: string })?.message || (typeof raw === "string" ? raw : "Terjadi kesalahan. Coba lagi.");
      setNotice({ text: message === "Failed to fetch" ? "Tidak dapat terhubung ke PostgreSQL. Periksa URL project dan publishable key di .env.local." : message, kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function sendRecoveryCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    const email = getEmailFromForm(event.currentTarget);
    const postgresql = getPostgres(true);
    if (!postgresql) {
      setNotice({ text: "Konfigurasi PostgreSQL belum diisi. Lengkapi URL project dan publishable key pada .env.local.", kind: "info" });
      return;
    }
    setBusy(true);
    try {
      const { error } = await postgresql.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setRecoveryEmail(email);
      setRecoveryStep("otp");
      setNotice({ text: "Jika email terdaftar, kode verifikasi akan dikirim ke alamat tersebut.", kind: "success" });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "Kode verifikasi gagal dikirim.", kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function verifyRecoveryCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    const token = String(new FormData(event.currentTarget).get("token") ?? "").trim();
    const postgresql = getPostgres(true);
    if (!postgresql) {
      setNotice({ text: "Konfigurasi PostgreSQL belum diisi pada .env.local.", kind: "info" });
      return;
    }
    setBusy(true);
    try {
      const { error } = await postgresql.auth.verifyOtp({ email: recoveryEmail, token, type: "recovery" });
      if (error) throw error;
      setRecoveryStep("password");
      setNotice(null);
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "Kode verifikasi tidak valid atau sudah kedaluwarsa.", kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function resendRecoveryCode() {
    setNotice(null);
    const postgresql = getPostgres(true);
    if (!postgresql) {
      setNotice({ text: "Konfigurasi PostgreSQL belum diisi pada .env.local.", kind: "info" });
      return;
    }
    setBusy(true);
    try {
      const { error } = await postgresql.auth.resetPasswordForEmail(recoveryEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setNotice({ text: "Jika email terdaftar, kode verifikasi akan dikirim kembali.", kind: "success" });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "Kode verifikasi gagal dikirim.", kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function updateRecoveredPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    const confirmation = String(data.get("confirmation") ?? "");
    if (password.length < 8) {
      setNotice({ text: "Gunakan kata sandi minimal 8 karakter.", kind: "error" });
      return;
    }
    if (password !== confirmation) {
      setNotice({ text: "Konfirmasi kata sandi belum sama.", kind: "error" });
      return;
    }
    const postgresql = getPostgres(true);
    if (!postgresql) {
      setNotice({ text: "Konfigurasi PostgreSQL belum diisi pada .env.local.", kind: "info" });
      return;
    }
    setBusy(true);
    try {
      const { error } = await postgresql.auth.updateUser({ password });
      if (error) throw error;
      await postgresql.auth.signOut();
      setView("login");
      setRecoveryStep("email");
      setNotice({ text: "Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru.", kind: "success" });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "Kata sandi gagal diperbarui.", kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-shell">
      {showSplash && <section className="splash" aria-label="SehatiKan">
        <div className="splash-wash" />
        <img className="splash-brand" src="/assets/sehatikan-identity.png" alt="SehatiKan" />
        <p className="splash-tagline">Sehat Ikannya, Tenang Pengelolanya</p>
        <button className="primary splash-cta" onClick={start}>Mulai Sekarang <span aria-hidden="true">→</span></button>
      </section>}

      <section className="auth" aria-label={view === "recovery" ? "Pemulihan kata sandi" : view === "login" ? "Masuk ke SehatiKan" : "Daftar ke SehatiKan"} inert={showSplash}>
        {view === "recovery" ? <>
          <button className="auth-back" type="button" onClick={() => switchView("login")} aria-label="Kembali ke halaman masuk"><span aria-hidden="true">←</span> Lupa Kata Sandi</button>
          <div className="recovery-icon" aria-hidden="true">
            <svg viewBox="0 0 64 64"><rect x="7" y="12" width="48" height="38" rx="4" /><path d="m9 17 22 16 22-16" /></svg>
            <b><svg viewBox="0 0 24 24"><circle cx="9" cy="10" r="5" /><path d="m12.5 13.5 7 7m-3-3 2-2m-5 0 2-2" /></svg></b>
          </div>
          <div className="intro recovery-intro">
            <h1>Lupa Kata Sandi?</h1>
            <p>{recoveryStep === "email" ? "Masukkan email terdaftar untuk menerima kode verifikasi OTP" : recoveryStep === "otp" ? "Masukkan OTP yang telah dikirim ke akun email Anda" : "Masukkan password baru untuk akun Anda"}</p>
          </div>
          {recoveryStep === "email" && <form onSubmit={sendRecoveryCode}>
            <label htmlFor="recovery-email">Email Terdaftar</label>
            <input id="recovery-email" name="email" type="email" autoComplete="email" placeholder="Masukkan email" required />
            {notice && <p className={`feedback feedback-${notice.kind}`} role="alert">{notice.text}</p>}
            <button className="primary submit" type="submit" disabled={busy}>{busy ? "Mengirim..." : "Kirim OTP"}</button>
          </form>}
          {recoveryStep === "otp" && <form onSubmit={verifyRecoveryCode}>
            <label htmlFor="recovery-token">Kode OTP</label>
            <input id="recovery-token" name="token" inputMode="numeric" autoComplete="one-time-code" placeholder="Masukkan kode OTP" required />
            {notice && <p className={`feedback feedback-${notice.kind}`} role="alert">{notice.text}</p>}
            <button className="primary submit" type="submit" disabled={busy}>{busy ? "Memverifikasi..." : "Verifikasi"}</button>
          </form>}
          {recoveryStep === "password" && <form onSubmit={updateRecoveredPassword}>
            <label htmlFor="new-password">Password Baru</label>
            <input id="new-password" name="password" type="password" autoComplete="new-password" placeholder="Password baru" required />
            <label htmlFor="confirm-password">Konfirmasi Password</label>
            <input id="confirm-password" name="confirmation" type="password" autoComplete="new-password" placeholder="Ulangi password baru" required />
            {notice && <p className={`feedback feedback-${notice.kind}`} role="alert">{notice.text}</p>}
            <button className="primary submit" type="submit" disabled={busy}>{busy ? "Memperbarui..." : "Perbarui Password"}</button>
          </form>}
          {recoveryStep === "otp" && <button className="text-button recovery-resend" type="button" disabled={busy} onClick={resendRecoveryCode}>Kirim ulang kode</button>}
        </> : <>
          <header className="auth-header">
            <span className="eyebrow">{view === "login" ? "Masuk ke SehatiKan" : "Daftar ke SehatiKan"}</span>
            <div className="auth-brand"><img src="/assets/fish-mascot.png" alt="" /><strong>Sehati<span>Kan</span></strong></div>
          </header>
          <div className="intro">
            <h1>{view === "login" ? "Selamat Datang Kembali!" : "Buat Akun SehatiKan!"}</h1>
            <p>{view === "login" ? "Masuk untuk melanjutkan konsultasi kesehatan ikanmu." : "Buat akun untuk mulai menggunakan layanan kesehatan ikan SehatiKan."}</p>
          </div>
          <form onSubmit={handleSubmit} noValidate>
            <label>{view === "login" ? "Masuk sebagai" : "Daftar sebagai"}</label>
            <div className="role-picker" role="radiogroup" aria-label={view === "login" ? "Masuk sebagai" : "Daftar sebagai"}>
              <button type="button" role="radio" aria-checked={role === "customer"} className={role === "customer" ? "selected" : ""} onClick={() => setRole("customer")}>
                Pengguna/Peternak Ikan {role === "customer" && <span aria-hidden="true">✓</span>}
              </button>
              <button type="button" role="radio" aria-checked={role === "expert"} className={role === "expert" ? "selected" : ""} onClick={() => setRole("expert")}>
                Ahli/Pakar Ikan {role === "expert" && <span aria-hidden="true">✓</span>}
              </button>
            </div>
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" placeholder="Masukkan email Anda" required />
            <label className="password-label" htmlFor="password">Kata Sandi</label>
            <div className="password-field">
              <input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete={view === "login" ? "current-password" : "new-password"} placeholder="Masukkan kata sandi" required />
              <button type="button" className="eye" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}><EyeIcon visible={showPassword} /></button>
            </div>
            {notice && <p className={`feedback feedback-${notice.kind}`} role="alert">{notice.text}</p>}
            {view === "login" && <div className="remember-row">
              <label className="check"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />Ingat saya</label>
              <button className="text-button" type="button" onClick={() => switchView("recovery")}>Lupa kata sandi?</button>
            </div>}
            {view === "register" && <div className="remember-row">
              <label className="check"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />Ingat saya</label>
            </div>}
            <button className="primary submit" type="submit" disabled={busy}>{busy ? "Memproses..." : view === "login" ? "Masuk" : "Daftar"}</button>
          </form>
          <p className="switch-mode">
            {view === "login" ? "Belum punya akun?" : "Sudah punya akun?"}
            <button className="text-button" type="button" onClick={() => switchView(view === "login" ? "register" : "login")}>{view === "login" ? "Daftar" : "Masuk"}</button>
          </p>
        </>}
        <div className="auth-art" aria-hidden="true" />
      </section>
    </main>
  );
}
