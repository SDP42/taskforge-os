/** F13 Repeatability Proof — the factory is repeatable, not lucky. Three exhibits, all from real backend work:
 *  1. The experiment: two independent seeded generations build Merkle trees that face each other and meet at one seal.
 *     Click any task on run 2 to tamper with it in the browser: the red path climbs to the root and the seal breaks.
 *  2. The comparator: run 1's root vs run 2's root, digit by digit, and vs a control seed (which must differ).
 *  3. Inclusion: pick any task in the store; the server sends its audit path and your browser recomputes the root
 *     with WebCrypto — the server never says "trust me". */
import { useEffect, useMemo, useState } from "react";
import { deptColor, get, pollJob, post } from "../../lib/api";
import "../apps/forge.css";
import "./proof.css";

type Run = { ids: string[]; levels: string[][]; elapsed_s?: number; batch_hash?: string; tasks?: { id: string; title: string; department: string; line: string }[] };
type Res = { seed: number; departments?: string[]; run1: Run; run2: Run; control: Run; identical: boolean; control_differs: boolean };

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function rebuild(leaves: string[]) {
  const levels = [leaves.slice()];
  while (levels[levels.length - 1].length > 1) {
    const cur = levels[levels.length - 1].slice(); if (cur.length % 2) cur.push(cur[cur.length - 1]);
    const nxt: string[] = []; for (let i = 0; i < cur.length; i += 2) nxt.push(await sha(cur[i] + cur[i + 1]));
    levels.push(nxt);
  }
  return levels;
}
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/* ---------- 1 · mirrored trees ---------- */
function Mirror({ res, r2, shown, tampered, onTamper }: { res: Res; r2: string[][]; shown: number; tampered: number | null; onTamper: (i: number) => void }) {
  const W = 1000, L = res.run1.levels.length, n = res.run1.levels[0].length;
  const H = Math.max(300, n * 40 + 40);
  const ys = useMemo(() => {
    const out: number[][] = [Array.from({ length: n }, (_, i) => 30 + (i + 0.5) * ((H - 60) / n))];
    for (let l = 1; l < L; l++) {
      const prev = out[l - 1], cnt = res.run1.levels[l].length;
      out.push(Array.from({ length: cnt }, (_, j) => (prev[2 * j] + (prev[2 * j + 1] ?? prev[2 * j])) / 2));
    }
    return out;
  }, [n, L, H, res]);
  const span = 470 - 240; // leaf column → root column, each side
  const xL = (l: number) => 240 + (l / Math.max(1, L - 1)) * span;
  const xR = (l: number) => W - xL(l);
  const bad = (l: number, i: number) => r2[l]?.[i] !== res.run1.levels[l][i];
  const t1 = res.run1.tasks ?? [], t2 = res.run2.tasks ?? [];
  const rootBad = bad(L - 1, 0);
  const sealed = shown >= L;
  const side = (lv: string[][], x: (l: number) => number, color: string, mark: boolean) => lv.map((row, l) => row.map((h, i) => {
    if (l > shown) return null;
    const isBad = mark && bad(l, i);
    return (
      <g key={`${l}-${i}`} className={`pf-node ${isBad ? "bad" : ""}`} style={{ ["--d" as any]: `${l * 0.28}s` }}>
        {l < L - 1 && <path className="pf-edge" d={`M${x(l)} ${ys[l][i]} C ${(x(l) + x(l + 1)) / 2} ${ys[l][i]}, ${(x(l) + x(l + 1)) / 2} ${ys[l + 1][Math.floor(i / 2)]}, ${x(l + 1)} ${ys[l + 1][Math.floor(i / 2)]}`}
          stroke={isBad || (mark && bad(l + 1, Math.floor(i / 2))) ? "var(--f-crack)" : color} />}
        {l < L - 1 && <>
          <circle cx={x(l)} cy={ys[l][i]} r={l === 0 ? 5 : 6.5} className="pf-dot" stroke={isBad ? "var(--f-crack)" : color} />
          <text x={x(l)} y={ys[l][i] - 10} className="pf-hex" textAnchor="middle">{h.slice(0, 6)}</text>
        </>}
      </g>);
  }));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pf-mirror" role="img" aria-label={`Run 1 and run 2 Merkle trees, ${n} tasks each; roots ${rootBad ? "differ" : "match"}`}>
      <defs>
        <radialGradient id="pfSeal"><stop offset="0" stopColor={rootBad ? "#ea5257" : "#f5c46a"} stopOpacity=".45" /><stop offset="1" stopColor={rootBad ? "#ea5257" : "#f5c46a"} stopOpacity="0" /></radialGradient>
      </defs>
      <text x={xL(0)} y={16} className="pf-col">RUN 1 · SEED {res.seed}</text>
      <text x={xR(0)} y={16} className="pf-col" textAnchor="end">RUN 2 · SEED {res.seed}</text>
      {t1.map((t, i) => (
        <g key={t.id} className="pf-leaf" style={{ ["--d" as any]: "0s" }}>
          <circle cx={14} cy={ys[0][i]} r={3.5} fill={deptColor(t.department)} />
          <text x={24} y={ys[0][i] + 4} className="pf-title">{cut(t.title, 30)}</text>
        </g>))}
      {t2.map((t, i) => (
        <g key={t.id} className={`pf-leaf hit ${tampered === i ? "bad" : ""}`} onClick={() => onTamper(i)} role="button" tabIndex={0}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onTamper(i); }} aria-label={`Tamper with ${t.title}`}>
          <rect x={W - 232} y={ys[0][i] - 14} width={226} height={28} rx={6} className="pf-hitbox" />
          <text x={W - 24} y={ys[0][i] + 4} className="pf-title" textAnchor="end">{cut(t.title, 30)}</text>
          <circle cx={W - 14} cy={ys[0][i]} r={3.5} fill={tampered === i ? "var(--f-crack)" : deptColor(t.department)} />
        </g>))}
      {side(res.run1.levels, xL, "var(--pf-a)", false)}
      {side(r2, xR, "var(--pf-b)", true)}
      {sealed && <>
        <line x1={xL(L - 1)} y1={ys[L - 1][0]} x2={xR(L - 1)} y2={ys[L - 1][0]} className={`pf-bridge ${rootBad ? "bad" : ""}`} />
        <circle cx={W / 2} cy={ys[L - 1][0]} r={64} fill="url(#pfSeal)" />
        <circle cx={xL(L - 1)} cy={ys[L - 1][0]} r={9} className="pf-root" stroke="var(--pf-a)" />
        <circle cx={xR(L - 1)} cy={ys[L - 1][0]} r={9} className="pf-root" stroke={rootBad ? "var(--f-crack)" : "var(--pf-b)"} />
        <g className={`pf-seal ${rootBad ? "bad" : ""}`} transform={`translate(${W / 2} ${ys[L - 1][0]})`}>
          <circle r={26} />
          {rootBad ? <path d="M-8 -8 L8 8 M8 -8 L-8 8" /> : <path d="M-9 0 L-3 6 L9 -7" />}
        </g>
        <text x={W / 2} y={ys[L - 1][0] + 48} textAnchor="middle" className={`pf-verdict ${rootBad ? "bad" : ""}`}>{rootBad ? "ROOTS DIFFER" : "IDENTICAL ROOT"}</text>
        <text x={W / 2} y={ys[L - 1][0] + 64} textAnchor="middle" className="pf-hex">{res.run1.levels[L - 1][0].slice(0, rootBad ? 8 : 16)}{rootBad ? ` ≠ ${r2[L - 1][0].slice(0, 8)}` : ""}</text>
      </>}
    </svg>);
}

