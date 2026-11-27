import { useEffect, useState } from "react";

const LINES = [
  "TASKFORGE BIOS v0.1 — (c) the factory floor",
  "CPU: kernel@scikit-learn ............ OK",
  "MEM: 14 department codebases ......... mounted",
  "AST scanner .......................... 84 functions indexed",
  "RAG index (tf-idf, bigram) ........... built",
  "Mutation operators ................... cmp_flip arith_swap const_shift bool_negate logic_swap return_none",
  "Validation gate ...................... FAIL_TO_PASS / PASS_TO_PASS armed",
  "External signals ..................... open-meteo · gdelt",
  "J.A.R.V.I.S. ......................... online",
  "starting desktop ▌",
];

export default function BootSequence({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= LINES.length) { const t = setTimeout(onDone, 650); return () => clearTimeout(t); }
    const t = setTimeout(() => setN(n + 1), n === 0 ? 300 : 140 + Math.random() * 160);
    return () => clearTimeout(t);
  }, [n, onDone]);
  return (
    <div className="boot mono">
      {LINES.slice(0, n).map((l, i) => <div key={i} className="boot-line">{l}</div>)}
      <div className="boot-bar"><div style={{ width: `${(n / LINES.length) * 100}%` }} /></div>
    </div>
  );
}
