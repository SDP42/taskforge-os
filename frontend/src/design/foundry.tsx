/** The Foundry kit (docs/16 §6): primitives built once, used by every app from Phase C on. They read only --f-* tokens
 *  (tokens.css), so they render correctly in the Foundry, Blueprint and Boardroom skins. Material = state:
 *  raw (incoming) · molten (in progress) · steel (verified) · cracked (failed) · etched (AI-generated) · stamped (needs a human). */
import { CSSProperties, KeyboardEvent, ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import Icon from "../lib/Icon";
import "./foundry.css";

export type Material = "raw" | "molten" | "steel" | "cracked" | "etched" | "stamped";
export type Alloy = "gold-leaf" | "copper" | "bronze" | "steel" | "brass" | "iron" | "titanium" | "silver" | "gold";
export type Provenance = { endpoint: string; seed?: number | string; file?: string; at?: number | string; note?: string; simulated?: boolean };
const alloyVar = (a?: Alloy) => (a ? ({ ["--alloy" as any]: `var(--f-alloy-${a})` } as CSSProperties) : undefined);
const MATERIAL_LABEL: Record<Material, string> = { raw: "raw", molten: "in progress", steel: "verified", cracked: "failed", etched: "AI-generated", stamped: "needs you" };

/** Solid plate with an optional alloy top edge (its Space) and material edge (its state). */
export function Plate({ title, purpose, right, material, alloy, children, className = "", ...rest }: {
  title?: ReactNode; purpose?: ReactNode; right?: ReactNode; material?: Material; alloy?: Alloy; children?: ReactNode; className?: string; [k: `data-${string}`]: string | undefined;
}) {
  return (
    <section className={`f-plate ${className}`} data-material={material} data-alloy={alloy} style={alloyVar(alloy)} {...rest}>
      {(title || right) && <header className="f-plate-head"><div>{title && <div className="f-plate-title">{title}</div>}{purpose && <div className="f-plate-purpose">{purpose}</div>}</div>{right}</header>}
      <div className="f-plate-body">{children}</div>
    </section>
  );
}

/** State badge. When it turns steel it plays the quench sweep once; cracked draws its fracture once. */
export function MaterialBadge({ material, label }: { material: Material; label?: string }) {
  const prev = useRef(material); const [fx, setFx] = useState("");
  useEffect(() => { if (prev.current !== material && material === "steel") { setFx("f-quench"); const t = setTimeout(() => setFx(""), 450); prev.current = material; return () => clearTimeout(t); } prev.current = material; }, [material]);
  return <span className={`f-mat ${fx}`} data-m={material} role="status" aria-label={`${label ?? MATERIAL_LABEL[material]} (${MATERIAL_LABEL[material]})`}><i aria-hidden />{label ?? MATERIAL_LABEL[material]}</span>;
}

/** Die-cast app badge: alloy gradient + engraved glyph (from the line icon set). No emoji. */
export function AppBadge({ glyph, alloy, size = 32, title }: { glyph: string; alloy: Alloy; size?: number; title?: string }) {
  return <span className="f-badge" style={{ ...alloyVar(alloy), width: size, height: size }} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
    <Icon name={glyph} size={Math.round(size * 0.56)} stroke={1.7} /></span>;
}

/** A number with its provenance (endpoint, seed, file, time) one click or keypress away; simulated values say so. */
export function Metric({ label, value, unit, prov, material, onReproduce }: { label: string; value: ReactNode; unit?: string; prov?: Provenance; material?: Material; onReproduce?: () => void }) {
  const [open, setOpen] = useState(false); const id = useId(); const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; addEventListener("pointerdown", h); return () => removeEventListener("pointerdown", h); }, [open]);
  return (
    <div className="f-metric" data-material={material} ref={box} style={{ position: "relative" }}>
      <div className="f-label">{label}{prov?.simulated && <> <span className="f-sim">simulated</span></>}
        {prov && <button className="f-prov-btn" aria-expanded={open} aria-controls={id} aria-label={`Where ${label} comes from`} onClick={() => setOpen((o) => !o)} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>ⓘ</button>}</div>
      <div className="f-metric-v">{value}{unit && <small>{unit}</small>}</div>
      {open && prov && (
        <div className="f-prov" id={id} role="dialog" aria-label={`Provenance of ${label}`}>
          <div><span className="f-label">source</span> <span className="f-mono">{prov.endpoint}</span></div>
          {prov.seed !== undefined && <div><span className="f-label">seed</span> <span className="f-mono">{prov.seed}</span></div>}
          {prov.file && <div><span className="f-label">file</span> <span className="f-mono">{prov.file}</span></div>}
          {prov.at && <div><span className="f-label">at</span> {typeof prov.at === "number" ? new Date(prov.at * 1000).toLocaleString() : prov.at}</div>}
          {prov.note && <div className="f-dim">{prov.note}</div>}
          {prov.simulated && <div style={{ color: "var(--f-stamp)" }}>This value comes from the company simulation, not a live system.</div>}
          {onReproduce && <button className="f-btn" onClick={() => { onReproduce(); setOpen(false); }}>↻ Reproduce</button>}
        </div>)}
    </div>
  );
}

