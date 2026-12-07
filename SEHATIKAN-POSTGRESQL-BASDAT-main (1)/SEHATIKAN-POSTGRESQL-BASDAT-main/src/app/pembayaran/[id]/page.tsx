"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";
import { getPostgres, databaseErrorMessage } from "@/lib/database";

type PaymentMethod = "bank_transfer" | "ewallet" | "qris";
type Payment = {
  id: string;
  payment_kind: string;
  amount: number;
  tip_amount: number;
  status: string;
  invoice_number: string;
  created_at: string;
  paid_at: string | null;
  checkout_url: string | null;
  payment_method: string | null;
};
type Consultation = {
  id: string;
  user_id: string;
  expert_user_id: string;
  status: string;
  payment_status: string;
  locked_fee: number;
  scheduled_for: string | null;
  complaint: string;
  fish_context: Record<string, unknown> | null;
};
type Expert = { full_name: string; specialty: string; consultation_fee: number | null };
type Review = { rating: number; comment: string | null; tip_amount: number };

const paymentMethods: { id: PaymentMethod; label: string; description: string }[] = [
  { id: "bank_transfer", label: "Transfer Bank / Virtual Account", description: "Virtual account bank yang tersedia di checkout" },
  { id: "ewallet", label: "E-Wallet", description: "Dompet digital yang tersedia di checkout" },
  { id: "qris", label: "QRIS", description: "Bayar dengan memindai QRIS" },
];

function isPaymentMethod(value: string | null): value is PaymentMethod {
  return value === "bank_transfer" || value === "ewallet" || value === "qris";
}

function formatCurrency(value: number) {
  return `Rp${value.toLocaleString("id-ID")}`;
}

