import { ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { WindowCtx } from "../kernel/query";
import { useWM, RAIL_H, deepLink, type Snap, type Win } from "../kernel/windows";
import { SPACES, appById, type AppEntry } from "../kernel/registry";
import { useActivity, materialFor } from "../kernel/activity";
import { motionOK, usePrefs } from "../kernel/prefs";
import { ALLOY, AppBadge, MaterialBadge } from "../design/foundry";

export type WinState = Win;

/** The forged-plate window (docs/16 §4.4, §4.5, §5.4).
 *  Pour: opens from the tile it was launched from (FLIP from the tile rect, 300 ms) with a molten outline that cools.
 *  Close/minimise fly back to the tile / the Anvil chip. Quench when its app turns verified, crack when it fails.
 *  Perf (Phase 0 rules kept): drag moves the CSS `translate` property and commits once on pointer-up; minimised windows
 *  stay mounted (hidden, WindowCtx.visible=false) and are evicted after 10 min; will-change only while dragging. */
export default function Window({ st, app, focused, overview, hidden, stageRole, children }: {
  st: Win; app: AppEntry; focused: boolean; overview?: { x: number; y: number; scale: number } | null; hidden?: boolean; stageRole?: "main" | "thumb"; children: ReactNode;
}) {
  const el = useRef<HTMLDivElement>(null); const body = useRef<HTMLDivElement>(null);
  const drag = useRef<{ sx: number; sy: number; x: number; y: number } | null>(null);
  const wm = useWM.getState(); const [menu, setMenu] = useState(false); const [picker, setPicker] = useState(false);
  const alloy = ALLOY[app.space]; const space = SPACES.find((s) => s.id === app.space)!;
  const last = useActivity((s) => s.last[app.id]); const material = materialFor(app.id);
  const prevMat = useRef(material); const [fx, setFx] = useState<"" | "quench" | "crack">("");
  const pinned = usePrefs((p) => p.pinned.includes(app.id));
  // tabs: the ids in this window's group (a string, so the selector is stable) and the other windows it could join
  const tabIds = useWM((s) => (st.group ? s.wins.filter((w) => w.group === st.group).map((w) => w.id).join(",") : "")).split(",").filter(Boolean);
  const others = useWM((s) => s.wins.filter((w) => w.id !== st.id && (!st.group || w.group !== st.group)).map((w) => w.id).join(",")).split(",").filter(Boolean);
  const [tabMenu, setTabMenu] = useState(false);
  useEffect(() => { if (prevMat.current !== material) { if (material === "steel") setFx("quench"); else if (material === "cracked") setFx("crack"); prevMat.current = material; } }, [material, last]);
  useEffect(() => { if (fx !== "quench") return; const t = setTimeout(() => setFx(""), 450); return () => clearTimeout(t); }, [fx]);

  const vis = useMemo(() => ({ visible: !st.min && !hidden, focused: focused && !st.min, minimized: !!st.min }), [st.min, focused, hidden]);
  const rect = st.max ? { left: 8, top: RAIL_H + 8, width: "calc(100vw - 16px)", height: `calc(100vh - ${RAIL_H + 52 + 16}px)` } : { left: st.x, top: st.y, width: st.w, height: st.h };
  const transform = overview ? `translate(${overview.x - (st.max ? 8 : st.x)}px, ${overview.y - (st.max ? RAIL_H + 8 : st.y)}px) scale(${overview.scale})` : "";
  const style: React.CSSProperties = st.min || hidden ? { ...rect, zIndex: st.z, visibility: "hidden", contentVisibility: "hidden", pointerEvents: "none" } as any
    : { ...rect, zIndex: st.z, transform, ["--alloy" as any]: `var(--f-alloy-${alloy})` };

  // Pour (FLIP from the origin tile) — once, on mount
  useLayoutEffect(() => {
    const node = el.current; const o = st.origin; if (!node || !o || !motionOK()) return;
    const r = node.getBoundingClientRect(); if (!r.width) return;
    const dx = o.x - r.left, dy = o.y - r.top, sx = o.w / r.width, sy = o.h / r.height;
    node.classList.add("pouring");
    node.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.4 }, { transform: "none", opacity: 1 }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
    body.current?.animate([{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }], { duration: 420, easing: "linear" });
    const t = setTimeout(() => node.classList.remove("pouring"), 460); return () => clearTimeout(t);
  }, []);
  const flyTo = (target: Element | null, then: () => void) => {
    const node = el.current; if (!node || !target || !motionOK()) { then(); return; }
    const r = node.getBoundingClientRect(), o = target.getBoundingClientRect();
    const a = node.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${o.left - r.left}px, ${o.top - r.top}px) scale(${o.width / r.width}, ${o.height / r.height})`, opacity: 0.2 }], { duration: 200, easing: "cubic-bezier(.4,0,1,1)" });
    a.onfinish = then;
  };
  const close = () => flyTo(document.querySelector(`[data-tile="${app.id}"]`), () => wm.close(app.id));
  const minimise = () => flyTo(document.querySelector(`[data-anvil="${app.id}"]`) ?? document.querySelector(".anvil"), () => wm.toggleMin(app.id));
  const snap = (s: Snap) => { setPicker(false); setMenu(false); wm.snap(app.id, s); };

  const end = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return; drag.current = null;
    const node = el.current; if (node) { node.style.translate = ""; node.classList.remove("dragging"); }
    delete document.documentElement.dataset.dragging;
    const W = innerWidth, H = innerHeight, cx = e.clientX, cy = e.clientY, edge = 14;
    const bar = document.elementsFromPoint(cx, cy).map((n) => (n as HTMLElement).closest?.(".win-bar")).find((b) => b && b.closest("[data-app]")?.getAttribute("data-app") !== st.id);
    const host = bar?.closest("[data-app]")?.getAttribute("data-app");
    if (host) { wm.tabInto(st.id, host); return; }                       // dropped on another title bar: join it as a tab
    if (cy < RAIL_H + 6) return snap("max");
    if (cx < edge && cy < H / 3) return snap("tl"); if (cx < edge && cy > (H * 2) / 3) return snap("bl"); if (cx < edge) return snap("left");
    if (cx > W - edge && cy < H / 3) return snap("tr"); if (cx > W - edge && cy > (H * 2) / 3) return snap("br"); if (cx > W - edge) return snap("right");
    const nx = Math.max(0, d.x + cx - d.sx), ny = Math.max(RAIL_H, d.y + cy - d.sy);
    if (nx !== d.x || ny !== d.y) wm.move(app.id, nx, ny);
  };
  const copyLink = () => { navigator.clipboard?.writeText(deepLink({ open: app.id })).catch(() => {}); setMenu(false); };

  return (
    <div ref={el} data-app={st.id} data-testid={`win-${st.id}`} data-material={material} aria-hidden={st.min || hidden || undefined} role="dialog" aria-label={app.title}
      className={`win fwin ${focused ? "focused" : "unfocused"} ${overview ? "overview" : ""} ${st.min ? "is-min" : ""} ${stageRole ? `stage-${stageRole}` : ""} ${tabIds.length > 1 ? "has-tabs" : ""}`} style={style}
      onPointerDown={overview ? (e) => { e.stopPropagation(); wm.focus(app.id); } : () => !focused && wm.focus(app.id)}>
      <div className={`win-bar ${fx === "quench" ? "f-quench" : ""}`} data-testid={`win-bar-${st.id}`}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest(".lights, .win-tools, .win-menu, .snap-picker") || st.max) return;
          drag.current = { sx: e.clientX, sy: e.clientY, x: st.x, y: st.y };
          el.current?.classList.add("dragging"); document.documentElement.dataset.dragging = "1"; (e.target as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => { const d = drag.current, node = el.current; if (!d || !node) return;
          node.style.translate = `${Math.max(0, d.x + e.clientX - d.sx) - d.x}px ${Math.max(RAIL_H, d.y + e.clientY - d.sy) - d.y}px`; }}
        onPointerUp={end} onPointerCancel={end} onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest("button")) wm.toggleMax(app.id); }}>
        <div className="lights">
          <button className="l r" aria-label={`Close ${app.title}`} data-testid={`win-close-${st.id}`} onClick={close} />
          <button className="l y" aria-label={`Minimise ${app.title}`} data-testid={`win-min-${st.id}`} onClick={minimise} />
          <span className="snap-wrap" onMouseEnter={() => setPicker(true)} onMouseLeave={() => setPicker(false)}>
            <button className="l g" aria-label={`Maximise ${app.title} (hover for layouts)`} data-testid={`win-max-${st.id}`} aria-haspopup="menu" onClick={() => wm.toggleMax(app.id)} onFocus={() => setPicker(true)} />
            {picker && (
              <div className="snap-picker" role="menu" aria-label="Snap layouts">
                {([["left", "right"], ["third-l", "third-c", "third-r"], ["two-l", "third-r"], ["tl", "tr", "bl", "br"]] as Snap[][]).map((row, i) => (
                  <div key={i} className={`sp-row sp-${i}`}>{row.map((s) => <button key={s} role="menuitem" className={`sp sp-${s}`} aria-label={`Snap ${s}`} onClick={() => snap(s)} />)}</div>))}
              </div>)}
          </span>
        </div>
        <AppBadge glyph={app.badgeGlyph} alloy={alloy} size={18} />
        <div className="win-title"><span className="crumb">{space.title}</span><span className="crumb-sep">›</span><b>{app.title}</b></div>
        {fx === "crack" && <svg className="win-crack" width="70" height="14" aria-hidden><path className="f-crackline" d="M2 7 L14 3 L22 11 L34 2 L44 9 L58 4 L68 8" /></svg>}
        <span className="win-tools">
          {material !== "raw" && <MaterialBadge material={material} />}
          <button className="win-tool" aria-label={`About ${app.title} (Inspector)`} title="Inspector (⌘I)" onClick={() => wm.select({ kind: "app", id: app.id })}>ⓘ</button>
          <span style={{ position: "relative" }}>
            <button className="win-tool" aria-label="Window menu" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>⋯</button>
            {menu && (
              <div className="win-menu" role="menu" onMouseLeave={() => setMenu(false)}>
                <button role="menuitem" onClick={copyLink}>Copy link to this window</button>
                <button role="menuitem" onClick={() => { wm.toggleMax(app.id); setMenu(false); }}>{st.max ? "Restore size" : "Maximise"}</button>
                <button role="menuitem" onClick={() => snap("left")}>Snap left</button><button role="menuitem" onClick={() => snap("right")}>Snap right</button>
                <button role="menuitem" onClick={() => { usePrefs.getState().togglePin(app.id); setMenu(false); }}>{pinned ? "Unpin from the Anvil bar" : "Pin to the Anvil bar"}</button>
                {tabIds.length > 1 && <button role="menuitem" onClick={() => { wm.untab(app.id); setMenu(false); }}>Move this tab to its own window</button>}
                {others.length > 0 && <button role="menuitem" aria-expanded={tabMenu} onClick={() => setTabMenu((v) => !v)}>Add as a tab to… {tabMenu ? "▾" : "▸"}</button>}
                {tabMenu && others.map((id) => <button key={id} role="menuitem" className="win-menu-sub" onClick={() => { wm.tabInto(app.id, id); setMenu(false); setTabMenu(false); }}>{appById(id)?.title ?? id}</button>)}
                <button role="menuitem" onClick={close}>Close</button>
              </div>)}
          </span>
        </span>
      </div>
      {tabIds.length > 1 && (
        <div className="win-tabs" role="tablist" aria-label="Tabs in this window">
          {tabIds.map((id) => { const a = appById(id); if (!a) return null; const on = id === st.id; return (
            <span key={id} className={`win-tab ${on ? "on" : ""}`}>
              <button role="tab" aria-selected={on} data-testid={`win-tab-${id}`} onClick={() => wm.open(id)}><AppBadge glyph={a.badgeGlyph} alloy={ALLOY[a.space]} size={14} /> {a.title}</button>
              <button className="win-tab-x" aria-label={`Move ${a.title} to its own window`} title="Move to its own window" onClick={() => wm.untab(id)}>⇱</button>
            </span>); })}
        </div>)}
      <WindowCtx.Provider value={vis}>
        <div className="win-body" ref={body}>{st.evicted ? null : children}</div>
      </WindowCtx.Provider>
    </div>
  );
}
