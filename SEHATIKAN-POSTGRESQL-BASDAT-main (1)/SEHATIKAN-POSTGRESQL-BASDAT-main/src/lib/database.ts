import { createClient } from "./postgres-client";

let browserClient: any = null;
export function getPostgres() { if (!browserClient) browserClient = createClient(); return browserClient; }
export function databaseErrorMessage(error: unknown, fallback: string) { const value = error as { code?: string; message?: string } | null; return value?.message || fallback; }
