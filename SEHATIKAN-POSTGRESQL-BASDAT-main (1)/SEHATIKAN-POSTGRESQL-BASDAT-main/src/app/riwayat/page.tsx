"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";
import { getPostgres } from "@/lib/database";

type Message = {
  role: string;
  content: string;
  image_name: string | null;
};

type HistoryItem = {
  id: string;
  fish: string;
  pond?: string;
  date: string;
  status: string;
  note: string;
  transcript?: Message[];
  thumbnailUrl?: string;
  expertName?: string;
  specialty?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
  const time = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date).replace(":", ".");
  return `${day} · ${time}`;
}

function describeError(error: unknown, fallback: string) {
  if (!(error instanceof Error)) return fallback;
  const code = "code" in error ? error.code : "";
  if (code === "PGRST205" || code === "42P01") {
    return "Tabel riwayat belum tersedia. Jalankan postgresql/SETUP_SEHATIKAN.sql di PostgreSQL SQL Editor.";
  }
  return error.message || fallback;
}

function aiFishTitle(title: string | null) {
  const value = title?.trim();
  if (!value) return "Konsultasi Bot AI";
  const fishMatch = value.match(/(?:^|[·(]\s*)ikan\s+([^·)]+)/i);
  if (fishMatch) return `Ikan ${fishMatch[1].trim()}`;
  if (/^ikan\s/i.test(value)) return value;
  return "Konsultasi Bot AI";
}

function expertFishTitle(value: unknown) {
  if (!isRecord(value) || typeof value.fish !== "string" || !value.fish.trim()) {
    return "Konsultasi Ikan";
  }
  const species = value.fish.trim();
  return /^ikan\s/i.test(species) ? species : `Ikan ${species}`;
}

