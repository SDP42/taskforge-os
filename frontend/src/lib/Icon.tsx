/** Minimal line-icon set (lucide-style paths, drawn inline so there is no icon-font dependency). */
const P: Record<string, string> = {
  jarvis: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
  explorer: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z",
  factory: "M3 21V10l6 4V10l6 4V6l6 4v11H3Zm4-4h2m4 0h2",
  arena: "M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6m-3 3 4 4m-1-1 1 1M9.5 6.5 3 13v3h3l6.5-6.5",
  twin: "M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 5m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M19 5m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 19m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M19 19m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6.5 6.5l4 4m3 0 4-4m-11 11 4-4m3 0 4 4",
  monitor: "M3 3v18h18M7 15l4-4 3 3 5-6",
  signals: "M4.9 19.1a10 10 0 0 1 0-14.2m14.2 0a10 10 0 0 1 0 14.2M7.8 16.2a6 6 0 0 1 0-8.4m8.4 0a6 6 0 0 1 0 8.4M12 12m-1 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
  layers: "M12 3 2 8l10 5 10-5-10-5M2 13l10 5 10-5M2 17.5l10 5 10-5",
  badge: "M4 4h16v16H4zM8 9a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 16c1-2 5-2 6 0M14 9h4M14 12h4M14 15h3",
  swarm: "M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 6m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M19 6m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 20m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 7l3 3.5M17 7l-3 3.5M12 14v4",
  brain: "M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1m6 0a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1",
  web: "M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10",
  river: "M2 12h6c2 0 3-4 5-4h9M8 12c2 0 3 4 5 4h9M19 5l3 3-3 3M19 13l3 3-3 3",
  firewall: "M3 5h18v14H3zM3 9.5h18M3 14h18M8 5v4.5M14 5v4.5M11 9.5V14M17 9.5V14M8 14v5M14 14v5",
  ghost: "M6 20V10a6 6 0 0 1 12 0v10l-2-2-2 2-2-2-2 2-2-2zM9.5 10h.01M14.5 10h.01",
  route: "M4 6h5c4 0 4 12 8 12h3M4 18h5c4 0 4-12 8-12h3M4 12h16",
  siren: "M7 17v-5a5 5 0 0 1 10 0v5M5 17h14v3H5zM12 2v2M4.9 4.9l1.4 1.4M19.1 4.9l-1.4 1.4M2 12h2M20 12h2",
  team: "M12 4a3 3 0 1 0 0 6 3 3 0 1 0 0-6M5 9a2 2 0 1 0 0 4 2 2 0 1 0 0-4M19 9a2 2 0 1 0 0 4 2 2 0 1 0 0-4M7 20c0-3 2-5 5-5s5 2 5 5M1 19c0-2 1.5-3.5 4-3.5M23 19c0-2-1.5-3.5-4-3.5",
  branch: "M6 3v12M6 15a3 3 0 1 0 0 6 3 3 0 1 0 0-6M18 6a3 3 0 1 0 0 .01M18 9c0 4-6 3-12 6",
  flask: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7 15h10",
  duck: "M9 7a3 3 0 1 1 6 0c0 1-.5 2-1 2.5l3 .5-3 1M5 13c0 4 3 6 7 6s7-2 7-5-3-4-6-4H8c-2 0-3 1-3 3",
  body: "M12 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5M8 8h8l1 6h-2l-1 8h-4l-1-8H7z",
  trophy: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6v4H9z",
  vaccine: "M17 3l4 4M19 5l-9 9M14 6l4 4M8 12l4 4M5 15l4 4M3 21l3-3",
  podcast: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14M20 20l-4.2-4.2",
  stamp: "M9 3h6v5l-1 3h4a2 2 0 0 1 2 2v3H4v-3a2 2 0 0 1 2-2h4L9 8zM4 20h16",
  story: "M7 5v14l11-7z",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  inspect: "M4 4h11v16H4zM18 4h2v16h-2M7 8h5M7 12h5M7 16h3",
  vault: "M3 4h18v16H3zM12 12m-5 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 7v10M7 12h10M6 20v1.5M18 20v1.5",
  rings: "M12 12m-9 0a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 12m-6 0a6 6 0 1 0 12 0 6 6 0 1 0-12 0M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  xray: "M4 4h16v16H4zM12 7v10M9 9c1 1 5 1 6 0M8.5 12c1.2 1 5.8 1 7 0M9 15c1 1 5 1 6 0",
  shield: "M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7m14 0-3 7a3 3 0 0 0 6 0l-3-7",
  missions: "M4 4h16v4H4zM4 10h10v4H4zM4 16h13v4H4z",
  home: "M3 11 12 3l9 8v10h-6v-6H9v6H3V11Z",
  check: "M5 12l5 5L20 7", x: "M6 6l12 12M18 6 6 18", play: "M7 4v16l13-8L7 4Z",
  city: "M3 21h18M5 21V9l4-2v14M9 21V5l6-2v18M15 21V11l4 2v8",
  risk: "M12 3 2 21h20L12 3Zm0 6v5m0 3v.01",
  library: "M4 4h4v16H4zM10 4h4v16h-4zM16 5l4 1-3 14-4-1z",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-7 9a7 7 0 0 0 14 0M12 19v3",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4m8-4v4", bolt: "M13 2 4 14h7l-1 8 9-12h-7l1-8Z",
};

export default function Icon({ name, size = 20, stroke = 1.8, className = "" }: { name: string; size?: number; stroke?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <path d={P[name] ?? P.home} />
    </svg>
  );
}
