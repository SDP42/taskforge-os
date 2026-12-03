export { get, post } from "../../../lib/api";
export async function del<T = any>(path: string): Promise<T> {
  const r = await fetch(`/api${path}`, { method: "DELETE" });
  if (!r.ok) throw new Error(`${r.status} ${path}`);
  return r.json();
}
export async function postText<T = any>(path: string, text: string, type = "text/csv"): Promise<T> {
  const r = await fetch(`/api${path}`, { method: "POST", headers: { "content-type": type }, body: text });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}
export const MODE_MAT: Record<string, "steel" | "molten" | "raw" | "cracked"> = { live: "steel", sandbox: "molten", planned: "raw", refused: "cracked" };
export const when = (t?: number | null) => (t ? new Date(t * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
