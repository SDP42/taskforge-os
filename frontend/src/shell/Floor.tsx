/** The Floor (docs/16 §5.1): a zoomable map of the whole product behind the windows. Every registered app is a live
 *  tile in its Space district. Semantic zoom: overview (districts) · tiles (default) · detail (mini-view per tile).
 *  Camera = one CSS transform on one layer, written from a ref (no React render per wheel/drag frame); React renders
 *  only when the zoom crosses a level. Hovering a tile draws its designed relationships (registry produces/accepts);
 *  live hand-offs from the Evidence Bus pulse along a canvas overlay (one rAF loop, only while pulses fly). */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePoll, WindowCtx } from "../kernel/query";
import { floorLayout, relations, type District } from "../kernel/floor";
import { useActivity, materialFor } from "../kernel/activity";
import { useLive } from "../kernel/sse";
import { useWM } from "../kernel/windows";
import type { AppEntry } from "../kernel/registry";
import { ALLOY, AppBadge, MaterialBadge, type Alloy } from "../design/foundry";
import { ecoOn, motionOK } from "../kernel/prefs";

/* Tile admission: opening the OS used to fire ~55 tile requests at once, and the Python backend computed them all in
   parallel (100 %+ CPU, the laptop stalled). Tiles now join a queue and are let in one at a time, only once they are on
   screen; hovering a tile lets it in at once. */
const admitQueue: (() => void)[] = []; let admitTimer: ReturnType<typeof setTimeout> | null = null; let bootAt = 0;
function pump() {
  admitTimer = null; const next = admitQueue.shift(); if (next) next();
  if (admitQueue.length) admitTimer = setTimeout(pump, ecoOn() ? 350 : 120);
}
function requestAdmit(cb: () => void): () => void {
  if (!bootAt) bootAt = performance.now();
  admitQueue.push(cb);
  if (!admitTimer) admitTimer = setTimeout(pump, Math.max(0, 1500 - (performance.now() - bootAt)));
  return () => { const i = admitQueue.indexOf(cb); if (i >= 0) admitQueue.splice(i, 1); };
}

type Level = "overview" | "tiles" | "detail";
const levelOf = (s: number): Level => (s < 0.62 ? "overview" : s > 1.45 ? "detail" : "tiles");
const HEAVY = new Set(["galaxy", "tectonics", "docrings"]);   // slow endpoints: load after the Floor has settled
const ago = (at?: number) => { if (!at) return ""; const s = Date.now() / 1000 - at; return s < 60 ? "just now" : s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : `${Math.round(s / 86400)}d ago`; };

function TileMetric({ app, onState, wake }: { app: AppEntry; onState: (s: { ok: boolean; err: boolean; data: any }) => void; wake: boolean }) {
  // slow endpoints (embeddings, git history, doc scan) load only when the tile is hovered/focused or zoomed into,
  // so opening the Floor never ties up the backend
  const m = app.liveMetric; const [ready, setReady] = useState(false); const span = useRef<HTMLSpanElement>(null);
  const ep = "endpoint" in m ? m.endpoint.replace(/^\/api/, "") : null;
  useEffect(() => { if (!ready && wake) setReady(true); }, [ready, wake]);
  useEffect(() => {   // queue for a slot once the tile is on screen (heavy endpoints wait for hover/zoom instead)
    if (ready || !ep || HEAVY.has(app.id)) return;
    const node = span.current; let cancel = () => {};
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); cancel = requestAdmit(() => setReady(true)); } });
    if (node) io.observe(node);
    return () => { io.disconnect(); cancel(); };
  }, [ready, ep, app.id]);
  // Floor tiles are glanceable: refresh at most once a minute (every 3 min in Eco); apps poll faster only while open
  const q = usePoll<any>(ep, "endpoint" in m && m.every > 0 ? Math.max(m.every, ecoOn() ? 180_000 : 60_000) : 0, { enabled: !!ep && ready });
  const sse = useLive((l) => ("sse" in m ? (l as any)[m.sse] : undefined));
  let text = "…", err = false;
  try {
    if ("sse" in m) text = sse == null || (Array.isArray(sse) && !sse.length) ? "waiting…" : String(m.pick(sse));
    else if (!ready) text = HEAVY.has(app.id) ? "hover to load" : "…";
    else if (q.error) { text = "unavailable"; err = true; } else if (q.data !== undefined) text = String(m.pick(q.data));
  } catch { text = "unavailable"; err = true; }
  useEffect(() => { onState({ ok: q.data !== undefined || sse != null, err, data: q.data }); }, [q.data, sse, err]);
  return <span ref={span} className="tile-metric" title={`${m.label} — ${"endpoint" in m ? m.endpoint : `stream: ${m.sse}`}`}><span className="f-mono tile-val">{text}</span> <span className="f-label">{m.label}</span></span>;
}

