/** P3: the only component that re-renders for time is the clock itself, and only when what it shows changes:
 *  every clock in the OS shows hours:minutes, so the default resolution is one render per minute (aligned to :00). */
import { useEffect, useState } from "react";

export default function Clock({ format, className, resolution = "minute" }: { format: (d: Date) => string; className?: string; resolution?: "second" | "minute" }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const unit = resolution === "second" ? 1000 : 60_000;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => { setNow(new Date()); t = setTimeout(tick, unit - (Date.now() % unit) + 5); };
    t = setTimeout(tick, unit - (Date.now() % unit) + 5);
    return () => clearTimeout(t);
  }, [resolution]);
  return <span className={className}>{format(now)}</span>;
}
