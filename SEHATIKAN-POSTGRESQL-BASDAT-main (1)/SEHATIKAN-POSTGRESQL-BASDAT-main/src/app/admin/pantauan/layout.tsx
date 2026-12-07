import type { ReactNode } from "react";
import AdminShell from "@/components/admin/AdminShell";

export default function AdminMonitoringLayout({ children }: { children: ReactNode }) {
  return (
    <AdminShell active="analytics" title="Laporan & Analitik">
      {children}
    </AdminShell>
  );
}
