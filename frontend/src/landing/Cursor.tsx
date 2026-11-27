import { useEffect, useRef } from "react";

/** Blend-mode cursor with a lagging ring and magnetic buttons. */
export default function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, raf = 0;
    const move = (e: PointerEvent) => { x = e.clientX; y = e.clientY; };
    const loop = () => {
      rx += (x - rx) * 0.16; ry += (y - ry) * 0.16;
      dot.current!.style.transform = `translate(${x}px, ${y}px)`;
      ring.current!.style.transform = `translate(${rx}px, ${ry}px)`;
      raf = requestAnimationFrame(loop);
    };
    const mags = Array.from(document.querySelectorAll<HTMLElement>(".magnetic"));
    const magMove = (e: PointerEvent) => {
      const el = e.currentTarget as HTMLElement; const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.3}px, ${(e.clientY - r.top - r.height / 2) * 0.4}px)`;
      ring.current!.classList.add("hover");
    };
    const magLeave = (e: PointerEvent) => { (e.currentTarget as HTMLElement).style.transform = ""; ring.current!.classList.remove("hover"); };
    mags.forEach((m) => { m.addEventListener("pointermove", magMove); m.addEventListener("pointerleave", magLeave); });
    addEventListener("pointermove", move);
    raf = requestAnimationFrame(loop);
    return () => {
      removeEventListener("pointermove", move); cancelAnimationFrame(raf);
      mags.forEach((m) => { m.removeEventListener("pointermove", magMove); m.removeEventListener("pointerleave", magLeave); });
    };
  }, []);
  return (<><div ref={dot} className="cursor-dot" /><div ref={ring} className="cursor-ring" /></>);
}