export default function RiwayatPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"bot" | "ahli">("bot");
  const [selected, setSelected] = useState<HistoryItem | null>(null);
  const [botHistory, setBotHistory] = useState<HistoryItem[]>([]);
  const [expertHistory, setExpertHistory] = useState<HistoryItem[]>([]);
  const [botLoading, setBotLoading] = useState(true);
  const [expertLoading, setExpertLoading] = useState(true);
  const [botError, setBotError] = useState("");
  const [expertError, setExpertError] = useState("");

  useEffect(() => {
    let alive = true;

    async function loadBotHistory(db: ReturnType<typeof getPostgres>, userId: string) {
      try {
        const { data: threads, error: threadError } = await db
          .from("ai_conversations")
          .select("id,title,updated_at")
          .eq("user_id", userId)
          .order("updated_at", { ascending: false });
        if (threadError) throw threadError;

        const ids = (threads || []).map((thread) => thread.id);
        const { data: messages, error: messageError } = ids.length
          ? await db
              .from("ai_messages")
              .select("conversation_id,role,content,image_name,image_path,created_at")
              .in("conversation_id", ids)
              .order("created_at", { ascending: true })
          : { data: [], error: null };
        if (messageError) throw messageError;

        const rows = await Promise.all(
          (threads || []).map(async (thread) => {
            const transcript = (messages || []).filter(
              (message) => message.conversation_id === thread.id,
            );
            const firstUserMessage = transcript.find((message) => message.role === "user");
            const latestAnswer = [...transcript]
              .reverse()
              .find((message) => message.role === "assistant");
            const imageMessage = transcript.find(
              (message) => message.role === "user" && message.image_path,
            );
            let thumbnailUrl: string | undefined;

            if (imageMessage?.image_path) {
              const { data: signedImage } = await db.storage
                .from("ai-chat-attachments")
                .createSignedUrl(imageMessage.image_path, 3600);
              thumbnailUrl = signedImage?.signedUrl;
            }

            return {
              id: thread.id,
              fish: aiFishTitle(thread.title),
              date: formatDate(thread.updated_at),
              status: latestAnswer ? "Selesai" : "Tersimpan",
              note: firstUserMessage?.content || "Belum ada pertanyaan.",
              thumbnailUrl,
              transcript: transcript.map((message) => ({
                role: message.role,
                content: message.content,
                image_name: message.image_name,
              })),
            };
          }),
        );

        if (alive) setBotHistory(rows);
      } catch (error) {
        if (alive) setBotError(describeError(error, "Riwayat Bot AI gagal dimuat."));
      } finally {
        if (alive) setBotLoading(false);
      }
    }

    async function loadExpertHistory(db: ReturnType<typeof getPostgres>, userId: string) {
      try {
        const { data: consultations, error: consultationError } = await db
          .from("consultations")
          .select("id,fish_context,scheduled_for,status,created_at,expert_user_id,complaint")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });
        if (consultationError) throw consultationError;

        const expertIds = [...new Set((consultations || []).map((row) => row.expert_user_id))];
        const { data: experts, error: expertError } = expertIds.length
          ? await db
              .from("expert_profiles")
              .select("user_id,full_name,specialty")
              .in("user_id", expertIds)
          : { data: [], error: null };
        if (expertError) throw expertError;

        const expertById = new Map((experts || []).map((expert) => [expert.user_id, expert]));
        const rows = (consultations || []).map((consultation) => {
          const fishContext = isRecord(consultation.fish_context)
            ? consultation.fish_context
            : {};
          const expert = expertById.get(consultation.expert_user_id);
          const status =
            consultation.status === "completed"
              ? "Selesai"
              : consultation.status === "scheduled"
                ? "Terjadwal"
                : "Berlangsung";

          return {
            id: consultation.id,
            fish: expertFishTitle(fishContext),
            pond: typeof fishContext.pond === "string" ? fishContext.pond : "",
            date: consultation.scheduled_for
              ? consultation.scheduled_for.replace(/\s*WIB\s*/i, "").replace(":", ".")
              : formatDate(consultation.created_at),
            status,
            note: typeof consultation.complaint === "string" ? consultation.complaint : "",
            expertName: (expert as any)?.full_name || "Ahli SehatiKan",
            specialty: (expert as any)?.specialty || "Spesialis kesehatan ikan",
          };
        });

        if (alive) setExpertHistory(rows);
      } catch (error) {
        if (alive) setExpertError(describeError(error, "Riwayat konsultasi ahli gagal dimuat."));
      } finally {
        if (alive) setExpertLoading(false);
      }
    }

    async function loadHistory() {
      try {
        const db = getPostgres();
        const { data, error } = await db.auth.getUser();
        if (error) throw error;
        if (!data.user) throw new Error("Masuk untuk melihat riwayat konsultasi.");
        await Promise.all([
          loadBotHistory(db, data.user.id),
          loadExpertHistory(db, data.user.id),
        ]);
      } catch (error) {
        if (alive) {
          const message = describeError(error, "Riwayat konsultasi gagal dimuat.");
          setBotError(message);
          setExpertError(message);
          setBotLoading(false);
          setExpertLoading(false);
        }
      }
    }

    void loadHistory();
    return () => {
      alive = false;
    };
  }, []);

  const rows = tab === "bot" ? botHistory : expertHistory;
  const loading = tab === "bot" ? botLoading : expertLoading;
  const error = tab === "bot" ? botError : expertError;

  return (
    <>
      <AppNav active="riwayat" showMobileNotification={false} />
      <main className="history-page">
        <header className="history-header">
          <h1>Riwayat</h1>
        </header>
        <section className="history-content">
          <div className="history-tabs" role="tablist" aria-label="Jenis konsultasi">
            <button
              role="tab"
              aria-selected={tab === "bot"}
              className={tab === "bot" ? "selected" : ""}
              onClick={() => setTab("bot")}
            >
              Konsultasi Bot
            </button>
            <button
              role="tab"
              aria-selected={tab === "ahli"}
              className={tab === "ahli" ? "selected" : ""}
              onClick={() => setTab("ahli")}
            >
              Konsultasi Ahli
            </button>
          </div>

          {error && <p className="sample-note">{error}</p>}
          {loading ? (
            <div className="history-empty">Memuat riwayat…</div>
          ) : rows.length ? (
            <div className="history-list">
              {rows.map((row) => (
                <button
                  className={`history-card ${tab === "ahli" ? "expert-history-card" : ""}`}
                  key={row.id}
                  onClick={() =>
                    tab === "bot"
                      ? setSelected(row)
                      : router.push(`/konsultasi/chat/${row.id}`)
                  }
                >
                  <img
                    src={row.thumbnailUrl || "/assets/beranda-underwater.png"}
                    alt=""
                  />
                  <span className="history-card-copy">
                    <strong>
                      {row.fish}
                      {tab === "ahli" && row.pond ? ` · ${row.pond}` : ""}
                    </strong>
                    <small>{row.date}</small>
                    {tab === "ahli" && (
                      <span className="history-expert-details">
                        <strong>{row.expertName}</strong>
                        <small>{row.specialty}</small>
                      </span>
                    )}
                  </span>
                  <span className="history-status">{row.status}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="history-empty">
              <strong>Belum ada riwayat</strong>
              <p>
                {tab === "bot"
                  ? "Hasil konsultasi Bot AI akan muncul di sini."
                  : "Riwayat konsultasi ahli akan muncul di sini."}
              </p>
              <button onClick={() => router.push(tab === "bot" ? "/konsultasi/bot" : "/konsultasi/ahli")}>
                {tab === "bot" ? "Mulai konsultasi Bot" : "Cari ahli"}
              </button>
            </div>
          )}
        </section>

        {selected && (
          <div
            className="history-overlay"
            role="presentation"
            onClick={() => setSelected(null)}
          >
            <section
              className="history-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="history-dialog-title"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                className="history-dialog-close"
                onClick={() => setSelected(null)}
                aria-label="Tutup"
              >
                ×
              </button>
              <span className="history-status">{selected.status}</span>
              <h2 id="history-dialog-title">{selected.fish}</h2>
              <time>{selected.date}</time>
              {selected.transcript?.length ? (
                <div className="history-transcript">
                  {selected.transcript.map((message, index) => (
                    <article
                      className={`history-message ${message.role}`}
                      key={`${index}-${message.role}`}
                    >
                      <strong>{message.role === "user" ? "Anda" : "Bot AI"}</strong>
                      <p>{message.content}</p>
                      {message.image_name && <small>Lampiran: {message.image_name}</small>}
                    </article>
                  ))}
                </div>
              ) : (
                <p>{selected.note}</p>
              )}
              <button
                className="primary"
                onClick={() => router.push(`/konsultasi/bot?conversation=${selected.id}`)}
              >
                Buka kembali percakapan
              </button>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