export default function PaymentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [session, setSession] = useState<Consultation | null>(null);
  const [expert, setExpert] = useState<Expert | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [tip, setTip] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("bank_transfer");
  const [ewalletProvider, setEwalletProvider] = useState("DANA");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [qrisUrl, setQrisUrl] = useState("");

  const load = useCallback(async () => {
    const db = getPostgres();
    const { data: { user } } = await db.auth.getUser();
    if (!user) {
      router.replace("/");
      return;
    }
    const { data: consultation, error: consultationError } = await db
      .from("consultations")
      .select("id,user_id,expert_user_id,status,payment_status,locked_fee,scheduled_for,complaint,fish_context")
      .eq("id", id)
      .single();
    if (consultationError) throw consultationError;
    if (consultation.user_id !== user.id) throw new Error("Tagihan ini bukan milik akun Anda.");
    setSession(consultation as Consultation);

    const [expertResult, paymentResult, reviewResult, walletResult] = await Promise.all([
      db.from("expert_profiles").select("full_name,specialty,consultation_fee").eq("user_id", consultation.expert_user_id).maybeSingle(),
      db.from("payments").select("id,payment_kind,amount,tip_amount,status,invoice_number,created_at,paid_at,checkout_url,payment_method").eq("consultation_id", id).order("created_at", { ascending: false }),
      db.from("expert_reviews").select("rating,comment,tip_amount").eq("consultation_id", id).maybeSingle(),
      db.from("wallets").select("qris_path").eq("user_id", consultation.expert_user_id).maybeSingle(),
    ]);
    if (paymentResult.error) throw paymentResult.error;
    setExpert(expertResult.data as Expert | null);
    if (walletResult.data?.qris_path) { const { data: signed } = await db.storage.from("wallet-qris").createSignedUrl(walletResult.data.qris_path, 3600); setQrisUrl(signed?.signedUrl || ""); }
    setPayments((paymentResult.data || []) as Payment[]);
    if (reviewResult.data) {
      setReview(reviewResult.data as Review);
      setRating(reviewResult.data.rating);
      setComment(reviewResult.data.comment || "");
    }
    const pending = (paymentResult.data || []).find((payment) => payment.status === "pending" && payment.payment_kind === "consultation");
    if (pending && isPaymentMethod(pending.payment_method)) setPaymentMethod(pending.payment_method);
  }, [id, router]);

  useEffect(() => {
    let active = true;
    void load()
      .catch((loadError) => { if (active) setError(databaseErrorMessage(loadError, "Tagihan gagal dimuat.")); })
      .finally(() => { if (active) setLoading(false); });
    const timer = window.setInterval(() => {
      void load().catch((loadError) => { if (active) setError(databaseErrorMessage(loadError, "Status pembayaran gagal diperbarui.")); });
    }, 7000);
    return () => { active = false; window.clearInterval(timer); };
  }, [load]);

  useEffect(() => {
    if (session?.payment_status === "paid" && new URLSearchParams(window.location.search).get("status") === "finish") {
      setPaymentSuccess(true);
    }
  }, [session?.payment_status]);

  async function checkout(mode: "consultation" | "tip", tipAmount = 0) {
    setBusy(true);
    setError("");
    try {
      const db = getPostgres();
      if (mode === "consultation" && paymentMethod === "ewallet") {
        const { data: userData } = await db.auth.getUser();
        if (!userData.user || !session) throw new Error("Sesi login berakhir.");
        const { error: paymentError } = await db.from("payments").insert({ consultation_id: id, payer_user_id: userData.user.id, amount: fee, payment_method: `E-Wallet - ${ewalletProvider}` }).select("id").single();
        if (paymentError) throw paymentError;
        await load();
        setPaymentSuccess(true);
        return;
      }
      const token = (await db.auth.getSession()).data.session?.access_token;
      if (!token) throw new Error("Sesi login berakhir.");
      const response = await fetch("/api/payments/midtrans/create", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          consultationId: id,
          mode,
          tipAmount,
          ...(mode === "consultation" ? { paymentMethod } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Checkout gagal dibuat.");
      await load();
      if (result.checkoutUrl) window.location.assign(result.checkoutUrl);
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : "Pembayaran gagal disiapkan.");
    } finally {
      setBusy(false);
    }
  }

  async function submitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const db = getPostgres();
      const { data: { user } } = await db.auth.getUser();
      if (!user || !session) throw new Error("Sesi login berakhir.");
      const { error: reviewError } = await db.from("expert_reviews").insert({
        consultation_id: id,
        user_id: user.id,
        expert_user_id: session.expert_user_id,
        rating,
        comment: comment.trim(),
      });
      if (reviewError) throw reviewError;
      setNotice("Ulasan Anda berhasil dikirim.");
      await load();
    } catch (reviewError) {
      setError(databaseErrorMessage(reviewError, "Ulasan gagal disimpan."));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <><AppNav active="riwayat" showBottomNav={false} showMobileNotification={false}/><main className="payment-page">Memuat pembayaran…</main></>;

  const context = session?.fish_context && typeof session.fish_context === "object" ? session.fish_context : {};
  const fishName = String(context.nickname || context.fish || context.species || "Ikan hias");
  const fishLabel = fishName.startsWith("Ikan ") ? fishName : `Ikan ${fishName}`;
  const pondName = String(context.pond || "Wadah belum dicantumkan");
  const fee = Number(session?.locked_fee || expert?.consultation_fee || 0);

  return <>
    <AppNav active="riwayat" showBottomNav={false} showMobileNotification={false}/>
    <main className="payment-page payment-flow-page">
      <header className="payment-page-header">
        <button className="profile-back no-print" onClick={() => router.push(`/konsultasi/chat/${id}`)}>‹ Kembali ke konsultasi</button>
        <h1>Pembayaran</h1>
      </header>
      {error && <p className="sample-note" role="alert">{error}</p>}
      {session && <>
        <section className="payment-expert-card">
          <span className="payment-expert-avatar" aria-hidden="true">{expert?.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "AH"}</span>
          <span><strong>{expert?.full_name || "Ahli SehatiKan"}</strong><small>{expert?.specialty || "Konsultasi kesehatan ikan"}</small><small>Konsultasi chat · 30 menit</small></span>
        </section>
        <section className="payment-context-card">
          <h2>Ikan dan Wadah</h2>
          <small>Data konsultasi</small>
          <strong>{fishLabel}</strong>
          <span>{pondName}{context.pond_type ? ` · ${String(context.pond_type)}` : ""}</span>
          <p>Keluhan: {session.complaint || "Belum dicantumkan."}</p>
        </section>
        <section className="payment-fee-card">
          <div><strong>Biaya per sesi</strong><b>{formatCurrency(fee)}</b></div>
          <p>Durasi 30 menit</p>
          {session.scheduled_for && <small>{session.scheduled_for}</small>}
        </section>
        {session.payment_status !== "paid" && <>
          <section className="payment-method-section">
            <h2>Metode Pembayaran</h2>
            <p>Pilih satu metode. Pembayaran dilanjutkan melalui checkout Midtrans.</p>
            <div className="payment-method-options" role="radiogroup" aria-label="Pilih metode pembayaran">
              {paymentMethods.map((method) => <label className={`payment-method-option${paymentMethod === method.id ? " selected" : ""}`} key={method.id}>
                <input type="radio" name="paymentMethod" value={method.id} checked={paymentMethod === method.id} onChange={() => setPaymentMethod(method.id)} disabled={busy}/>
                <span><strong>{method.label}</strong><small>{method.description}</small></span><i aria-hidden="true"/>
              </label>)}
            </div>
            {paymentMethod === "ewallet" && <div className="ewallet-provider-options" role="radiogroup" aria-label="Pilih e-wallet">
              {['DANA','GoPay','OVO','ShopeePay'].map((provider) => <label key={provider} className={`payment-method-option${ewalletProvider === provider ? " selected" : ""}`}><input type="radio" name="ewalletProvider" checked={ewalletProvider === provider} onChange={() => setEwalletProvider(provider)} disabled={busy}/><span><strong>{provider}</strong><small>Konfirmasi otomatis dalam mode lokal PostgreSQL</small></span><i aria-hidden="true"/></label>)}
            </div>}
          </section>
          <section className="payment-status-card">
            <strong>Belum dibayar</strong>
            <p>Selesaikan pembayaran terlebih dahulu. Ruang chat ahli belum dapat diakses.</p>
            <small>Akses chat dibuka setelah pembayaran berhasil dikonfirmasi.</small>
          </section>
          {qrisUrl && session.payment_status !== "paid" && <section className="payment-qris-card"><h2>QRIS Pembayaran Ahli</h2><p>Pindai QRIS berikut untuk menyelesaikan pembayaran sesi.</p><img src={qrisUrl} alt="QRIS pembayaran ahli"/><small>Setelah membayar, kembali ke halaman ini dan tunggu status diperbarui.</small></section>}
        </>}
        <section className="payment-breakdown-card">
          <h2>Rincian Pembayaran</h2>
          <div><span>Konsultasi ahli · 30 menit</span><strong>{formatCurrency(fee)}</strong></div>
          <div className="payment-breakdown-total"><strong>Total Pembayaran</strong><b>{formatCurrency(fee)}</b></div>
        </section>
        {session.payment_status !== "paid" && <div className="payment-submit-area">
          <button className="primary" disabled={busy || fee < 1000} onClick={() => void checkout("consultation")}>{busy ? "Menyiapkan pembayaran…" : "Bayar Sekarang"}</button>
          <p>Nominal sesuai tarif ahli. Metode akhir diproses dengan aman oleh Midtrans.</p>
        </div>}
      </>}

      <section className="payment-history">
        <div className="fish-section-heading"><h2>Transaksi &amp; bukti pembayaran</h2><button className="outline-button no-print" onClick={() => window.print()}>Cetak / Simpan PDF</button></div>
        {payments.length ? payments.map((payment) => <article className="payment-row" key={payment.id}>
          <div><strong>{payment.invoice_number}</strong><small>{new Date(payment.created_at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })} · {payment.payment_kind === "tip" ? "Tip ahli" : "Konsultasi"}</small></div>
          <b>{formatCurrency(payment.amount)}</b><span className={`payment-badge ${payment.status}`}>{payment.status}</span>
          {payment.status === "pending" && payment.checkout_url && <a className="payment-link no-print" href={payment.checkout_url}>Lanjut bayar</a>}
        </article>) : <p>Belum ada transaksi.</p>}
      </section>
      <section className="payment-history payment-guide no-print">
        <h2>Panduan pembayaran melalui aplikasi</h2>
        <p>Pilih <b>Bayar Sekarang</b> untuk membuka checkout Midtrans dengan metode yang Anda pilih. Metode yang tersedia bergantung pada konfigurasi merchant.</p>
        <p>Setelah membayar, kembali ke aplikasi dan tunggu status diperbarui otomatis. Jika masih tertulis menunggu, gunakan tautan <b>Lanjut bayar</b> atau hubungi dukungan dengan nomor invoice. Jangan membuat pembayaran kedua sebelum memeriksa status transaksi sebelumnya.</p>
      </section>
      {session?.status === "completed" && session.payment_status === "paid" && !review && <form className="review-card no-print" onSubmit={submitReview}>
        <h2>Nilai konsultasi ahli</h2><p>Berikan ulasan setelah sesi selesai.</p>
        <label>Rating<select value={rating} onChange={(event) => setRating(Number(event.target.value))}>{[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value} bintang</option>)}</select></label>
        <label>Komentar<textarea value={comment} onChange={(event) => setComment(event.target.value)} maxLength={2000} placeholder="Ceritakan pengalaman konsultasi…"/></label>
        <button className="primary" disabled={busy}>Kirim Ulasan</button>
        <div className="tip-panel"><h3>Berikan tip (opsional)</h3><p>Tip dibayarkan melalui checkout dan tidak disimpan sebagai saldo SehatiKan.</p><div><input type="number" min="1000" step="1000" value={tip} onChange={(event) => setTip(event.target.value)} placeholder="Nominal tip (Rp)"/><button type="button" disabled={busy || Number(tip) < 1000} onClick={() => void checkout("tip", Number(tip))}>Kirim Tip</button></div></div>
      </form>}
      {review && <section className="review-card"><h2>Ulasan Anda</h2><strong>{"★".repeat(review.rating)} {review.rating}/5</strong><p>{review.comment || "Tanpa komentar"}</p></section>}
      {notice && <p className="sample-note" role="status">{notice}</p>}
    </main>
    {paymentSuccess && session?.payment_status === "paid" && <div className="payment-success-overlay" role="presentation" onClick={() => setPaymentSuccess(false)}>
      <section className="payment-success-dialog" role="dialog" aria-modal="true" aria-labelledby="payment-success-title" onClick={(event) => event.stopPropagation()}>
        <span className="payment-success-check" aria-hidden="true">✓</span>
        <h2 id="payment-success-title">Pembayaran Berhasil</h2>
        <p>Konsultasi siap dimulai.<br/>Silakan masuk ke ruang chat ahli.</p>
        <div className="payment-success-expert"><span className="payment-expert-avatar">{expert?.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "AH"}</span><span><strong>{expert?.full_name || "Ahli SehatiKan"}</strong><small>{expert?.specialty || "Spesialis Kesehatan Ikan"}</small></span><b>{formatCurrency(fee)} · 30 menit</b><small>Nominal sesuai tarif sesi.</small></div>
        <button className="primary" onClick={() => router.push(`/konsultasi/chat/${id}`)}>Masuk Ruang Chat Ahli</button>
        <small>Menuju ruang konsultasi yang sudah tersedia.</small>
      </section>
    </div>}
  </>;
}
