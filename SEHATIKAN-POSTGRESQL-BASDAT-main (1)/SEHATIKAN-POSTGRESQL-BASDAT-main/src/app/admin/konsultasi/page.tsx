"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AdminShell from "@/components/admin/AdminShell";
import { getPostgres, databaseErrorMessage } from "@/lib/database";

type CaseMethod = "Bot AI" | "Ahli";
type CaseStatus = "Aktif" | "Selesai" | "Terjadwal";

type ConsultationCase = {
  id: string;
  caseNumber: string;
  userId: string;
  method: CaseMethod;
  fish: string;
  pond: string;
  createdAt: string;
  dateLabel: string;
  status: CaseStatus;
  summary: string;
};

type TranscriptMessage = {
  id: string;
  sender: string;
  body: string;
  createdAt: string;
  imageName?: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(":", ".");
}

function fishFromTitle(title: string | null) {
  if (!title) return "—";
  const fishTitle = title.split("·", 1)[0].trim();
  const knownFish = [
    "mas koki",
    "gurame",
    "arwana",
    "cupang",
    "patin",
    "koi",
    "nila",
    "lele",
    "mas",
    "guppy",
    "molly",
  ];
  const normalized = fishTitle.toLowerCase();
  const species = knownFish.find((fish) => normalized.includes(fish));
  if (species) return species.replace(/\b\w/g, (letter) => letter.toUpperCase());
  if (/^ikan\s/i.test(fishTitle)) return fishTitle.replace(/^ikan\s+/i, "").trim();
  return fishTitle.length <= 28 ? fishTitle : "Bot AI";
}

function pondFromTitle(title: string | null) {
  if (!title || !/^ikan\s/i.test(title)) return "—";
  const separator = title.indexOf("·");
  return separator < 0 ? "—" : title.slice(separator + 1).trim() || "—";
}

function scheduledDate(value: string) {
  return value.replace(/\s*WIB\s*/i, "").replace(/(\d{1,2}):(\d{2})/, "$1.$2");
}

function statusLabel(status: string): CaseStatus {
  if (status === "completed") return "Selesai";
  if (status === "scheduled") return "Terjadwal";
  return "Aktif";
}

