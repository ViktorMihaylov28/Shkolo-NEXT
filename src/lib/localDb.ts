// Local IndexedDB database - replaces Supabase for data operations
// Auth still uses Supabase cloud (login, sessions unchanged)

function uid(): string {
  return crypto.randomUUID();
}

function now(): string {
  return new Date().toISOString();
}

type FilterOp = "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "like" | "ilike";
interface Filter { op: FilterOp; col: string; val: any; }

// ─── Schema ────────────────────────────────────────

const STORES: Record<string, { keyPath: string; indexes: { name: string; keyPath: string | string[] }[] }> = {
  profiles: {
    keyPath: "id", indexes: [{ name: "email", keyPath: "email" }]
  },
  user_roles: {
    keyPath: "id", indexes: [
      { name: "user_id", keyPath: "user_id" },
      { name: "user_role", keyPath: ["user_id", "role"] },
    ]
  },
  classes: {
    keyPath: "id", indexes: [],
  },
  students: {
    keyPath: "id", indexes: [
      { name: "user_id", keyPath: "user_id" },
      { name: "class_id", keyPath: "class_id" },
    ]
  },
  subjects: { keyPath: "id", indexes: [] },
  schedule: {
    keyPath: "id", indexes: [
      { name: "teacher_id", keyPath: "teacher_id" },
      { name: "class_id", keyPath: "class_id" },
    ]
  },
  lessons: {
    keyPath: "id", indexes: [
      { name: "teacher_id", keyPath: "teacher_id" },
      { name: "class_id", keyPath: "class_id" },
      { name: "subject_id", keyPath: "subject_id" },
    ]
  },
  grades: {
    keyPath: "id", indexes: [
      { name: "student_id", keyPath: "student_id" },
      { name: "class_id", keyPath: "class_id" },
      { name: "subject_id", keyPath: "subject_id" },
      { name: "teacher_id", keyPath: "teacher_id" },
    ]
  },
  absences: {
    keyPath: "id", indexes: [
      { name: "student_id", keyPath: "student_id" },
      { name: "class_id", keyPath: "class_id" },
      { name: "subject_id", keyPath: "subject_id" },
      { name: "teacher_id", keyPath: "teacher_id" },
      { name: "date", keyPath: "date" },
    ]
  },
  remarks: {
    keyPath: "id", indexes: [
      { name: "student_id", keyPath: "student_id" },
      { name: "class_id", keyPath: "class_id" },
      { name: "teacher_id", keyPath: "teacher_id" },
    ]
  },
  homework: {
    keyPath: "id", indexes: [
      { name: "class_id", keyPath: "class_id" },
      { name: "subject_id", keyPath: "subject_id" },
      { name: "teacher_id", keyPath: "teacher_id" },
    ]
  },
  curriculum: { keyPath: "id", indexes: [] },
  curriculum_topics: { keyPath: "id", indexes: [{ name: "curriculum_id", keyPath: "curriculum_id" }] },
  messages: { keyPath: "id", indexes: [{ name: "to_id", keyPath: "to_id" }, { name: "from_id", keyPath: "from_id" }] },
  school_info: { keyPath: "id", indexes: [] },
  holidays: { keyPath: "id", indexes: [] },
  homework_submissions: { keyPath: "id", indexes: [] },
  teacher_subjects: { keyPath: "id", indexes: [] },
  terms: { keyPath: "id", indexes: [] },
};

const DB_NAME = "school_hub_local";
const DB_VERSION = 2;
let _dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = (ev.target as IDBOpenDBRequest).result;
      for (const [name, cfg] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath: cfg.keyPath, autoIncrement: false });
          for (const idx of (cfg.indexes ?? [])) {
            store.createIndex(idx.name, idx.keyPath, { unique: false });
          }
        }
      }
    };
    req.onsuccess = (ev) => resolve((ev.target as IDBOpenDBRequest).result);
    req.onerror = (ev) => reject((ev.target as IDBOpenDBRequest).error);
  });
}

export function getDb(): Promise<IDBDatabase> {
  if (!_dbPromise) _dbPromise = openDb();
  return _dbPromise;
}

// ─── Query Builder ─────────────────────────────────