/* ---------- 2 · digit comparator ---------- */
function Compare({ label, a, b, kind }: { label: string; a: string; b: string; kind: "same" | "control" }) {
  const same = [...a].filter((c, i) => c === b[i]).length;
  return (
    <div className={`pf-cmp ${kind}`}>
      <div className="pf-cmp-h"><b>{label}</b><span>{same}/64 digits agree{kind === "control" ? " — chance level is ~4" : ""}</span></div>
      <div className="pf-cells" aria-label={b}>{[...b].map((c, i) => <i key={i} className={c === a[i] ? "eq" : "ne"} style={{ ["--d" as any]: `${i * 12}ms` }}>{c}</i>)}</div>
    </div>);
}

/* ---------- 3 · inclusion proof, verified in the browser ---------- */
function Inclusion() {
  const [tasks, setTasks] = useState<{ id: string; title: string; department: string }[]>([]);
  const [root, setRoot] = useState<{ root: string; leaves: number; depth: number } | null>(null);
  const [id, setId] = useState(""); const [steps, setSteps] = useState<{ side: string; sib: string; out: string }[] | null>(null);
  const [leaf, setLeaf] = useState(""); const [ok, setOk] = useState<boolean | null>(null); const [err, setErr] = useState("");
  useEffect(() => {
    get("/evidence/merkle").then(setRoot).catch(() => setErr("Could not read the store's Merkle root."));
    get("/tasks").then((ts: any[]) => { setTasks(ts.map((t) => ({ id: t.id, title: t.title, department: t.department }))); if (ts[0]) setId(ts[Math.min(17, ts.length - 1)].id); }).catch(() => undefined);
  }, []);
  const check = async (tid: string) => {
    setSteps(null); setOk(null); setErr("");
    try {
      const p = await get(`/evidence/proof/${encodeURIComponent(tid)}`);
      let h: string = p.leaf; const out: { side: string; sib: string; out: string }[] = [];
      for (const s of p.path) { h = s.side === "left" ? await sha(s.hash + h) : await sha(h + s.hash); out.push({ side: s.side, sib: s.hash, out: h }); }
      setLeaf(p.leaf); setSteps(out); setOk(h === (root?.root ?? p.root));
    } catch { setErr("No proof for that task id."); }
  };
  useEffect(() => { if (id && root) check(id); }, [id, root]); // eslint-disable-line react-hooks/exhaustive-deps
  const t = tasks.find((x) => x.id === id);
  return (
    <section className="fg-plate pf-inc">
      <div className="fg-ph"><b>3 · Is this task in the sealed store?</b><span className="sp">{root ? `${root.leaves} leaves · depth ${root.depth}` : ""}</span></div>
      <div className="fg-body">
        <p className="fg-note">The server sends only the task's hash and its {root?.depth ?? "—"} sibling hashes. <b>Your browser</b> hashes its way up with WebCrypto and compares with the published root.</p>
        <label className="fg-field"><span>task</span>
          <select className="fg-in" value={id} onChange={(e) => setId(e.target.value)}>{tasks.map((x) => <option key={x.id} value={x.id}>{x.id} · {cut(x.title, 60)}</option>)}</select></label>
        {err && <p className="fg-err">{err}</p>}
        {steps && (
          <ol className="pf-chain">
            <li className="leaf" style={{ ["--c" as any]: t ? deptColor(t.department) : "var(--f-steel)" }}><i /><span className="k">leaf</span><code>{leaf.slice(0, 20)}…</code><em>{t ? cut(t.title, 34) : id}</em></li>
            {steps.map((s, i) => (
              <li key={i} style={{ ["--d" as any]: `${i * 60}ms` }}><i /><span className="k">L{i + 1}</span><code>{s.out.slice(0, 20)}…</code><em>+ sibling {s.sib.slice(0, 8)} on the {s.side}</em></li>))}
            <li className={`root ${ok ? "ok" : "bad"}`}><i /><span className="k">root</span><code>{(root?.root ?? "").slice(0, 20)}…</code><em>{ok ? "matches the published root ✓" : "does NOT match ✕"}</em></li>
          </ol>)}
      </div>
    </section>);
}

