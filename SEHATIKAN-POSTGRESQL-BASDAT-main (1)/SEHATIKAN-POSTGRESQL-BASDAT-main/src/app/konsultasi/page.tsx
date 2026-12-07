"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";
import { getPostgres } from "@/lib/database";

type Pond = { id: string; name: string; type: "Kolam Hias" | "Akuarium" };
type FishSpecies = { id: string; name: string; scientific: string; position: string };
type SelectedFish = { species: string; scientific: string; nickname: string; pond: string; pondType: Pond["type"] };

const pondStorageKey = "sehatikan-ponds-v1";
const fishStorageKey = "sehatikan-selected-fish";
const initialPonds: Pond[] = [
  { id: "pond-kolam-a", name: "Kolam A", type: "Kolam Hias" },
  { id: "pond-kolam-b", name: "Kolam B", type: "Kolam Hias" },
  { id: "pond-akuarium-1", name: "Akuarium 1", type: "Akuarium" },
];
const speciesList: FishSpecies[] = [
  { id: "koi", name: "Koi", scientific: "Cyprinus rubrofuscus", position: "52% 43%" },
  { id: "cupang", name: "Cupang", scientific: "Betta splendens", position: "0% 38%" },
  { id: "mas-koki", name: "Mas Koki", scientific: "Carassius auratus", position: "45% 39%" },
  { id: "arwana", name: "Arwana", scientific: "Scleropages formosus", position: "90% 50%" },
  { id: "guppy", name: "Guppy", scientific: "Poecilia reticulata", position: "95% 35%" },
  { id: "louhan", name: "Louhan", scientific: "Hibrida Cichlidae", position: "50% 63%" },
  { id: "discus", name: "Discus", scientific: "Symphysodon spp.", position: "13% 60%" },
  { id: "other", name: "Ikan Hias Lainnya", scientific: "Spesies lainnya", position: "84% 78%" },
];