function parseFilterVal(raw: string): any {
  const n = Number(raw);
  return raw === "null" ? null : raw === "true" ? true : raw === "false" ? false : isNaN(n) ? raw : n;
}

function parseOrFilter(filter: string): Filter[][] {
  // Split by top-level "),and(" to get individual and(...) groups
  const groups: Filter[][] = [];
  const parts = filter.split("),and(");
  for (let i = 0; i < parts.length; i++) {
    let part = parts[i];
    if (i === 0 && part.startsWith("and(")) part = part + ")";
    else if (i > 0) {
      if (!part.startsWith("and(")) part = "and(" + part;
      if (i === parts.length - 1 && !part.endsWith(")")) part = part + ")";
    }
    if (part.startsWith("and(") && part.endsWith(")")) {
      const inner = part.slice(4, -1);
      const conds = inner.split(",").map((c) => {
        const segs = c.split(".");
        return { op: segs[1] as FilterOp, col: segs[0], val: parseFilterVal(segs.slice(2).join(".")) };
      });
      groups.push(conds);
    } else {
      const conds = part.split(",").map((c) => {
        const segs = c.split(".");
        return { op: segs[1] as FilterOp, col: segs[0], val: parseFilterVal(segs.slice(2).join(".")) };
      });
      groups.push(conds);
    }
  }
  return groups;
}

interface JoinDef { table: string; columns: string[]; fkCol: string; }

function fkColFor(table: string): string {
  if (table === "classes") return "class_id";
  if (table === "subjects") return "subject_id";
  if (table === "teachers") return "teacher_id";
  if (table === "students") return "student_id";
  if (table.endsWith("es")) return table.slice(0, -2) + "_id";
  if (table.endsWith("s")) return table.slice(0, -1) + "_id";
  return table + "_id";
}

class QueryBuilder {
  private _table: string;
  private _selectCols = "*";
  private _filters: Filter[] = [];
  private _inFilter: { col: string; vals: any[] } | null = null;
  private _orFilter: Filter[][] | null = null;
  private _orderCol: string | null = null;
  private _orderDir: "asc" | "desc" = "asc";
  private _limitVal: number | null = null;
  private _singleMode = false;
  private _maybeSingle = false;
  private _countExact = false;
  private _headOnly = false;
  private _joins: JoinDef[] = [];

  constructor(table: string) { this._table = table; }

