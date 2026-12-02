import { useEffect, useRef, useState } from "react";
import ForceGraph3D from "react-force-graph-3d";
import { get } from "../../lib/api";
import { useWindowVis } from "../../kernel/query";

const SIZE: Record<string, number> = { kernel: 26, department: 10, module: 4, function: 2, task: 1.4 };

export default function Twin() {
  const [data, setData] = useState<any>(null);
  const [hover, setHover] = useState<any>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 600, h: 400 });
  // P5: the force graph has its own render loop — pause it when the window is not focused, unmount it when minimised
  const { visible, focused } = useWindowVis(); const fg = useRef<any>(null);
  useEffect(() => { const g = fg.current; if (!g) return; if (focused) g.resumeAnimation?.(); else g.pauseAnimation?.(); }, [focused, data]);
  useEffect(() => { get("/graph").then(setData); }, []);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setDims({ w: e.contentRect.width, h: e.contentRect.height }));
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={wrap} style={{ position: "relative", height: "100%", margin: -14 }}>
      {data && visible && <ForceGraph3D ref={fg} graphData={data} width={dims.w} height={dims.h} backgroundColor={document.documentElement.dataset.theme === "holo" ? "#050a14" : "#f4f6fb"}
        nodeVal={(n: any) => SIZE[n.type]} nodeColor={(n: any) => n.type === "kernel" ? "#a78bfa" : n.color}
        nodeOpacity={0.95} linkOpacity={0.25} linkColor={() => "#94a3b8"} linkDirectionalParticles={(l: any) => (l.target?.type === "task" ? 2 : 0)}
        linkDirectionalParticleSpeed={0.006} linkDirectionalParticleWidth={1.4} onNodeHover={setHover} nodeLabel={(n: any) => `${n.type}: ${n.label}`} />}
      <div className="mono small" style={{ position: "absolute", left: 12, top: 10, pointerEvents: "none" }}>
        <div style={{ color: "#a78bfa" }}>DIGITAL TWIN · kernel → departments → modules → functions → tasks</div>
        <div className="dim">{data ? `${data.nodes.length} nodes · ${data.links.length} edges` : "loading graph…"}</div>
        {hover && <div style={{ color: hover.color ?? "#fff" }}>{hover.type}: {hover.label}{hover.difficulty ? ` · ${hover.difficulty}` : ""}</div>}
      </div>
    </div>
  );
}
