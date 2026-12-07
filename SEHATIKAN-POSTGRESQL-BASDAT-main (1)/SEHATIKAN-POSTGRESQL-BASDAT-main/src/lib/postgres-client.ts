type QueryState = { table: string; action: string; payload?: unknown; filters: Record<string, unknown>; select?: string; order?: { column: string; ascending?: boolean }; limit?: number };

class QueryBuilder implements PromiseLike<{ data: any; error: any }> {
  private state: QueryState;
  constructor(table: string) { this.state = { table, action: "select", filters: {} }; }
  select(columns = "*") { this.state.select = columns; return this; }
  eq(column: string, value: unknown) { this.state.filters[column] = value; return this; }
  in(column: string, value: unknown[]) { this.state.filters[column] = { in: value }; return this; }
  is(column: string, value: unknown) { this.state.filters[column] = value; return this; }
  not(column: string, _op: string, value: unknown) { this.state.filters[column] = { not: value }; return this; }
  or(value: string) { this.state.filters.or = value; return this; }
  order(column: string, options?: { ascending?: boolean }) { this.state.order = { column, ...options }; return this; }
  limit(value: number) { this.state.limit = value; return this; }
  maybeSingle() { (this.state as any).single = "maybe"; return this; }
  single() { (this.state as any).single = true; return this; }
  insert(payload: unknown) { this.state.action = "insert"; this.state.payload = payload; return this; }
  upsert(payload: unknown) { this.state.action = "upsert"; this.state.payload = payload; return this; }
  update(payload: unknown) { this.state.action = "update"; this.state.payload = payload; return this; }
  delete() { this.state.action = "delete"; return this; }
  then<TResult1 = { data: any; error: any }, TResult2 = never>(onfulfilled?: ((value: { data: any; error: any }) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null) {
    return fetch("/api/postgres/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(this.state) }).then(r => r.json()).then(onfulfilled, onrejected);
  }
}

export function createClient(_url?: string, _key?: string, _options?: unknown): any {
  return {
    from: (table: string) => new QueryBuilder(table),
    auth: {
      async getUser() { const r = await fetch("/api/postgres/auth", { cache: "no-store" }); const j = await r.json(); return { data: { user: j.user || null }, error: j.error || null }; },
      async getSession() { const r = await fetch("/api/postgres/auth", { cache: "no-store" }); const j = await r.json(); return { data: { session: j.user ? { user: j.user } : null }, error: j.error || null }; },
      async signInWithPassword(credentials: { email: string; password: string }) { const r = await fetch("/api/postgres/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "login", ...credentials }) }); const j = await r.json(); return { data: { user: j.user, session: j.user ? { user: j.user } : null }, error: j.error ? { message: j.error } : null }; },
      async signUp(payload: any) { const r = await fetch("/api/postgres/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "register", email: payload.email, password: payload.password, full_name: payload.options?.data?.full_name, user_type: payload.options?.data?.user_type }) }); const j = await r.json(); return { data: { user: j.user, session: j.user ? { user: j.user } : null }, error: j.error ? { message: j.error } : null }; },
      async signOut() { await fetch("/api/postgres/auth", { method: "DELETE" }); return { error: null }; },
      async updateUser(attributes: unknown) { const r = await fetch("/api/postgres/auth", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(attributes) }); const j = await r.json(); return { data: { user: j.user }, error: j.error ? { message: j.error } : null }; },
      async resetPasswordForEmail() { return { error: null }; },
      async verifyOtp() { return { error: null }; },
    },
    storage: { from: () => ({ upload: async (_path: string, file: File) => { const form = new FormData(); form.append("file", file); const r = await fetch("/api/uploads", { method: "POST", body: form }); const j = await r.json(); return { data: j.path ? { path: j.path } : null, error: j.error ? { message: j.error } : null }; }, createSignedUrl: async (path: string) => ({ data: { signedUrl: `/uploads/${path}` }, error: null }), remove: async () => ({ error: null }) }) },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }), removeChannel: async () => undefined,
  } as any;
}

export const getPostgres = () => createClient();
export const databaseErrorMessage = (error: any, fallback: string) => error?.message || fallback;