  select(columns?: string, opts?: { count?: "exact" | "planned" | "estimated"; head?: boolean }) {
    this._selectCols = columns ?? "*";
    this._countExact = opts?.count === "exact";
    this._headOnly = opts?.head ?? false;
    this._joins = [];
    if (columns) {
      const parts = columns.split(",").map((c) => c.trim());
      for (const p of parts) {
        const m = p.match(/^(\w+)\(([^)]+)\)$/);
        if (m) {
          this._joins.push({ table: m[1], columns: m[2].split(",").map((c) => c.trim()), fkCol: fkColFor(m[1]) });
        }
      }
    }
    return this;
  }
  eq(col: string, val: any) { this._filters.push({ op: "eq", col, val }); return this; }
  neq(col: string, val: any) { this._filters.push({ op: "neq", col, val }); return this; }
  gt(col: string, val: any) { this._filters.push({ op: "gt", col, val }); return this; }
  gte(col: string, val: any) { this._filters.push({ op: "gte", col, val }); return this; }
  lt(col: string, val: any) { this._filters.push({ op: "lt", col, val }); return this; }
  lte(col: string, val: any) { this._filters.push({ op: "lte", col, val }); return this; }
  like(col: string, val: any) { this._filters.push({ op: "like", col, val }); return this; }
  ilike(col: string, val: any) { this._filters.push({ op: "ilike", col, val }); return this; }
  is(col: string, val: null) { this._filters.push({ op: "eq", col, val }); return this; }
  in(col: string, vals: any[]) { this._inFilter = { col, vals }; return this; }
  not(col: string, op: FilterOp, val: any) {
    if (op === "eq") this._filters.push({ op: "neq", col, val });
    else if (op === "neq") this._filters.push({ op: "eq", col, val });
    return this;
  }
  or(filter: string) { this._orFilter = parseOrFilter(filter); return this; }
  order(col: string, opts?: { ascending?: boolean }) {
    this._orderCol = col;
    this._orderDir = opts?.ascending === false ? "desc" : "asc";
    return this;
  }
  limit(n: number) { this._limitVal = n; return this; }
  single() { this._singleMode = true; return this; }
  maybeSingle() { this._maybeSingle = true; return this; }

  then<T = any>(
    onfulfilled?: ((value: any) => any) | null,
    onrejected?: ((reason: any) => any) | null
  ): Promise<any> {
    return this.exec<T>().then(onfulfilled, onrejected);
  }

  private match(item: any): boolean {
    for (const f of this._filters) {
      const val = item[f.col];
      switch (f.op) {
        case "eq": if (f.val === null ? val != null : val !== f.val) return false; break;
        case "neq": if (val === f.val) return false; break;
        case "gt": if (val == null || val <= f.val) return false; break;
        case "gte": if (val == null || val < f.val) return false; break;
        case "lt": if (val == null || val >= f.val) return false; break;
        case "lte": if (val == null || val > f.val) return false; break;
        case "like":
        case "ilike": {
          if (val == null) return false;
          const strVal = typeof val === "object" ? JSON.stringify(val) : String(val);
          const pattern = String(f.val).replace(/%/g, ".*");
          if (!new RegExp(`^${pattern}$`, f.op === "ilike" ? "i" : "").test(strVal)) return false;
          break;
        }
      }
    }
    if (this._inFilter && !this._inFilter.vals.includes(item[this._inFilter.col])) return false;
    if (this._orFilter) {
      const orOk = this._orFilter.some((group) =>
        group.every((f) => {
          const v = item[f.col];
          if (f.op === "eq") return f.val === null ? v == null : v === f.val;
          if (f.op === "neq") return v !== f.val;
          return false;
        })
      );
      if (!orOk) return false;
    }
    return true;
  }

  private project(item: any): any {
    if (this._selectCols === "*") return { ...item };
    const cols = this._selectCols.split(",").map((c) => c.trim());
    const r: any = {};
    for (const c of cols) {
      if (c === "count") continue;
      if (c.includes("(")) continue; // skip joins like "classes(name)"
      if (c === "*") { Object.assign(r, item); continue; }
      r[c] = item[c];
    }
    return r;
  }

  async exec<T = any>(): Promise<{ data: T | null; error: any | null; count: number | null }> {
    try {
      const db = await getDb();
      return new Promise((resolve) => {
        if (!db.objectStoreNames.contains(this._table)) {
          if (this._singleMode) return resolve({ data: null as any, error: { message: "No rows found", code: "PGRST116", details: null, hint: null }, count: null });
          if (this._maybeSingle) return resolve({ data: null as T, error: null, count: null });
          return resolve({ data: [] as T, error: null, count: this._countExact ? 0 : null });
        }
        const tx = db.transaction(this._table, "readonly");
        const req = tx.objectStore(this._table).getAll();
        req.onsuccess = async () => {
          let results = req.result.filter((item) => this.match(item));
          const count = this._countExact ? results.length : null;
          if (this._headOnly) return resolve({ data: null, error: null, count });

          if (this._orderCol) {
            const c = this._orderCol, d = this._orderDir;
            results.sort((a: any, b: any) => a[c] < b[c] ? (d === "asc" ? -1 : 1) : a[c] > b[c] ? (d === "asc" ? 1 : -1) : 0);
          }
          if (this._limitVal != null) results = results.slice(0, this._limitVal);
          results = results.map((item) => this.project(item));

          // Resolve joins
          if (this._joins.length > 0) {
            try {
              for (const join of this._joins) {
                const fkValues = [...new Set(results.map((r: any) => r[join.fkCol]).filter(Boolean))];
                if (fkValues.length === 0) continue;
                const tx2 = db.transaction(join.table, "readonly");
                const all = await new Promise<any[]>((res) => {
                  const r2 = tx2.objectStore(join.table).getAll();
                  r2.onsuccess = () => res(r2.result);
                  r2.onerror = () => res([]);
                });
                const map = new Map<string, any>();
                for (const row of all) {
                  if (fkValues.includes(row.id)) {
                    const obj: any = {};
                    for (const col of join.columns) obj[col] = row[col];
                    map.set(row.id, obj);
                  }
                }
                for (const r of results) {
                  (r as any)[join.table] = map.get(r[join.fkCol]) ?? null;
                }
              }
            } catch { /* join failures are non-fatal */ }
          }

          if (this._singleMode) {
            if (results.length === 0) return resolve({ data: null as any, error: { message: "No rows found", code: "PGRST116", details: null, hint: null }, count: null });
            return resolve({ data: results[0] as T, error: null, count: null });
          }
          if (this._maybeSingle) return resolve({ data: (results[0] ?? null) as T, error: null, count: null });
          resolve({ data: results as T, error: null, count });
        };
        req.onerror = () => resolve({ data: null, error: { message: "DB error" }, count: null });
      });
    } catch (err: any) {
      return { data: null, error: { message: err.message }, count: null };
    }
  }
}