export function Stat({ label, value }: { label: ReactNode; value: ReactNode }) {
  return <div className="f-stat"><span className="f-dim">{label}</span><b>{value}</b></div>;
}

export function Sparkline({ values, w = 120, h = 28, material }: { values: number[]; w?: number; h?: number; material?: Material }) {
  if (values.length < 2) return <svg className="f-spark" width={w} height={h} aria-hidden />;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * (w - 2) + 1).toFixed(1)},${(h - 1 - ((v - lo) / span) * (h - 2)).toFixed(1)}`).join(" ");
  return <svg className="f-spark" data-material={material} width={w} height={h} role="img" aria-label={`trend from ${lo.toFixed(1)} to ${values[values.length - 1].toFixed(1)}`}><polyline points={pts} /></svg>;
}

export type Entity = { uri: string; type: string; label: string };
/** A draggable entity (tf://type/id). Drop targets read `application/x-tf-entity`. */
export function EntityChip({ entity, onOpen }: { entity: Entity; onOpen?: (e: Entity) => void }) {
  return (
    <span className="f-chip" draggable role="button" tabIndex={0} aria-label={`${entity.type} ${entity.label} — drag onto an app, or press Enter`}
      onDragStart={(e) => { e.dataTransfer.setData("application/x-tf-entity", JSON.stringify(entity)); e.dataTransfer.setData("text/plain", entity.uri); e.dataTransfer.effectAllowed = "copy"; }}
      onClick={() => onOpen?.(entity)} onKeyDown={(e) => e.key === "Enter" && onOpen?.(entity)} data-entity={entity.uri}>
      <span className="f-chip-type">{entity.type}</span><span className="f-mono">{entity.label}</span>
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) { return <kbd className="f-kbd">{children}</kbd>; }

export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return <span className="f-tip" aria-describedby={id}>{children}<span role="tooltip" id={id}>{label}</span></span>;
}

/** Tabs with arrow-key navigation (roving focus). */
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (t: T) => void; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const key = (e: KeyboardEvent, i: number) => {
    const n = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (n >= 0) { e.preventDefault(); onChange(tabs[n].id); refs.current[n]?.focus(); }
  };
  return (
    <div className="f-tabs" role="tablist" aria-label={label}>
      {tabs.map((t, i) => <button key={t.id} ref={(el) => (refs.current[i] = el)} role="tab" className="f-tab" aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1}
        onClick={() => onChange(t.id)} onKeyDown={(e) => key(e, i)}>{t.label}</button>)}
    </div>
  );
}

export function Split({ left, right, ratio = "1fr 1fr" }: { left: ReactNode; right: ReactNode; ratio?: string }) {
  return <div className="f-split" style={{ ["--ratio" as any]: ratio }}><div style={{ minWidth: 0 }}>{left}</div><div style={{ minWidth: 0 }}>{right}</div></div>;
}

export function Empty({ title, hint, action }: { title: string; hint?: ReactNode; action?: ReactNode }) {
  return <div className="f-empty" role="status"><b>{title}</b>{hint && <div>{hint}</div>}{action}</div>;
}
export function Skeleton({ lines = 3 }: { lines?: number }) {
  return <div className="f-skel" role="status" aria-busy="true" aria-label="Loading">{Array.from({ length: lines }, (_, i) => <i key={i} style={{ width: `${92 - ((i * 23) % 40)}%` }} />)}</div>;
}
export function ErrorPlate({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div className="f-error" role="alert"><span><b style={{ color: "var(--f-crack)" }}>✕</b> {message}</span>{onRetry && <button className="f-btn" onClick={onRetry}>Retry</button>}</div>;
}
export function Toast({ children, material = "steel" }: { children: ReactNode; material?: Material }) {
  return <div className="f-toast" role="status"><MaterialBadge material={material} />{children}</div>;
}

/** Approvals: a stamp you press. Plays the stamp once, then calls onStamp. */
export function StampButton({ label, tone = "approve", onStamp, disabled }: { label: string; tone?: "approve" | "reject"; onStamp: () => void; disabled?: boolean }) {
  const [done, setDone] = useState(false);
  return <button className={`f-stampbtn ${tone === "reject" ? "reject" : ""}`} data-stamped={done || undefined} disabled={disabled || done}
    onClick={() => { setDone(true); onStamp(); }}>{done ? (tone === "reject" ? "Rejected" : "Approved") : label}</button>;
}

/** A pipeline of stages, each with a material (e.g. the Track 1 Forge Line as a 2D rail). */
export function PipelineRail({ stages, label }: { stages: { id: string; label: string; material: Material; detail?: string }[]; label: string }) {
  return (
    <ol className="f-rail" aria-label={label} style={{ listStyle: "none", margin: 0 }}>
      {stages.map((s, i) => (
        <li key={s.id} style={{ display: "contents" }}>
          {i > 0 && <span className="f-rail-bar" data-done={stages[i - 1].material === "steel" || undefined} aria-hidden />}
          <span className="f-rail-st" data-m={s.material} title={s.detail}><span className="f-rail-dot" aria-hidden /><span>{s.label}</span><span className="f-label" style={{ fontSize: 9 }}>{MATERIAL_LABEL[s.material]}</span></span>
        </li>))}
    </ol>
  );
}

/** One app's line in the Contribution Ledger (Story Mode): what it added, the evidence, how long it took. */
export function ContributionCard({ glyph, alloy, app, what, evidence, ms, material }: { glyph: string; alloy: Alloy; app: string; what: string; evidence?: ReactNode; ms?: number; material: Material }) {
  return (
    <Plate material={material} className="f-contrib-plate">
      <div className="f-contrib" style={{ padding: 0 }}>
        <AppBadge glyph={glyph} alloy={alloy} size={28} />
        <div><div className="f-label">{app}</div><div className="f-contrib-what">{what}</div>{evidence && <div className="f-contrib-ev">{evidence}</div>}</div>
        <div style={{ display: "grid", justifyItems: "end", gap: 4 }}><MaterialBadge material={material} />{ms !== undefined && <span className="f-mono f-dim">{ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`}</span>}</div>
      </div>
    </Plate>
  );
}

