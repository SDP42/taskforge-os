import { useRef } from "react";
import "./grow.css";

/** Code editor: a textarea with a synced line gutter. */
export function Editor({ value, onChange, mark, label = "your code" }: { value: string; onChange: (s: string) => void; mark?: number; label?: string }) {
  const g = useRef<HTMLPreElement>(null);
  const n = value.split("\n").length;
  return (
    <div className="mn-ed">
      <pre ref={g} aria-hidden>{Array.from({ length: n }, (_, i) => <span key={i} className={mark === i + 1 ? "m" : ""}>{i + 1}</span>)}</pre>
      <textarea className="mn-ta" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} onScroll={(e) => { if (g.current) g.current.scrollTop = e.currentTarget.scrollTop; }} aria-label={label} />
    </div>
  );
}