// ─── Insert ────────────────────────────────────────

class InsertBuilder {
  constructor(private _table: string, private _data: any) {}
  then<T = any>(
    onfulfilled?: ((value: any) => any) | null,
    onrejected?: ((reason: any) => any) | null
  ): Promise<any> { return this.exec<T>().then(onfulfilled, onrejected); }
  private async exec<T = any>(): Promise<{ data: T | null; error: any | null }> {
    try {
      const db = await getDb();
      const items = Array.isArray(this._data) ? this._data : [this._data];
      const nowStr = now();
      for (const item of items) {
        if (!item.id) item.id = uid();
        if (!item.created_at) item.created_at = nowStr;
      }
      return new Promise((resolve) => {
        if (!db.objectStoreNames.contains(this._table)) return resolve({ data: null, error: { message: "Store not found" } });
        const tx = db.transaction(this._table, "readwrite");
        const store = tx.objectStore(this._table);
        for (const item of items) store.add({ ...item });
        tx.oncomplete = () => resolve({ data: (Array.isArray(this._data) ? items : items[0]) as T, error: null });
        tx.onerror = () => resolve({ data: null, error: { message: "Insert failed" } });
      });
    } catch (err: any) { return { data: null, error: { message: err.message } }; }
  }
}

// ─── Update ────────────────────────────────────────

class UpdateBuilder {
  private _filters: Filter[] = [];
  private _inFilter: { col: string; vals: any[] } | null = null;
  constructor(private _table: string, private _data: any) {}
  eq(col: string, val: any) { this._filters.push({ op: "eq", col, val }); return this; }
  neq(col: string, val: any) { this._filters.push({ op: "neq", col, val }); return this; }
  in(col: string, vals: any[]) { this._inFilter = { col, vals }; return this; }
  is(col: string, val: null) { this._filters.push({ op: "eq", col, val }); return this; }
  then<T = any>(
    onfulfilled?: ((value: any) => any) | null,
    onrejected?: ((reason: any) => any) | null
  ): Promise<any> { return this.exec<T>().then(onfulfilled, onrejected); }
  private async exec<T = any>(): Promise<{ data: T | null; error: any | null }> {
    try {
      const db = await getDb();
      return new Promise((resolve) => {
        if (!db.objectStoreNames.contains(this._table)) return resolve({ data: null as T, error: null });
        const tx = db.transaction(this._table, "readwrite");
        const req = tx.objectStore(this._table).getAll();
        req.onsuccess = () => {
          const updated: any[] = [];
          for (const item of req.result) {
            let match = true;
            for (const f of this._filters) {
              if (f.op === "eq") { const v = item[f.col]; if (f.val === null ? v != null : v !== f.val) { match = false; break; } }
              if (f.op === "neq" && item[f.col] === f.val) { match = false; break; }
            }
            if (this._inFilter && !this._inFilter.vals.includes(item[this._inFilter.col])) match = false;
            if (match) {
              const updatedItem = { ...item, ...this._data, updated_at: now() };
              tx.objectStore(this._table).put(updatedItem);
              updated.push(updatedItem);
            }
          }
          tx.oncomplete = () => resolve({ data: updated as T, error: null });
          tx.onerror = () => resolve({ data: null, error: { message: "Update failed" } });
        };
      });
    } catch (err: any) { return { data: null, error: { message: err.message } }; }
  }
}