const Tile = memo(function Tile({ app, level, alloy, hot, onHover }: { app: AppEntry; level: Level; alloy: Alloy; hot: boolean; onHover: (id: string | null) => void }) {
  const last = useActivity((s) => s.last[app.id]);
  const pending = useLive((l) => (app.id === "jarvis" || app.id === "command" ? l.pending : 0));
  const [ms, setMs] = useState({ ok: false, err: false, data: undefined as any });
  const material = materialFor(app.id, { pending, metricError: ms.err, t1ok: app.id === "harbor" && !!ms.data?.tasks?.length });
  const open = useWM((s) => s.open); const isOpen = useWM((s) => s.wins.some((w) => w.id === app.id && !w.min));
  const el = useRef<HTMLButtonElement>(null); const [hovered, setHovered] = useState(false);
  const go = () => { const r = el.current?.getBoundingClientRect(); open(app.id, r ? { x: r.left, y: r.top, w: r.width, h: r.height } : undefined); };
  return (
    <button ref={el} className={`tile ${hot ? "hot" : ""} ${isOpen ? "is-open" : ""}`} data-tile={app.id} data-material={material} data-story={`tile-${app.id}`}
      style={{ ["--alloy" as any]: `var(--f-alloy-${alloy})` }} onClick={go} onMouseEnter={() => { setHovered(true); onHover(app.id); }} onMouseLeave={() => onHover(null)} onFocus={() => { setHovered(true); onHover(app.id); }} onBlur={() => onHover(null)}
      aria-label={`${app.title}: ${app.purpose}. Open.`}>
      <span className="tile-head"><AppBadge glyph={app.badgeGlyph} alloy={alloy} size={30} /><span className="tile-title">{app.title}</span>{isOpen && <span className="tile-open" aria-label="open">●</span>}</span>
      <span className="tile-purpose">{app.purpose}</span>
      {level !== "overview" && <TileMetric app={app} onState={setMs} wake={hot || hovered || level === "detail"} />}
      <span className="tile-foot"><MaterialBadge material={material} label={material === "raw" ? "idle" : undefined} /><span className="f-dim tile-ago">{last ? ago(last.at) : ""}</span></span>
      {level === "detail" && (
        <span className="tile-detail">
          {last ? <span className="tile-ev"><span className="f-label">last</span> {last.title}</span> : <span className="f-dim">No events from this app yet.</span>}
          <span className="tile-cameo">▸ {app.storyCameo.action}</span>
        </span>)}
    </button>
  );
});

