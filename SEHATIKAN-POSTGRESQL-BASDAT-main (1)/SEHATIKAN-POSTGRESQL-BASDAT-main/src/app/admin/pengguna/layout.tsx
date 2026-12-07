import type { ReactNode } from "react";
import AdminShell from "@/components/admin/AdminShell";

export default function AdminUsersLayout({ children }: { children: ReactNode }) {
  return (
    <AdminShell active="users" title="Manajemen Pengguna">
      {children}
    </AdminShell>
  );
}