/** Virtualised, sortable table: renders only the visible rows (fixed row height). */
export function DataTable<R extends Record<string, any>>({ columns, rows, height = 320, rowHeight = 34, label }: {
  columns: { key: keyof R & string; label: string; width?: string; render?: (r: R) => ReactNode }[]; rows: R[]; height?: number; rowHeight?: number; label: string;
}) {
  const [top, setTop] = useState(0); const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const sorted = useMemo(() => (sort ? [...rows].sort((a, b) => (a[sort.key] > b[sort.key] ? 1 : a[sort.key] < b[sort.key] ? -1 : 0) * sort.dir) : rows), [rows, sort]);
  const grid = columns.map((c) => c.width ?? "1fr").join(" ");
  const first = Math.max(0, Math.floor(top / rowHeight) - 4), last = Math.min(sorted.length, Math.ceil((top + height) / rowHeight) + 4);
  return (
    <div className="f-table" role="table" aria-label={label} aria-rowcount={sorted.length}>
      <div className="f-table-head" role="row" style={{ gridTemplateColumns: grid }}>
        {columns.map((c) => <span key={c.key} role="columnheader" aria-sort={sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
          <button aria-label={`sort by ${c.label || c.key}`} onClick={() => setSort((s) => ({ key: c.key, dir: s?.key === c.key && s.dir === 1 ? -1 : 1 }))}>{c.label}{sort?.key === c.key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</button></span>)}
      </div>
      <div className="f-table-body" role="rowgroup" aria-label={`${label} rows`} style={{ height }} onScroll={(e) => setTop((e.target as HTMLDivElement).scrollTop)} tabIndex={0}>
        <div role="presentation" style={{ height: sorted.length * rowHeight, position: "relative" }}>
          {sorted.slice(first, last).map((r, i) => (
            <div key={first + i} className="f-table-row" role="row" aria-rowindex={first + i + 1} style={{ top: (first + i) * rowHeight, height: rowHeight, gridTemplateColumns: grid }}>
              {columns.map((c) => <span key={c.key} role="cell" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.render ? c.render(r) : String(r[c.key] ?? "")}</span>)}
            </div>))}
        </div>
      </div>
    </div>
  );
}

/** Code with line numbers; diff mode colours +/− lines; `highlight` marks a line range. (No syntax highlighter
 *  dependency yet — shiki can be added in Phase C if the plain view is not enough.) */
export function CodeView({ code, diff = false, highlight, label }: { code: string; diff?: boolean; highlight?: [number, number]; label: string }) {
  const lines = code.replace(/\n$/, "").split("\n");
  return (
    <div className="f-code" role="region" aria-label={label} tabIndex={0}>
      {lines.map((l, i) => {
        const n = i + 1; const cls = diff && l.startsWith("+") && !l.startsWith("+++") ? "add" : diff && l.startsWith("-") && !l.startsWith("---") ? "del" : highlight && n >= highlight[0] && n <= highlight[1] ? "hl" : "";
        return <div key={i} className={cls}><span className="ln">{n}</span><span>{l || " "}</span></div>;
      })}
    </div>
  );
}

/** Space → alloy, for primitives that only know a Space id. */
export const ALLOY: Record<string, Alloy> = { home: "gold-leaf", forge: "copper", evaluate: "steel", guard: "iron", operate: "brass", world: "titanium", grow: "silver", business: "gold" };