export default function FishSelection() {
  const router = useRouter();
  const [ponds, setPonds] = useState<Pond[]>(initialPonds);
  const [species, setSpecies] = useState<FishSpecies | null>(null);
  const [availableSpecies, setAvailableSpecies] = useState<FishSpecies[]>(speciesList);
  const [search, setSearch] = useState("");
  const [customSpecies, setCustomSpecies] = useState("");
  const [nickname, setNickname] = useState("");
  const [selectedPond, setSelectedPond] = useState("");
  const [showNewPond, setShowNewPond] = useState(false);
  const [newPondName, setNewPondName] = useState("");
  const [newPondType, setNewPondType] = useState<Pond["type"]>("Kolam Hias");
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(pondStorageKey);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (!Array.isArray(parsed) || !parsed.every((pond) => pond && typeof pond.id === "string" && typeof pond.name === "string" && (pond.type === "Kolam Hias" || pond.type === "Akuarium"))) {
          throw new Error("Data wadah tersimpan tidak valid. Hapus data wadah lama atau coba lagi.");
        }
        setPonds(parsed);
      } else {
        localStorage.setItem(pondStorageKey, JSON.stringify(initialPonds));
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Data wadah gagal dimuat.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    void getPostgres().from("fish_species").select("id,name,scientific_name").then(({ data, error: dbError }: { data: any[] | null; error: any }) => {
      if (!active || dbError || !data?.length) return;
      const rows = data.map((item) => ({ id: String(item.id), name: String(item.name).replace(/^Ikan\s+/i, ""), scientific: String(item.scientific_name || "Spesies ikan"), position: "52% 43%" }));
      const merged = [...speciesList, ...rows].filter((item, index, all) => all.findIndex((candidate) => candidate.name.toLowerCase() === item.name.toLowerCase()) === index);
      setAvailableSpecies(merged);
    });
    return () => { active = false; };
  }, []);

  const filteredSpecies = useMemo(() => availableSpecies.filter((item) => `${item.name} ${item.scientific}`.toLowerCase().includes(search.trim().toLowerCase())), [availableSpecies, search]);

  function openDetails(item: FishSpecies) {
    setSpecies(item);
    setCustomSpecies("");
    setNickname("");
    setSelectedPond("");
    setError("");
  }

  function closeDetails() {
    setSpecies(null);
    setShowNewPond(false);
    setError("");
  }

  function savePond(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newPondName.trim();
    if (!name) return setError("Masukkan nama wadah.");
    if (ponds.some((pond) => pond.name.toLowerCase() === name.toLowerCase())) return setError("Nama wadah sudah digunakan.");
    const pond: Pond = { id: crypto.randomUUID(), name, type: newPondType };
    const next = [...ponds, pond];
    try {
      localStorage.setItem(pondStorageKey, JSON.stringify(next));
      setPonds(next);
      setSelectedPond(pond.id);
      setNewPondName("");
      setNewPondType("Kolam Hias");
      setShowNewPond(false);
      setError("");
    } catch {
      setError("Wadah gagal disimpan di browser. Periksa ruang penyimpanan lalu coba lagi.");
    }
  }

  function continueToMethod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!species) return;
    const pond = ponds.find((item) => item.id === selectedPond);
    if (!pond) return setError("Pilih wadah untuk ikan ini.");
    const finalSpecies = species.id === "other" ? customSpecies.trim() : species.name;
    if (!finalSpecies) return setError("Masukkan nama jenis ikan.");
    const selected: SelectedFish = {
      species: finalSpecies,
      scientific: species.id === "other" ? "Spesies lainnya" : species.scientific,
      nickname: nickname.trim(),
      pond: pond.name,
      pondType: pond.type,
    };
    try {
      sessionStorage.setItem(fishStorageKey, JSON.stringify(selected));
      const params = new URLSearchParams({ fish: selected.species, pond: selected.pond, nickname: selected.nickname });
      router.push(`/konsultasi/metode?${params.toString()}`);
    } catch {
      setError("Pilihan ikan tidak dapat disimpan di sesi browser. Aktifkan penyimpanan browser lalu coba lagi.");
    }
  }

  return <>
    <AppNav active="konsultasi" showMobileNotification={false}/>
    <main className="fish-picker-page">
      <header className="fish-picker-header">
        <button type="button" onClick={() => router.push("/beranda")} aria-label="Kembali ke beranda">←</button>
        <span><strong>Pilih Jenis Ikan Hias</strong><small>Pilih ikan yang ingin kamu konsultasikan.</small></span>
      </header>
      <label className="fish-search">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg>
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari jenis ikan hias..." aria-label="Cari jenis ikan hias"/>
      </label>
      <div className="fish-picker-grid">
        {filteredSpecies.map((item) => <button type="button" className={`fish-picker-card${species?.id === item.id ? " chosen" : ""}`} key={item.id} onClick={() => openDetails(item)}>
          <span className="fish-picker-image" style={{ backgroundPosition: item.position }}/>
          <span className="fish-picker-card-copy"><strong>{item.name}</strong><small>{item.scientific}</small></span>
          {species?.id === item.id && <span className="fish-picker-check" aria-label="Dipilih">✓</span>}
        </button>)}
      </div>
      {!filteredSpecies.length && <p className="fish-picker-empty">Jenis ikan tidak ditemukan.</p>}
      {!species && (
        <footer className="fish-picker-footer">
          <button className="primary" type="button" disabled>Lanjut Pilih Metode Konsultasi</button>
          <small>Pilih ikan dan wadah untuk melanjutkan.</small>
        </footer>
      )}
    </main>

    {species && <div className="fish-sheet-overlay" onClick={closeDetails}>
      <section className="fish-detail-sheet" role="dialog" aria-modal="true" aria-labelledby="fish-detail-heading" onClick={(event) => event.stopPropagation()}>
        <div className="sheet-handle" aria-hidden="true"/>
        <header className="fish-sheet-heading"><h2 id="fish-detail-heading">Detail Singkat</h2><button type="button" onClick={closeDetails} aria-label="Tutup">×</button></header>
        <form className="fish-detail-form" onSubmit={continueToMethod}>
          <div className="selected-species-summary"><strong>{species.name}</strong><small>{species.scientific}</small></div>
          {species.id === "other" && <label>Nama jenis ikan *<input autoFocus value={customSpecies} onChange={(event) => setCustomSpecies(event.target.value)} placeholder="Masukkan nama jenis ikan" required/><small>Wajib diisi untuk Ikan Hias Lainnya.</small></label>}
          <label>Nama panggilan ikan (opsional)<input value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder="Contoh: Si Bintik"/></label>
          <fieldset className="pond-choice">
            <legend>Pilih wadah *</legend>
            {ponds.map((pond) => <label className="pond-choice-card" key={pond.id}>
              <span><strong>{pond.name}</strong><small>{pond.type}</small></span>
              <input type="radio" name="pond" value={pond.id} checked={selectedPond === pond.id} onChange={() => { setSelectedPond(pond.id); setError(""); }}/>
            </label>)}
          </fieldset>
          <button type="button" className="add-pond-button" onClick={() => { setShowNewPond(true); setError(""); }}>+ Tambah Wadah Baru</button>
          {error && <p className="fish-picker-error" role="alert">{error}</p>}
          <div className="fish-detail-actions">
            <button className="primary" type="submit" disabled={!selectedPond || (species.id === "other" && !customSpecies.trim())}>Lanjut Pilih Metode Konsultasi</button>
            <small>* Wajib diisi sebelum melanjutkan.</small>
          </div>
        </form>
      </section>
    </div>}

    {species && showNewPond && <div className="new-pond-overlay" onClick={() => setShowNewPond(false)}>
      <section className="new-pond-dialog" role="dialog" aria-modal="true" aria-labelledby="new-pond-heading" onClick={(event) => event.stopPropagation()}>
        <h2 id="new-pond-heading">Tambah Wadah Baru</h2>
        <p>Simpan wadah tempat ikanmu dipelihara.</p>
        <form onSubmit={savePond}>
          <label>Nama wadah *<input autoFocus value={newPondName} onChange={(event) => setNewPondName(event.target.value)} placeholder="Contoh: Kolam C" required/></label>
          <fieldset className="pond-type-choice">
            <legend>Jenis wadah *</legend>
            {(["Kolam Hias", "Akuarium"] as const).map((type) => <label className={newPondType === type ? "chosen" : ""} key={type}>
              <input type="radio" name="pondType" value={type} checked={newPondType === type} onChange={() => setNewPondType(type)}/>
              <span>{type}</span>
            </label>)}
          </fieldset>
          {error && <p className="fish-picker-error" role="alert">{error}</p>}
          <button className="primary" type="submit">Simpan Wadah</button>
          <button className="cancel-pond-button" type="button" onClick={() => { setShowNewPond(false); setError(""); }}>Batal</button>
        </form>
      </section>
    </div>}
  </>;
}
