export type Theme = "holo" | "aurora";
export const getTheme = (): Theme => { try { return (localStorage.getItem("tf-theme") as Theme) || "holo"; } catch { return "holo"; } };
export const applyTheme = (t: Theme) => { document.documentElement.dataset.theme = t; try { localStorage.setItem("tf-theme", t); } catch { /* ignore */ } window.dispatchEvent(new Event("tf-theme")); };
import { useEffect, useState } from "react";
export function useTheme(): [Theme, () => void] {
  const [t, setT] = useState<Theme>(getTheme());
  useEffect(() => { const h = () => setT(getTheme()); window.addEventListener("tf-theme", h); return () => window.removeEventListener("tf-theme", h); }, []);
  return [t, () => applyTheme(t === "holo" ? "aurora" : "holo")];
}
