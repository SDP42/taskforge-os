import { ReactNode } from "react";

export function Spark({ values, color = "#22d3ee", w = 120, h = 32 }: { values: number[]; color?: string; w?: number; h?: number }) {
  if (!values?.length) return null;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / span) * (h - 4) - 2}`).join(" ");
  return (
    <svg width={w} height={h} className="spark">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" />
      <polyline points={`0,${h} ${pts} ${w},${h}`} fill={color} opacity="0.12" stroke="none" />
    </svg>
  );
}

export function Bars({ data, color = "#a78bfa" }: { data: Record<string, number>; color?: string | ((k: string) => string) }) {
  const max = Math.max(1, ...Object.values(data));
  return (
    <div className="bars">
      {Object.entries(data).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
        <div className="bar-row" key={k}>
          <span className="bar-k mono">{k}</span>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${(v / max) * 100}%`, background: typeof color === "function" ? color(k) : color }} /></div>
          <span className="bar-v mono">{v}</span>
        </div>
      ))}
    </div>
  );
}

export function Panel({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="panel-box">
      <div className="panel-head"><span>{title}</span>{right}</div>
      {children}
    </div>
  );
}

/** Tiny markdown renderer: headings-ish bold, `code`, ```blocks```, lists, checkboxes, quotes. */
export function Md({ text }: { text: string }) {
  const blocks = text.split(/```/);
  return (
    <div className="md">
      {blocks.map((b, i) => i % 2 ? <pre key={i} className="mono code">{b.replace(/^python\n/, "")}</pre> : (
        <div key={i}>{b.split("\n").map((line, j) => {
          const html = line.replace(/&/g, "&amp;").replace(/</g, "&lt;")
            .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>");
          if (/^- \[ \]/.test(line)) return <div key={j} className="li check" dangerouslySetInnerHTML={{ __html: "☐ " + html.slice(6) }} />;
          if (/^- /.test(line)) return <div key={j} className="li" dangerouslySetInnerHTML={{ __html: "• " + html.slice(2) }} />;
          if (/^> /.test(line)) return <blockquote key={j} dangerouslySetInnerHTML={{ __html: html.slice(5) }} />;
          return line.trim() ? <p key={j} dangerouslySetInnerHTML={{ __html: html }} /> : <div key={j} className="gap" />;
        })}</div>
      ))}
    </div>
  );
}

export function Diff({ patch }: { patch: string }) {
  return (
    <pre className="diffview mono">
      {patch.split("\n").map((l, i) => (
        <div key={i} className={l.startsWith("+") && !l.startsWith("+++") ? "add" : l.startsWith("-") && !l.startsWith("---") ? "del" : l.startsWith("@@") ? "hunk" : ""}>{l || " "}</div>
      ))}
    </pre>
  );
}