/* ---------- app ---------- */
export default function ProofTree() {
  const [res, setRes] = useState<Res | null>(null); const [log, setLog] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const [shown, setShown] = useState(-1); const [tampered, setTampered] = useState<{ i: number; levels: string[][] } | null>(null);
  const [store, setStore] = useState<{ root: string; leaves: number; depth: number } | null>(null);
  useEffect(() => { get("/evidence/merkle").then(setStore).catch(() => undefined); }, []);
  const run = async () => {
    setBusy(true); setRes(null); setLog([]); setShown(-1); setTampered(null); setErr("");
    try {
      const j = await post("/viz/repeatability?seed=42");
      const done = await pollJob(j.id, (l) => setLog((x) => [...x, ...l]));
      if (done.status !== "done") throw new Error(done.logs?.at(-1) ?? "job failed");
      setRes(done.result);
    } catch (e: any) { setErr(String(e?.message ?? e)); }
    setBusy(false);
  };
  useEffect(() => {
    if (!res) return;
    const L = res.run1.levels.length; let k = 0;
    const t = setInterval(() => { setShown(k); k++; if (k > L) clearInterval(t); }, 420);
    return () => clearInterval(t);
  }, [res]);
  const tamper = async (i: number) => {
    if (!res) return;
    if (tampered?.i === i) { setTampered(null); return; }
    const leaves = res.run2.levels[0].slice(); leaves[i] = await sha(`tampered:${leaves[i]}`);
    setTampered({ i, levels: await rebuild(leaves) });
  };
  const r2 = tampered?.levels ?? res?.run2.levels ?? [];
  const phase = (k: 1 | 2 | 3) => {
    const hit = k === 3 ? log.some((l) => l.startsWith("control")) : log.some((l) => l.startsWith(`run ${k}: root`));
    const started = k === 3 ? log.some((l) => l.startsWith("run 2: root")) : log.some((l) => l.startsWith(`run ${k}:`));
    return hit || res ? "ok" : busy && started ? "run" : "";
  };
  const last = (lv?: string[][]) => (lv && lv.length ? lv[lv.length - 1][0] : "");
  const root1 = last(res?.run1.levels), root2 = last(r2), rootC = last(res?.control.levels);
  const tt = tampered && res?.run2.tasks?.[tampered.i];

  return (
    <div className="fg pf" data-testid="proof">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={busy ? "live" : ""} />Forge · repeatability proof</div>
          <h2>Same seed, same batch, byte for byte</h2>
          <p>Every task has a content hash; the hashes fold into a Merkle root. If generation were random, two runs would never share a root. Change one character of one task and the root changes.</p>
        </div>
        <div className="fg-ro" aria-label="Sealed store">
          <div><span>store root</span><b className="cu" title={store?.root}>{store ? `${store.root.slice(0, 10)}…` : "—"}</b></div>
          <div><span>tasks sealed</span><b>{store?.leaves ?? "—"}</b></div>
          <div><span>proof length</span><b>{store ? `${store.depth} hashes` : "—"}</b></div>
        </div>
      </header>

      <section className="fg-plate">
        <div className="fg-ph"><b>1 · The experiment</b>
          <span className="pf-phases">
            <span className={phase(1)}><i />run 1 · seed 42</span><span className={phase(2)}><i />run 2 · seed 42</span><span className={phase(3)}><i />control · seed 43</span>
          </span>
          <span className="sp" />
          {res && <span className="pf-hint">{tampered ? <>tampered: <b>{tt ? cut(tt.title, 40) : ""}</b> · click it again to undo</> : "click any task on run 2 to tamper with it"}</span>}
        </div>
        {!res ? (
          <div className="pf-empty">
            <div className="pf-ghost" aria-hidden>
              <svg viewBox="0 0 600 140">{[0, 1].map((s) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                const x0 = s ? 590 : 10, y = 12 + i * 16, x1 = s ? 420 : 180, y1 = 12 + (Math.floor(i / 4) * 4 + 1.5) * 16;
                return <path key={`${s}${i}`} d={`M${x0} ${y} C ${(x0 + x1) / 2} ${y}, ${(x0 + x1) / 2} ${y1}, ${x1} ${y1} L 300 70`} />; }))}<circle cx="300" cy="70" r="16" /></svg>
            </div>
            <div>
              <h3>Generate the same batch twice, independently</h3>
              <p className="fg-note">The factory runs seed 42 twice ({["sales", "hr", "finance", "support"].join(", ")}; 8 tasks each), builds a Merkle tree for each run, then runs seed 43 as a control. About a minute.</p>
              <button className="fg-go" disabled={busy} onClick={run}><svg viewBox="0 0 12 12" aria-hidden><path d="M3 2l7 4-7 4z" /></svg>{busy ? "Generating…" : "Run the experiment"}</button>
              {busy && <div className="pf-log">{log.slice(-3).map((l, i) => <div key={i}>{l}</div>)}</div>}
              {err && <p className="fg-err" style={{ marginTop: 10 }}>{err}</p>}
            </div>
          </div>
        ) : <div className="pf-stage"><Mirror res={res} r2={r2} shown={shown} tampered={tampered?.i ?? null} onTamper={tamper} /></div>}
      </section>

      <div className="pf-row">
        <section className="fg-plate">
          <div className="fg-ph"><b>2 · Digit by digit</b><span className="sp">sha-256 root, 64 hex digits</span></div>
          <div className="fg-body">
            {res ? <>
              <div className="pf-cmp base"><div className="pf-cmp-h"><b>run 1 · seed {res.seed}</b><span>{res.run1.elapsed_s}s</span></div><div className="pf-cells">{[...root1].map((c, i) => <i key={i}>{c}</i>)}</div></div>
              <Compare label={`run 2 · seed ${res.seed}${tampered ? " · tampered" : ""}`} a={root1} b={root2} kind="same" />
              <Compare label={`control · seed ${res.seed + 1}`} a={root1} b={rootC} kind="control" />
              <p className="fg-note">{tampered ? <>One task changed, so <b>{[...root2].filter((c, i) => c !== root1[i]).length} of 64</b> digits moved: the root exposes any edit.</>
                : <>Run 2 matches run 1 in all 64 digits; seed 43 agrees only by chance. <b>The seed decides the batch, not luck.</b></>}</p>
            </> : <p className="fg-note">Run the experiment to compare the roots.</p>}
          </div>
        </section>
        <Inclusion />
      </div>
    </div>);
}
