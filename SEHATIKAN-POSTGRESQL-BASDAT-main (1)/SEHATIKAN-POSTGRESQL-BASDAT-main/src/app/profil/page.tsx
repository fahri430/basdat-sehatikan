"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/postgres-client";
import AppNav from "@/components/AppNav";

const items = [
  { id: "akun", icon: "◉", label: "Data Akun", description: "Nama, email, dan jenis pengguna" },
  { id: "ikan", icon: "▣", label: "Data Ikan", description: "Kelola ikan dan kolam Anda" },
  { id: "pembayaran", icon: "▰", label: "Riwayat Pembayaran", description: "Lihat transaksi konsultasi" },
  { id: "wallet", icon: "◈", label: "Wallet", description: "Status wallet dan pembayaran" },
  { id: "pengaturan", icon: "⚙", label: "Pengaturan Akun", description: "Keamanan dan preferensi akun" },
  { id: "bantuan", icon: "?", label: "Bantuan", description: "Panduan menggunakan SehatiKan" },
  { id: "tentang", icon: "ⓘ", label: "Tentang", description: "Informasi tentang SehatiKan" },
];

export default function ProfilPage() {
  const router = useRouter();
  const [name, setName] = useState("Pengguna SehatiKan");
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<(typeof items)[number] | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [wallet, setWallet] = useState<any>(null);
  const [walletSaving, setWalletSaving] = useState(false);
  const [avatarPath,setAvatarPath]=useState("");const [avatarUrl,setAvatarUrl]=useState("");const [facePhoto,setFacePhoto]=useState<File|null>(null);const [facePreview,setFacePreview]=useState("");

  useEffect(() => {
    const url = "postgresql";
    const key = "postgresql-local";
    if (!url || !key) return;
    const postgresql = createClient(url, key);
    postgresql.auth.getSession().then(async ({ data }) => {
      if (!data.session) { router.replace("/"); return; }
      const { data: profile } = await postgresql.from("profiles").select("full_name,user_type,avatar_path").eq("id", data.session.user.id).maybeSingle();
      setName(profile?.full_name || data.session.user.user_metadata?.full_name || data.session.user.email?.split("@")[0] || "Pengguna SehatiKan");
      setEmail(data.session.user.email || "");
      if(profile?.avatar_path){setAvatarPath(profile.avatar_path);const {data:signed}=await postgresql.storage.from("profile-avatars").createSignedUrl(profile.avatar_path,3600);if(signed?.signedUrl)setAvatarUrl(signed.signedUrl)}
      const {data:walletRow}=await postgresql.from("wallets").select("id,provider,account_number,account_name,status").eq("user_id",data.session.user.id).maybeSingle(); setWallet(walletRow||null);
    });
  }, [router]);

  async function logout() {
    const url = "postgresql";
    const key = "postgresql-local";
    if (url && key) await createClient(url, key).auth.signOut();
    router.replace("/");
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); setSaving(true); setNotice("");
    try {
      const db = createClient("postgresql"!, "postgresql-local"!);
      const { data: { user } } = await db.auth.getUser();
      if (!user) throw new Error("Sesi login berakhir. Silakan masuk kembali.");
      const nextName = String(form.get("full_name") || "").trim(); const nextEmail = String(form.get("email") || "").trim();
      if (!nextName || !nextEmail) throw new Error("Nama dan email wajib diisi.");
      let nextAvatar=avatarPath;if(facePhoto){const ext=facePhoto.name.split(".").pop()?.toLowerCase()||"jpg";nextAvatar=`${user.id}/avatar.${ext}`;const {error:uploadError}=await db.storage.from("profile-avatars").upload(nextAvatar,facePhoto,{upsert:true,contentType:facePhoto.type});if(uploadError)throw uploadError;}
      const { error: profileError } = await db.from("profiles").update({ full_name: nextName,avatar_path:nextAvatar||null }).eq("id", user.id);
      if (profileError) throw profileError;
      const { error: authError } = await db.auth.updateUser({ email: nextEmail, data: { ...user.user_metadata, full_name: nextName } });
      if (authError) throw authError;
      setName(nextName); setEmail(nextEmail); setEditing(false);
      setAvatarPath(nextAvatar);if(nextAvatar){const {data:signed}=await db.storage.from("profile-avatars").createSignedUrl(nextAvatar,3600);setAvatarUrl(signed?.signedUrl||"")}
      setNotice(nextEmail !== user.email ? "Nama tersimpan. Periksa inbox email baru untuk mengonfirmasi perubahan alamat email." : "Profil berhasil diperbarui.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Profil gagal disimpan."); }
    finally { setSaving(false); }
  }

  function openItem(item: (typeof items)[number]) {
    if (item.id === "ikan") { router.push("/ikan-saya"); return; }
    if (item.id === "akun") { router.push("/profil/akun"); return; }
    if (item.id === "wallet") { setSelected(item); return; }
    router.push(`/profil/${item.id}`);
  }

  async function saveWallet(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement=event.currentTarget; const form=new FormData(formElement); setWalletSaving(true); setNotice("");
    try { const db=createClient(); const {data:{user}}=await db.auth.getUser(); if(!user)throw new Error("Sesi login berakhir."); const {data,error}=await db.from("wallets").upsert({user_id:user.id,provider:String(form.get("provider")),account_number:String(form.get("account_number")),account_name:String(form.get("account_name"))}); if(error)throw error; setWallet({...wallet,...data,provider:String(form.get("provider")),account_number:String(form.get("account_number")),account_name:String(form.get("account_name")),status:"aktif"}); setNotice("Wallet berhasil didaftarkan dan tersimpan di PostgreSQL."); setSelected(null); } catch(error) { setNotice(error instanceof Error?error.message:"Wallet gagal didaftarkan."); } finally { setWalletSaving(false); }
  }

  return <><AppNav active="profil"/><main className="profile-page">
    <header className="profile-header"><h1>Profil</h1><span>Kelola akun SehatiKan Anda</span></header>
    <section className="profile-content">
      <div className="profile-identity"><div className="profile-avatar" aria-hidden="true">{avatarUrl?<img src={avatarUrl} alt=""/>:name.slice(0,1).toUpperCase()}</div><div className="profile-user"><strong>{name}</strong><span>{email || "Akun SehatiKan"}</span></div><button className="profile-edit" onClick={() => setEditing(true)}>Edit Profil</button></div>
      {notice && <p className="sample-note" role="status">{notice}</p>}
      <div className="profile-menu">{items.map((item) => <button id={item.id} className="profile-menu-item" key={item.id} onClick={() => openItem(item)}><span className="profile-menu-icon" aria-hidden="true">{item.icon}</span><span><strong>{item.label}</strong><small>{item.description}</small></span><span className="profile-chevron">›</span></button>)}
        <button className="profile-menu-item profile-logout" onClick={logout}><span className="profile-menu-icon">↪</span><span><strong>Logout</strong><small>Keluar dari akun Anda</small></span><span className="profile-chevron">›</span></button>
      </div>
    </section>
    {editing && <div className="history-overlay" onClick={() => setEditing(false)}><form className="history-dialog profile-dialog" onSubmit={saveProfile} onClick={(event) => event.stopPropagation()}><button type="button" className="history-dialog-close" onClick={() => setEditing(false)} aria-label="Tutup">×</button><h2>Edit Profil</h2><div className="avatar-edit-preview">{facePreview||avatarUrl?<img src={facePreview||avatarUrl} alt="Foto profil"/>:name.slice(0,1).toUpperCase()}</div><label>Foto profil<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file&&file.size<=4*1024*1024){setFacePhoto(file);setFacePreview(URL.createObjectURL(file))}else if(file)setNotice("Foto profil harus berukuran maksimal 4 MB.")}}/></label><label>Nama lengkap<input name="full_name" defaultValue={name} required maxLength={100}/></label><label>Email<input name="email" type="email" defaultValue={email} required/></label><p>Perubahan email memerlukan konfirmasi melalui inbox.</p><button className="primary" disabled={saving}>{saving ? "Menyimpan…" : "Simpan perubahan"}</button></form></div>}
    {selected && <div className="history-overlay" onClick={() => setSelected(null)}><section className="history-dialog profile-dialog" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}><button className="history-dialog-close" onClick={() => setSelected(null)} aria-label="Tutup">×</button><span className="profile-menu-icon" aria-hidden="true">{selected.icon}</span><h2>{selected.label}</h2><p>{selected.description}</p>{selected.id === "wallet" && <form className="profile-settings wallet-form" onSubmit={saveWallet}><p className="expert-pending">{wallet ? "Wallet aktif" : "Daftarkan wallet"}</p><label>Penyedia wallet<select name="provider" defaultValue={wallet?.provider||"DANA"}><option>DANA</option><option>GoPay</option><option>OVO</option><option>ShopeePay</option></select></label><label>Nomor akun<input name="account_number" required defaultValue={wallet?.account_number||""} placeholder="Nomor HP / ID wallet"/></label><label>Nama pemilik<input name="account_name" required defaultValue={wallet?.account_name||name}/></label><button className="primary" disabled={walletSaving}>{walletSaving?"Menyimpan…":wallet?"Perbarui Wallet":"Daftarkan Wallet"}</button><small>Data wallet disimpan ke PostgreSQL dan digunakan untuk pembayaran/pencairan sesuai status layanan.</small></form>}{selected.id === "pengaturan" && <div className="profile-settings"><p>Keamanan akun menggunakan autentikasi PostgreSQL.</p></div>}{selected.id === "bantuan" && <p>Gunakan Data Ikan untuk mencatat kondisi kolam, lalu mulai konsultasi Bot AI atau cari ahli untuk mendapatkan arahan.</p>}{selected.id === "tentang" && <p>SehatiKan membantu pemilik ikan mencatat kondisi dan mengakses informasi edukatif seputar kesehatan ikan.</p>}</section></div>}
  </main></>;
}
