/** Minimal line-icon set (lucide-style paths, drawn inline so there is no icon-font dependency). */
const P: Record<string, string> = {
  jarvis: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
  explorer: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z",
  factory: "M3 21V10l6 4V10l6 4V6l6 4v11H3Zm4-4h2m4 0h2",
  arena: "M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6m-3 3 4 4m-1-1 1 1M9.5 6.5 3 13v3h3l6.5-6.5",
  twin: "M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 5m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M19 5m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 19m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M19 19m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6.5 6.5l4 4m3 0 4-4m-11 11 4-4m3 0 4 4",
  monitor: "M3 3v18h18M7 15l4-4 3 3 5-6",
  signals: "M4.9 19.1a10 10 0 0 1 0-14.2m14.2 0a10 10 0 0 1 0 14.2M7.8 16.2a6 6 0 0 1 0-8.4m8.4 0a6 6 0 0 1 0 8.4M12 12m-1 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
  missions: "M4 4h16v4H4zM4 10h10v4H4zM4 16h13v4H4z",
  home: "M3 11 12 3l9 8v10h-6v-6H9v6H3V11Z",
  check: "M5 12l5 5L20 7", x: "M6 6l12 12M18 6 6 18", play: "M7 4v16l13-8L7 4Z",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4m8-4v4", bolt: "M13 2 4 14h7l-1 8 9-12h-7l1-8Z",
};

export default function Icon({ name, size = 20, stroke = 1.8, className = "" }: { name: string; size?: number; stroke?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <path d={P[name] ?? P.home} />
    </svg>
  );
}
