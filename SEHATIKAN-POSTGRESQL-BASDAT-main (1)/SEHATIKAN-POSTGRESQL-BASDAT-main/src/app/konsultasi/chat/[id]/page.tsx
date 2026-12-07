"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";
import { getPostgres, databaseErrorMessage } from "@/lib/database";
import { chatDayLabel } from "@/lib/chat";

type Message = {
  id: string;
  sender_id: string;
  sender_role: "user" | "expert";
  body: string;
  created_at: string;
  image_path: string | null;
  image_name: string | null;
  image_url?: string;
};
type Session = {
  id: string;
  user_id: string;
  expert_user_id: string;
  complaint: string;
  fish_context: Record<string, string>;
  status: string;
  payment_status: string;
  payment_timing: "before" | "after";
  completion_requested: boolean;
  scheduled_for: string | null;
};
type Expert = {
  full_name: string;
  specialty: string;
  qualification: string;
  bio: string;
  experience_years: number | null;
  consultation_fee: number | null;
  avatar_path: string | null;
  is_verified: boolean;
};

export default function FarmerConsultationChat() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [expert, setExpert] = useState<Expert | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [userId, setUserId] = useState("");
  const [userName, setUserName] = useState("Anda");
  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [avatar, setAvatar] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const loadMessages = useCallback(async () => {
    const db = getPostgres();
    const { data, error: loadError } = await db
      .from("consultation_messages")
      .select("id,sender_id,sender_role,body,created_at,image_path,image_name")
      .eq("consultation_id", id)
      .order("created_at");
    if (loadError) {
      setError(loadError.message);
      return;
    }
    const rows = await Promise.all((data || []).map(async (message) => ({
      ...message,
      image_url: message.image_path
        ? (await db.storage.from("consultation-images").createSignedUrl(message.image_path, 3600)).data?.signedUrl
        : undefined,
    })));
    setMessages(rows as Message[]);
  }, [id]);

  useEffect(() => {
    let channel: ReturnType<ReturnType<typeof getPostgres>["channel"]> | undefined;
    let active = true;
    void (async () => {
      try {
        const db = getPostgres();
        const { data: { user } } = await db.auth.getUser();
        if (!user) {
          router.replace("/");
          return;
        }
        if (!active) return;
        setUserId(user.id);
        setUserName(String(user.user_metadata?.full_name || user.email?.split("@")[0] || "Anda"));
        const { data, error: sessionError } = await db
          .from("consultations")
          .select("id,user_id,expert_user_id,complaint,fish_context,status,payment_status,payment_timing,completion_requested,scheduled_for")
          .eq("id", id)
          .single();
        if (sessionError) throw sessionError;
        setSession(data as Session);
        const { data: expertData, error: expertError } = await db
          .from("expert_profiles")
          .select("full_name,specialty,qualification,bio,experience_years,consultation_fee,avatar_path,is_verified")
          .eq("user_id", data.expert_user_id)
          .maybeSingle();
        if (expertError) throw expertError;
        if (expertData) {
          setExpert(expertData as Expert);
          if (expertData.avatar_path) {
            const { data: signed } = await db.storage.from("profile-avatars").createSignedUrl(expertData.avatar_path, 3600);
            if (signed?.signedUrl) setAvatar(signed.signedUrl);
          }
        }
        await loadMessages();
        channel = db.channel(`consultation-${id}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "consultation_messages", filter: `consultation_id=eq.${id}` }, () => void loadMessages())
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "consultations", filter: `id=eq.${id}` }, (payload) => {
            const next = payload.new as Session;
            setSession(next);
            if (next.status === "completed") window.alert("Konsultasi telah selesai. Riwayat chat tetap dapat dibaca.");
          })
          .subscribe();
      } catch (loadError) {
        if (active) setError(databaseErrorMessage(loadError, "Percakapan tidak dapat dimuat."));
      }
    })();
    return () => {
      active = false;
      if (channel) void getPostgres().removeChannel(channel);
    };
  }, [id, loadMessages, router]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function choosePhoto(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 6 * 1024 * 1024) {
      setError("Pilih gambar maksimal 6 MB.");
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
    setError("");
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if ((!body && !photo) || !userId || sending || session?.status === "completed") return;
    if (session?.payment_status !== "paid" && session?.payment_timing !== "after") {
      setError("Sesi chat akan terbuka setelah pembayaran terkonfirmasi.");
      return;
    }
    setSending(true);
    setError("");
    const db = getPostgres();
    let path: string | null = null;
    try {
      if (photo) {
        const safeName = photo.name.replace(/[^a-zA-Z0-9._-]/g, "-");
        path = `${id}/${userId}/${Date.now()}-${safeName}`;
        const { error: uploadError } = await db.storage.from("consultation-images").upload(path, photo, { contentType: photo.type, upsert: false });
        if (uploadError) throw uploadError;
      }
      const { error: insertError } = await db.from("consultation_messages").insert({
        consultation_id: id,
        sender_id: userId,
        sender_role: "user",
        body: body || "",
        image_path: path,
        image_name: photo?.name || null,
      });
      if (insertError) throw insertError;
      setDraft("");
      setPhoto(null);
      setPreview("");
      await loadMessages();
    } catch (sendError) {
      if (path) await db.storage.from("consultation-images").remove([path]);
      setError(databaseErrorMessage(sendError, "Pesan gagal dikirim."));
    } finally {
      setSending(false);
    }
  }

  async function submitReport() {
    if (reportReason.trim().length < 5) {
      setError("Jelaskan laporan minimal 5 karakter.");
      return;
    }
    const { error: reportError } = await getPostgres().from("user_reports").insert({
      reporter_id: userId,
      subject_id: session?.expert_user_id,
      consultation_id: id,
      reason: reportReason.trim(),
    });
    if (reportError) setError(reportError.message);
    else {
      setReporting(false);
      setReportReason("");
      setError("Laporan berhasil dikirim ke admin untuk ditinjau.");
    }
  }

  const species = session?.fish_context?.fish || session?.fish_context?.species || "Ikan hias";
  const nickname = session?.fish_context?.nickname;
  const fishLabel = nickname ? `${nickname} · ${species}` : species;
  const pond = session?.fish_context?.pond || "Wadah belum dicantumkan";
  let previousDay = "";

  return <>
    <AppNav active="konsultasi" showMobileNotification={false}/>
    <main className="live-chat-page">
      <header className="live-chat-hero">
        <button onClick={() => router.push("/konsultasi/ahli")}>‹ Kembali ke hasil</button>
        <h1>Chat Konsultasi</h1>
      </header>
      <header className="live-chat-header">
        <button className="chat-profile-trigger" onClick={() => setProfileOpen(true)} aria-label="Lihat profil ahli">
          <span className="expert-avatar-placeholder">{avatar ? <img src={avatar} alt=""/> : expert?.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "AH"}</span>
          <span><h2>{expert?.full_name || "Ahli SehatiKan"}</h2><small>{expert?.specialty || "Ahli kesehatan ikan"} · {expert?.is_verified ? "Terverifikasi" : "Konsultasi ahli"}</small></span>
        </button>
      </header>
      <section className="live-chat-session-card">
        <img src="/assets/beranda-underwater.png" alt="" />
        <div className="live-chat-session-details">
          <strong>{fishLabel} · {pond}</strong>
          <small>SK-{id.slice(0, 6).toUpperCase()}{session?.scheduled_for ? ` · ${session.scheduled_for}` : ""}</small>
          <span className={session?.status === "completed" ? "session-status completed" : "session-status"}>{session?.status === "completed" ? "Konsultasi selesai" : "Konsultasi aktif"}</span>
        </div>
        <p><strong>Keluhan awal:</strong> {session?.complaint || "Ringkasan konsultasi sedang dimuat."}</p>
      </section>
      {session?.payment_status !== "paid" && session?.payment_timing !== "after" && <aside className="chat-payment-gate"><strong>Pembayaran belum terkonfirmasi</strong><p>Chat sesi ini terkunci sampai pembayaran ahli berhasil.</p><button onClick={() => router.push(`/pembayaran/${id}`)}>Lihat pembayaran</button></aside>}
      {session?.payment_timing === "after" && session.completion_requested && session.payment_status !== "paid" && <aside className="chat-payment-gate"><strong>Ahli mengajukan penutupan sesi</strong><p>Bayar tagihan agar ahli dapat mengakhiri konsultasi.</p><button onClick={() => router.push(`/pembayaran/${id}`)}>Bayar Tagihan</button></aside>}
      <section className="live-chat-messages" aria-live="polite">
        {messages.map((message) => {
          const day = chatDayLabel(message.created_at);
          const showDay = day !== previousDay;
          previousDay = day;
          return <div className="chat-message-group" key={message.id}>
            {showDay && <div className="chat-day-separator"><span>{day}</span></div>}
            <article className={`live-chat-bubble ${message.sender_id === userId ? "mine" : "theirs"}`}>
              <small>{message.sender_id === userId ? userName : expert?.full_name || "Ahli"} · {new Date(message.created_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</small>
              {message.body && <p>{message.body}</p>}
              {message.image_url && <a href={message.image_url} target="_blank" rel="noreferrer"><img className="chat-attachment" src={message.image_url} alt={message.image_name || "Lampiran chat"}/></a>}
              {message.image_name && <small className="chat-image-caption">📷 {message.image_name}</small>}
            </article>
          </div>;
        })}
        {!messages.length && <p className="live-chat-empty">Mulai percakapan dengan mengirim pesan atau foto kondisi ikan.</p>}
      </section>
      <aside className="live-chat-disclaimer"><span aria-hidden="true">ⓘ</span><p>Panduan awal bersifat edukatif, bukan resep obat. Hubungi ahli bila kondisi ikan memburuk.</p></aside>
      {error && <p className="feedback" role="alert">{error}</p>}
      {preview && <div className="chat-photo-preview"><img src={preview} alt="Pratinjau lampiran"/><button type="button" onClick={() => { URL.revokeObjectURL(preview); setPhoto(null); setPreview(""); }}>×</button></div>}
      <form className="live-chat-composer" onSubmit={send}>
        <label className="chat-attach-button" title="Lampirkan foto">＋<input type="file" accept="image/*" onChange={(event) => choosePhoto(event.target.files?.[0])} hidden/></label>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={session?.status === "completed" ? "Sesi ini telah selesai" : session?.payment_timing === "after" ? "Tulis pesan…" : session?.payment_status !== "paid" ? "Selesaikan pembayaran untuk chat" : "Tulis pesan…"} disabled={session?.status === "completed" || (session?.payment_status !== "paid" && session?.payment_timing !== "after")}/>
        <button className="primary" disabled={sending || (!draft.trim() && !photo) || session?.status === "completed" || (session?.payment_status !== "paid" && session?.payment_timing !== "after")}>{sending ? "…" : "↑"}</button>
      </form>
      {profileOpen && expert && <div className="history-overlay" onClick={() => setProfileOpen(false)}>
        <section className="history-dialog expert-mini-profile" role="dialog" aria-modal="true" aria-labelledby="expert-mini-title" onClick={(event) => event.stopPropagation()}>
          <button className="history-dialog-close" onClick={() => setProfileOpen(false)} aria-label="Tutup">×</button>
          <span className="expert-avatar-placeholder">{avatar ? <img src={avatar} alt=""/> : expert.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
          <h2 id="expert-mini-title">{expert.full_name}</h2><b>{expert.specialty}</b>
          <p>{expert.qualification || "Kualifikasi belum dicantumkan"}{expert.experience_years != null ? ` · Pengalaman ${expert.experience_years} tahun` : ""}</p>
          <p>{expert.bio || "Profil ahli kesehatan ikan."}</p>
          <strong>Tarif sesi: {expert.consultation_fee != null ? `Rp${expert.consultation_fee.toLocaleString("id-ID")}` : "Belum tersedia"}</strong>
          <button className="primary" onClick={() => router.push(`/konsultasi/ahli/${session?.expert_user_id}`)}>Lihat profil ahli</button>
          {reporting ? <div className="report-form"><label>Alasan laporan<textarea value={reportReason} onChange={(event) => setReportReason(event.target.value)} minLength={5} maxLength={2000}/></label><button className="primary" onClick={() => void submitReport()}>Kirim laporan ke admin</button></div> : <button className="outline-button" onClick={() => setReporting(true)}>Laporkan ahli</button>}
        </section>
      </div>}
    </main>
  </>;
}