export default function AdminConsultationsPage() {
  const [cases, setCases] = useState<ConsultationCase[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState<"Semua" | CaseMethod>("Semua");
  const [statusFilter, setStatusFilter] = useState("Semua status");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<ConsultationCase | null>(null);
  const [detailMessages, setDetailMessages] = useState<TranscriptMessage[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const pageSize = 6;

  const loadCases = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const db = getPostgres();
      const [consultationsResult, conversationsResult] = await Promise.all([
        db
          .from("consultations")
          .select("id,user_id,expert_user_id,fish_context,complaint,status,created_at,scheduled_for")
          .order("created_at", { ascending: false })
          .limit(500),
        db
          .from("ai_conversations")
          .select("id,user_id,title,created_at,updated_at")
          .order("updated_at", { ascending: false })
          .limit(500),
      ]);
      if (consultationsResult.error) throw consultationsResult.error;
      if (conversationsResult.error) throw conversationsResult.error;

      const consultations = consultationsResult.data || [];
      const conversations = conversationsResult.data || [];
      const userIds = [
        ...new Set([
          ...consultations.flatMap((row) => [row.user_id, row.expert_user_id]),
          ...conversations.map((row) => row.user_id),
        ]),
      ];
      const conversationIds = conversations.map((row) => row.id);
      const [profilesResult, messagesResult] = await Promise.all([
        userIds.length
          ? db.from("profiles").select("id,full_name").in("id", userIds)
          : Promise.resolve({ data: [], error: null }),
        conversationIds.length
          ? db
              .from("ai_messages")
              .select("conversation_id,role,created_at")
              .in("conversation_id", conversationIds)
              .order("created_at", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (profilesResult.error) throw profilesResult.error;
      if (messagesResult.error) throw messagesResult.error;

      const profileNames = Object.fromEntries(
        (profilesResult.data || []).map((profile) => [
          profile.id,
          profile.full_name || "Pengguna",
        ]),
      );
      const messagesByConversation = new Map<string, { role: string; created_at: string }[]>();
      for (const message of messagesResult.data || []) {
        const messages = messagesByConversation.get(message.conversation_id) || [];
        messages.push({ role: message.role, created_at: message.created_at });
        messagesByConversation.set(message.conversation_id, messages);
      }

      const expertCases: ConsultationCase[] = consultations.map((row) => {
        const fishContext = isRecord(row.fish_context) ? row.fish_context : {};
        const fish = typeof fishContext.fish === "string" ? fishContext.fish : "Ikan";
        const pond = typeof fishContext.pond === "string" ? fishContext.pond : "—";
        return {
          id: row.id,
          caseNumber: `SK-${row.id.slice(0, 8).toUpperCase()}`,
          userId: row.user_id,
          method: "Ahli",
          fish,
          pond,
          createdAt: row.created_at,
          dateLabel: row.scheduled_for ? scheduledDate(row.scheduled_for) : formatDate(row.created_at),
          status: statusLabel(row.status),
          summary: row.complaint,
        };
      });

      const botCases: ConsultationCase[] = conversations.map((row) => {
        const conversationMessages = messagesByConversation.get(row.id) || [];
        const latestMessage = conversationMessages[conversationMessages.length - 1];
        return {
          id: row.id,
          caseNumber: `AI-${row.id.slice(0, 8).toUpperCase()}`,
          userId: row.user_id,
          method: "Bot AI",
          fish: fishFromTitle(row.title),
          pond: pondFromTitle(row.title),
          createdAt: row.updated_at || row.created_at,
          dateLabel: formatDate(row.updated_at || row.created_at),
          status: latestMessage?.role === "assistant" ? "Selesai" : "Aktif",
          summary:
            conversationMessages.length > 0
              ? `${conversationMessages.length} pesan tersimpan`
              : "Belum ada pesan",
        };
      });

      setNames(profileNames);
      setCases(
        [...expertCases, ...botCases].sort(
          (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
        ),
      );
      setPage(0);
    } catch (loadError) {
      setError(databaseErrorMessage(loadError, "Data konsultasi gagal dimuat."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  const filteredCases = useMemo(
    () =>
      cases.filter((item) => {
        const matchesMethod = method === "Semua" || item.method === method;
        const matchesStatus = statusFilter === "Semua status" || item.status === statusFilter;
        const haystack =
          `${item.caseNumber} ${names[item.userId] || ""} ${item.method} ${item.fish} ${item.pond}`.toLowerCase();
        return matchesMethod && matchesStatus && haystack.includes(search.trim().toLowerCase());
      }),
    [cases, method, names, search, statusFilter],
  );
  const pageCount = Math.max(1, Math.ceil(filteredCases.length / pageSize));
  const visibleCases = filteredCases.slice(page * pageSize, (page + 1) * pageSize);

  async function openDetails(item: ConsultationCase) {
    setSelected(item);
    setDetailMessages([]);
    setDetailLoading(true);
    setError("");
    try {
      const db = getPostgres();
      if (item.method === "Bot AI") {
        const { data, error: messageError } = await db
          .from("ai_messages")
          .select("id,role,content,created_at,image_name")
          .eq("conversation_id", item.id)
          .order("created_at", { ascending: true })
          .limit(200);
        if (messageError) throw messageError;
        setDetailMessages(
          (data || []).map((message) => ({
            id: message.id,
            sender: message.role === "assistant" ? "Bot AI" : names[item.userId] || "Pengguna",
            body: message.content,
            createdAt: message.created_at,
            imageName: message.image_name,
          })),
        );
      } else {
        const { data, error: messageError } = await db
          .from("consultation_messages")
          .select("id,sender_id,sender_role,body,created_at,image_name")
          .eq("consultation_id", item.id)
          .order("created_at", { ascending: true })
          .limit(200);
        if (messageError) throw messageError;
        setDetailMessages(
          (data || []).map((message) => ({
            id: message.id,
            sender:
              message.sender_role === "expert"
                ? names[message.sender_id] || "Ahli"
                : names[message.sender_id] || "Pengguna",
            body: message.body || "",
            createdAt: message.created_at,
            imageName: message.image_name,
          })),
        );
      }
    } catch (detailError) {
      setError(databaseErrorMessage(detailError, "Detail konsultasi gagal dimuat."));
    } finally {
      setDetailLoading(false);
    }
  }

  const botCount = cases.filter((item) => item.method === "Bot AI").length;
  const expertCount = cases.filter((item) => item.method === "Ahli").length;
  const firstItem = filteredCases.length ? page * pageSize + 1 : 0;
  const lastItem = Math.min((page + 1) * pageSize, filteredCases.length);

  return (
    <AdminShell active="consultations" title="Konsultasi">
      <main className="admin-consultation-main">
      <header className="admin-page-heading consultation-admin-heading">
        <div>
          <h1>Konsultasi</h1>
          <p>Pantau kasus Bot AI dan Ahli tanpa mengubah isi percakapan pengguna.</p>
        </div>
        <button className="admin-refresh" onClick={() => void loadCases()} disabled={loading}>
          {loading ? "Memuat…" : "Muat ulang"}
        </button>
      </header>

      <div className="admin-consultation-tools">
        <label className="admin-consultation-search">
          <span aria-hidden="true">⌕</span>
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
            placeholder="Cari nomor kasus, pengguna, atau ikan"
            aria-label="Cari nomor kasus, pengguna, atau ikan"
          />
        </label>
        <label className="admin-consultation-status">
          <span className="sr-only">Filter status</span>
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(0);
            }}
          >
            <option>Semua status</option>
            <option>Aktif</option>
            <option>Selesai</option>
            <option>Terjadwal</option>
          </select>
        </label>
      </div>

      <div className="admin-consultation-filters" role="group" aria-label="Filter metode konsultasi">
        <button className={method === "Semua" ? "active" : ""} onClick={() => { setMethod("Semua"); setPage(0); }}>
          Semua ({cases.length})
        </button>
        <button className={method === "Bot AI" ? "active" : ""} onClick={() => { setMethod("Bot AI"); setPage(0); }}>
          Bot AI ({botCount})
        </button>
        <button className={method === "Ahli" ? "active" : ""} onClick={() => { setMethod("Ahli"); setPage(0); }}>
          Ahli ({expertCount})
        </button>
      </div>

      {error && <p className="admin-error" role="alert">{error}</p>}

      <div className="admin-consultation-table-wrap">
        <table className="admin-consultation-table">
          <thead>
            <tr>
              <th>No. kasus</th>
              <th>Pengguna</th>
              <th>Metode</th>
              <th>Ikan / Wadah</th>
              <th>Tanggal</th>
              <th>Status</th>
              <th>Kelola</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="admin-table-message">Memuat daftar konsultasi…</td></tr>
            ) : visibleCases.length ? (
              visibleCases.map((item) => (
                <tr key={`${item.method}-${item.id}`}>
                  <td className="admin-case-number">{item.caseNumber}</td>
                  <td>{names[item.userId] || "Pengguna"}</td>
                  <td>{item.method}</td>
                  <td>{item.fish}{item.pond !== "—" ? ` · ${item.pond}` : item.method === "Ahli" ? " · —" : ""}</td>
                  <td>{item.dateLabel}</td>
                  <td><span className={`admin-case-status ${item.status.toLowerCase()}`}>{item.status}</span></td>
                  <td><button className="admin-detail-link" onClick={() => void openDetails(item)}>Detail</button></td>
                </tr>
              ))
            ) : (
              <tr><td colSpan={7} className="admin-table-message">Tidak ada konsultasi yang cocok dengan filter ini.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="admin-consultation-pagination">
        <span>
          Menampilkan {firstItem}–{lastItem} dari {filteredCases.length} konsultasi · {new Date().getFullYear()}
        </span>
        <nav aria-label="Halaman daftar konsultasi">
          <button disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>
            ← Sebelumnya
          </button>
          <span>{page + 1} / {pageCount}</span>
          <button disabled={page + 1 >= pageCount} onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}>
            Berikutnya →
          </button>
        </nav>
      </div>

      <section className="admin-consultation-note">
        <strong>{cases.filter((item) => item.status === "Selesai").length} selesai · {cases.filter((item) => item.status !== "Selesai").length} masih aktif</strong>
        <p>Rekam konsultasi dipertahankan untuk kesinambungan penanganan. Akses admin hanya untuk pemantauan dan tindak lanjut layanan.</p>
      </section>

      {selected && (
        <div className="history-overlay" role="presentation" onClick={() => setSelected(null)}>
          <section
            className="history-dialog admin-case-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-case-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="history-dialog-close" onClick={() => setSelected(null)} aria-label="Tutup">
              ×
            </button>
            <span className={`admin-case-status ${selected.status.toLowerCase()}`}>{selected.status}</span>
            <h2 id="admin-case-title">Kasus {selected.caseNumber}</h2>
            <p className="admin-case-summary">
              {names[selected.userId] || "Pengguna"} · {selected.method} · {selected.fish} · {selected.pond}
            </p>
            <p>{selected.summary}</p>
            <div className="admin-transcript">
              <h3>Riwayat percakapan</h3>
              {detailLoading ? (
                <p>Memuat percakapan…</p>
              ) : detailMessages.length ? (
                detailMessages.map((message) => (
                  <article key={message.id}>
                    <small>{message.sender} · {formatDate(message.createdAt)}</small>
                    <p>{message.body || (message.imageName ? `Lampiran: ${message.imageName}` : "Pesan dengan lampiran")}</p>
                    {message.imageName && <small>Lampiran: {message.imageName}</small>}
                  </article>
                ))
              ) : (
                <p>Belum ada pesan dalam sesi ini.</p>
              )}
            </div>
          </section>
        </div>
      )}
      </main>
    </AdminShell>
  );
}
