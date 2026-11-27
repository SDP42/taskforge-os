export const API = "/api";

export async function get<T = any>(path: string): Promise<T> {
  const r = await fetch(API + path);
  if (!r.ok) throw new Error(`${r.status} ${path}`);
  return r.json();
}

export async function post<T = any>(path: string, body: unknown = {}): Promise<T> {
  const r = await fetch(API + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${r.status} ${path}`);
  return r.json();
}

export async function pollJob(id: string, onLog: (lines: string[]) => void): Promise<any> {
  let since = 0;
  for (;;) {
    const j = await get(`/jobs/${id}?since=${since}`);
    if (j.logs.length) onLog(j.logs);
    since = j.log_count;
    if (j.status !== "running") return j;
    await new Promise((r) => setTimeout(r, 600));
  }
}

export const DEPTS = [
  { key: "sales", name: "Sales", color: "#22d3ee" },
  { key: "marketing", name: "Marketing", color: "#f472b6" },
  { key: "hr", name: "HR", color: "#a78bfa" },
  { key: "finance", name: "Finance", color: "#34d399" },
  { key: "operations", name: "Operations", color: "#fbbf24" },
  { key: "support", name: "Support", color: "#fb7185" },
  { key: "legal", name: "Legal", color: "#e2e8f0" },
  { key: "engineering", name: "Engineering", color: "#60a5fa" },
  { key: "data", name: "Data", color: "#2dd4bf" },
  { key: "procurement", name: "Procurement", color: "#f59e0b" },
  { key: "security", name: "Security", color: "#ef4444" },
  { key: "success", name: "Success", color: "#4ade80" },
  { key: "product", name: "Product", color: "#c084fc" },
  { key: "facilities", name: "Facilities", color: "#94a3b8" },
];
export const deptColor = (k: string) => DEPTS.find((d) => d.key === k)?.color ?? "#94a3b8";