function DistrictBlock({ d, n, total, level, hover, setHover, dimmed }: { d: District; n: number; total: number; level: Level; hover: string | null; setHover: (id: string | null) => void; dimmed: boolean }) {
  const alloy = ALLOY[d.id];
  const rel = useMemo(() => (hover ? relations(hover) : null), [hover]);
  const hot = (id: string) => !!rel && (rel.feeds.some((e) => e.to === id) || rel.fedBy.some((e) => e.from === id));
  const openHere = useWM((s) => s.wins.filter((w) => d.apps.some((a) => a.id === w.id)).length);
  const shown = d.apps.slice(0, 6), more = d.apps.length - shown.length;
  return (
    <section className={`district ${dimmed ? "dimmed" : ""}`} data-district={d.id} style={{ ["--alloy" as any]: `var(--f-alloy-${alloy})` }} aria-label={`${d.title}: ${d.purpose}`}>
      <header className="district-head"><span className="district-title">{d.title}</span><span className="f-label">{d.alloy} · {d.apps.length}</span></header>
      <div className="district-purpose">{d.purpose}</div>
      <div className="district-tiles" style={{ gridTemplateColumns: `repeat(${d.cols}, var(--tile-w))` }}>
        {d.apps.map((a) => <Tile key={a.id} app={a} level={level} alloy={alloy} hot={hot(a.id)} onHover={setHover} />)}
      </div>
      {level === "overview" && (
        /* Overview module. The layer is scaled down here, so everything inside is laid out at 1/zoom and scaled back by --s, so it
           reads at true screen size whatever the zoom. */
        <div className="district-overview" aria-hidden>
          <i className="dov-crop tl" /><i className="dov-crop tr" /><i className="dov-crop bl" /><i className="dov-crop br" />
          <div className="dov-in">
            <div className="dov-meta"><span>{String(n + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}</span><span>{d.alloy}</span>
              <span className={`dov-live ${openHere ? "on" : ""}`}>{openHere ? `${openHere} open` : `${d.apps.length} apps`}</span></div>
            <div className="dov-title">{d.title}</div>
            <div className="dov-purpose">{d.purpose}</div>
            <div className="dov-apps">{shown.map((a) => <span key={a.id} className="dov-app"><AppBadge glyph={a.badgeGlyph} alloy={alloy} size={16} />{a.title}</span>)}
              {more > 0 && <span className="dov-app dov-more">+{more}</span>}</div>
            <div className="dov-go">Zoom in <span aria-hidden>→</span></div>
          </div>
        </div>)}
    </section>
  );
}

export default function Floor() {
  const viewport = useRef<HTMLDivElement>(null); const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null); const svg = useRef<SVGSVGElement>(null);
  const cam = useRef({ x: 0, y: 0, s: 1 }); const fitted = useRef(true);
  const [level, setLevel] = useState<Level>("tiles"); const [hover, setHover] = useState<string | null>(null);
  const districts = useMemo(floorLayout, []);
  const order = useMemo(() => districts.flat().map((d) => d.id), [districts]);
  const anyWin = useWM((s) => s.wins.some((w) => !w.min)); const anyMax = useWM((s) => s.wins.some((w) => w.max && !w.min));
  const space = useWM((s) => s.space);

  const apply = useCallback(() => {
    const L = layer.current; if (!L) return; const c = cam.current;
    L.style.transform = `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px) scale(${c.s.toFixed(4)})`;
    L.style.setProperty("--s", Math.max(c.s, 0.05).toFixed(4));   // overview modules lay out in screen pixels (see .dov-in)
    const lv = levelOf(c.s); setLevel((p) => (p === lv ? p : lv));
  }, []);
  const fit = useCallback(() => {
    const V = viewport.current, L = layer.current; if (!V || !L) return;
    const vw = V.clientWidth, vh = V.clientHeight, lw = L.offsetWidth, lh = L.offsetHeight;
    const s = Math.min((vw - 32) / lw, (vh - 24) / lh, 1.2);
    cam.current = { s, x: (vw - lw * s) / 2, y: Math.max(12, (vh - lh * s) / 2) }; fitted.current = true; apply();
  }, [apply]);
  const animateTo = useCallback((to: { x: number; y: number; s: number }, ms = 480) => {
    if (!motionOK()) { cam.current = to; apply(); return; }
    const from = { ...cam.current }, t0 = performance.now();
    const step = (t: number) => { const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      cam.current = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, s: from.s + (to.s - from.s) * e }; apply(); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }, [apply]);
  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    const c = cam.current; const s = Math.max(0.35, Math.min(2.4, c.s * factor)); const k = s / c.s;
    cam.current = { s, x: px - (px - c.x) * k, y: py - (py - c.y) * k }; fitted.current = false; apply();
  }, [apply]);
  const flyToDistrict = useCallback((id: string) => {
    const V = viewport.current, L = layer.current; const el = L?.querySelector<HTMLElement>(`[data-district="${id}"]`); if (!V || !el) return;
    const s = Math.min(1.4, (V.clientWidth - 80) / el.offsetWidth, (V.clientHeight - 60) / el.offsetHeight);
    fitted.current = false; animateTo({ s, x: V.clientWidth / 2 - (el.offsetLeft + el.offsetWidth / 2) * s, y: V.clientHeight / 2 - (el.offsetTop + el.offsetHeight / 2) * s });
  }, [animateTo]);

  useLayoutEffect(() => { fit(); }, [fit]);
  useEffect(() => {
    const V = viewport.current!; const ro = new ResizeObserver(() => { if (fitted.current) fit(); }); ro.observe(V);
    const wheel = (e: WheelEvent) => {
      e.preventDefault(); const r = V.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.0022), e.clientX - r.left, e.clientY - r.top);
      else { cam.current.x -= e.deltaX; cam.current.y -= e.deltaY; fitted.current = false; apply(); }
    };
    V.addEventListener("wheel", wheel, { passive: false });
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (t && (t.closest(".win") || /INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const cx = V.clientWidth / 2, cy = V.clientHeight / 2;
      if (e.key === "+" || e.key === "=") zoomAt(1.25, cx, cy); else if (e.key === "-" || e.key === "_") zoomAt(0.8, cx, cy); else if (e.key === "0") fit();
    };
    addEventListener("keydown", key);
    const fly = (e: Event) => { const id = (e as CustomEvent).detail; if (id) flyToDistrict(id); else fit(); };
    addEventListener("tf-floor-fly", fly);
    return () => { ro.disconnect(); V.removeEventListener("wheel", wheel); removeEventListener("keydown", key); removeEventListener("tf-floor-fly", fly); };
  }, [apply, fit, zoomAt, flyToDistrict]);
  useEffect(() => { if (space) flyToDistrict(space); }, [space, flyToDistrict]);

  // drag the background to pan (tiles and controls keep their clicks)
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const onDown = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest(".tile, button, a")) return; drag.current = { x: e.clientX, y: e.clientY, cx: cam.current.x, cy: cam.current.y }; (e.target as HTMLElement).setPointerCapture(e.pointerId); };
  const onMove = (e: React.PointerEvent) => { const d = drag.current; if (!d) return; cam.current.x = d.cx + e.clientX - d.x; cam.current.y = d.cy + e.clientY - d.y; fitted.current = false; apply(); };
  const onUp = () => { drag.current = null; };
  const onDistrictClick = (e: React.MouseEvent) => { if (level !== "overview") return; const d = (e.target as HTMLElement).closest<HTMLElement>("[data-district]"); if (d) flyToDistrict(d.dataset.district!); };

  // tile centre in layer coordinates
  const centre = useCallback((id: string) => {
    const L = layer.current, t = L?.querySelector<HTMLElement>(`[data-tile="${id}"]`); if (!L || !t) return null;
    const lr = L.getBoundingClientRect(), r = t.getBoundingClientRect(), s = cam.current.s;
    return { x: (r.left + r.width / 2 - lr.left) / s, y: (r.top + r.height / 2 - lr.top) / s };
  }, []);

  // hover: designed relationships as faint curves
  // drawn as node-editor wires: horizontal tangents at both ends, a flowing dash that shows direction, a socket at each end
  type Wire = { d: string; dir: "in" | "out"; a: { x: number; y: number }; b: { x: number; y: number } };
  const [lines, setLines] = useState<Wire[]>([]);
  useEffect(() => {
    if (!hover || level === "overview") { setLines([]); return; }
    const r = relations(hover); const c = centre(hover); if (!c) return;
    const wire = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const k = Math.max(Math.abs(b.x - a.x) * 0.5, 90), sx = b.x >= a.x ? 1 : -1;
      return `M${a.x},${a.y} C${a.x + k * sx},${a.y} ${b.x - k * sx},${b.y} ${b.x},${b.y}`;
    };
    setLines([...r.feeds.map((e) => ({ to: centre(e.to), dir: "out" as const })), ...r.fedBy.map((e) => ({ to: centre(e.from), dir: "in" as const }))]
      .filter((x) => x.to).map((x) => { const a = x.dir === "out" ? c : x.to!, b = x.dir === "out" ? x.to! : c; return { d: wire(a, b), dir: x.dir, a, b }; }));
  }, [hover, level, centre]);

  // live hand-offs: ember pulses on a canvas, rAF only while any pulse is alive
  const handoffs = useActivity((s) => s.handoffs);
  const pulses = useRef<{ a: { x: number; y: number }; b: { x: number; y: number }; t0: number }[]>([]); const raf = useRef(0);
  useEffect(() => {
    const L = layer.current, C = canvas.current; if (!L || !C || !handoffs.length) return;
    const fresh = handoffs.filter((h) => Date.now() - h.at < 2500);
    for (const h of fresh) { const a = centre(h.from), b = centre(h.to); if (a && b) pulses.current.push({ a, b, t0: performance.now() }); }
    if (!motionOK() || raf.current || !pulses.current.length) return;
    const dpr = Math.min(devicePixelRatio, 1.5); C.width = L.offsetWidth * dpr; C.height = L.offsetHeight * dpr;
    const g = C.getContext("2d")!;
    const draw = (t: number) => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, C.width, C.height);
      pulses.current = pulses.current.filter((p) => t - p.t0 < 1800);
      for (const p of pulses.current) {
        const k = (t - p.t0) / 1800, cx = (p.a.x + p.b.x) / 2, cy = Math.min(p.a.y, p.b.y) - 70;
        g.strokeStyle = `rgba(255,122,26,${0.35 * (1 - k)})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.a.x, p.a.y); g.quadraticCurveTo(cx, cy, p.b.x, p.b.y); g.stroke();
        for (let i = 0; i < 6; i++) { const u = Math.max(0, k - i * 0.025), x = (1 - u) ** 2 * p.a.x + 2 * (1 - u) * u * cx + u * u * p.b.x, y = (1 - u) ** 2 * p.a.y + 2 * (1 - u) * u * cy + u * u * p.b.y;
          g.fillStyle = `rgba(255,${150 + i * 15},${60 + i * 20},${(1 - i / 6) * (1 - k * 0.6)})`; g.beginPath(); g.arc(x, y, 4 - i * 0.5, 0, Math.PI * 2); g.fill(); }
      }
      raf.current = pulses.current.length ? requestAnimationFrame(draw) : 0;
      if (!raf.current) g.clearRect(0, 0, C.width, C.height);
    };
    raf.current = requestAnimationFrame(draw);
  }, [handoffs, centre]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const vis = useMemo(() => ({ visible: !anyMax, focused: !anyWin, minimized: false }), [anyMax, anyWin]);
  return (
    <WindowCtx.Provider value={vis}>
      <div ref={viewport} className={`floor level-${level} ${anyWin ? "dim" : ""}`} data-testid="floor" data-level={level}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onClick={onDistrictClick}>
        <div ref={layer} className="floor-layer">
          {districts.map((band, i) => <div key={i} className="floor-band">{band.map((d) => <DistrictBlock key={d.id} d={d} n={order.indexOf(d.id)} total={order.length} level={level} hover={hover} setHover={setHover} dimmed={!!space && space !== d.id} />)}</div>)}
          <svg ref={svg} className="floor-lines" aria-hidden>{lines.map((l, i) => (
            <g key={i} className={`rel ${l.dir}`} style={{ ["--n" as any]: i }}>
              <path d={l.d} className="rel-glow" /><path d={l.d} className="rel-core" /><path d={l.d} className="rel-flow" />
              <circle cx={l.a.x} cy={l.a.y} r="4" className="rel-sock" /><circle cx={l.b.x} cy={l.b.y} r="5.5" className="rel-sock end" />
            </g>))}</svg>
          <canvas ref={canvas} className="floor-flow" aria-hidden />
        </div>
        <div className="floor-hint f-dim" aria-hidden>{level === "overview" ? "Overview — click a district" : level === "detail" ? "Detail" : "Every app, live"} · ⌘/Ctrl + scroll or +/− to zoom · 0 to fit · drag to pan</div>
      </div>
    </WindowCtx.Provider>
  );
}