// ─── Delete ────────────────────────────────────────

class DeleteBuilder {
  private _filters: Filter[] = [];
  private _inFilter: { col: string; vals: any[] } | null = null;
  constructor(private _table: string) {}
  eq(col: string, val: any) { this._filters.push({ op: "eq", col, val }); return this; }
  in(col: string, vals: any[]) { this._inFilter = { col, vals }; return this; }
  is(col: string, val: null) { this._filters.push({ op: "eq", col, val }); return this; }
  then<T = any>(
    onfulfilled?: ((value: any) => any) | null,
    onrejected?: ((reason: any) => any) | null
  ): Promise<any> { return this.exec<T>().then(onfulfilled, onrejected); }
  private async exec<T = any>(): Promise<{ data: T | null; error: any | null }> {
    try {
      const db = await getDb();
      return new Promise((resolve) => {
        if (!db.objectStoreNames.contains(this._table)) return resolve({ data: null as T, error: null });
        const tx = db.transaction(this._table, "readwrite");
        const req = tx.objectStore(this._table).getAll();
        req.onsuccess = () => {
          for (const item of req.result) {
            let match = true;
            for (const f of this._filters) {
              if (f.op === "eq") { const v = item[f.col]; if (f.val === null ? v != null : v !== f.val) { match = false; break; } }
            }
            if (this._inFilter && !this._inFilter.vals.includes(item[this._inFilter.col])) match = false;
            if (match) tx.objectStore(this._table).delete(item.id);
          }
          tx.oncomplete = () => resolve({ data: null as any, error: null });
          tx.onerror = () => resolve({ data: null, error: { message: "Delete failed" } });
        };
      });
    } catch (err: any) { return { data: null, error: { message: err.message } }; }
  }
}

// ─── Migration from Supabase ───────────────────────

export async function migrateFromSupabase(supabaseClient: any): Promise<void> {
  const migrated = localStorage.getItem("sh_migrated");
  if (migrated === "1") {
    console.log("localDb: migration already done, skipping");
    return;
  }
  console.log("localDb: starting migration from cloud...");

  // Only migrate tables that likely exist in cloud
  // Skip curriculum, topics, messages, school_info, terms (may not exist)
  const cloudTables = ["profiles", "user_roles", "classes", "students", "subjects", "schedule", "lessons", "grades", "absences", "remarks", "homework", "curriculum_topics", "messages", "terms", "holidays", "homework_submissions", "teacher_subjects"];
  const db = await getDb();

  for (const table of cloudTables) {
    try {
      const { data, error } = await supabaseClient.from(table).select("*");
      if (error) { console.warn(`localDb: ${table} error:`, error); continue; }
      if (!data || data.length === 0) { console.log(`localDb: ${table}: 0 rows`); continue; }

      const tx = db.transaction(table, "readwrite");
      const store = tx.objectStore(table);
      let count = 0;
      for (const row of data) {
        if (table === "profiles") {
          (row as any).middle_name = null;
          (row as any).phone = null;
          (row as any).status = (row as any).status ?? "active";
        }
        try { store.add(row); count++; } catch { /* dupes ok */ }
      }
      await new Promise<void>((resolve) => { tx.oncomplete = () => resolve(); tx.onerror = () => resolve(); });
      console.log(`localDb: ${table}: ${count} rows migrated`);
    } catch (e) { console.warn(`localDb: ${table} failed:`, e); }
  }

  localStorage.setItem("sh_migrated", "1");
  console.log("localDb: migration complete");
}

// ─── Public API ────────────────────────────────────

export const localDb = {
  from: (table: string) => ({
    select: (columns?: string, opts?: any) => new QueryBuilder(table).select(columns, opts),
    insert: (data: any) => new InsertBuilder(table, data),
    update: (data: any) => new UpdateBuilder(table, data),
    delete: () => new DeleteBuilder(table),
    upsert: (data: any) => new InsertBuilder(table, data),
  }),
};
