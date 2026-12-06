import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DEPTS, get } from "../lib/api";
import KernelScene from "../three/KernelScene";
import BootSequence from "./BootSequence";
import Cursor from "./Cursor";
import { useTheme } from "../lib/theme";
import { usePrefs } from "../kernel/prefs";
import { JarvisHUD, LiveTicket, PytestTerminal, CodeCard } from "./Realistic";
import Flywheel from "./Flywheel";
import DeptModule from "./DeptModule";
import { PROFILE } from "../kernel/profile";

gsap.registerPlugin(ScrollTrigger);


const DEPT_COPY: Record<string, string> = {
  sales: "Cart maths, tax, shipping tiers, promo codes", marketing: "CTR, ROAS, pacing, A/B significance",
  hr: "Payroll brackets, overtime, leave, probation", finance: "Invoices, late fees, depreciation, FX",
  operations: "Reorder points, EOQ, ABC, delivery ETA", support: "Priority, routing, SLA breach, NPS",
  legal: "Renewals, notice windows, clause risk", engineering: "SemVer, error budgets, deploy gates",
  data: "Percentiles, outliers, moving averages", procurement: "Vendor scoring, PO approvals, 3-way match",
  security: "Password policy, lockouts, stale accounts", success: "Health scores, churn risk, NRR",
  product: "RICE, feature-flag bucketing, adoption", facilities: "Room booking overlaps, energy cost",
};

function Split({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={`split ${className}`}>
      {text.split(" ").map((w, i) => (
        <span className="word" key={i}><span className="word-in">{w}&nbsp;</span></span>
      ))}
    </span>
  );
}

function Counter({ to, suffix = "", decimals = 0 }: { to: number; suffix?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const obj = { v: 0 };
    const tw = gsap.to(obj, {
      v: to, duration: 2.2, ease: "power3.out",
      scrollTrigger: { trigger: el, start: "top 85%" },
      onUpdate: () => { el.textContent = obj.v.toFixed(decimals) + suffix; },
    });
    return () => { tw.kill(); };
  }, [to, suffix, decimals]);
  return <span ref={ref}>0{suffix}</span>;
}

export default function Landing() {
  const progress = useRef(0);
  const pulse = useRef(0);
  const [booting, setBooting] = useState(false);
  const [stats, setStats] = useState({ tasks: 84, rate: 94, depts: 14, kpis: 29 });
  const [hash, setHash] = useState("2c07589fbbba1a1e");
  const [deptCounts, setDeptCounts] = useState<Record<string, number>>({});
  const navigate = useNavigate();
  const [theme] = useTheme();
  // One switch for the landing and the OS: dark = Foundry skin (holo interiors), light = Blueprint skin (aurora interiors).
  // The page used to force data-skin="foundry" while the light theme was on, which left ghost buttons unreadable.
  const setSkin = usePrefs((s) => s.setSkin);
  const skin = theme === "holo" ? "foundry" : "blueprint";
  const toggleTheme = () => setSkin(theme === "holo" ? "blueprint" : "foundry");

  // Spotlight: one pointer handler lights whichever [data-spot] surface is under the cursor (cards, modules, stats)
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-spot]"); if (!el) return;
      const r = el.getBoundingClientRect(); el.style.setProperty("--mx", `${e.clientX - r.left}px`); el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    window.addEventListener("pointermove", on, { passive: true }); return () => window.removeEventListener("pointermove", on);
  }, []);

  useEffect(() => {
    get("/metrics").then((m) => {
      if (m.count) setStats({ tasks: m.count, rate: Math.round(m.validation_rate * 100), depts: Object.keys(m.by_department).length, kpis: 29 });
      if (m.manifest?.batch_hash) setHash(m.manifest.batch_hash.slice(0, 16));
      setDeptCounts(m.by_department);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
    lenis.on("scroll", ScrollTrigger.update);
    const raf = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);

    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-scene]"));
    const onScroll = () => {
      const mid = window.scrollY + window.innerHeight * 0.5;
      let idx = 0;
      sections.forEach((s, i) => { if (s.offsetTop <= mid) idx = i; });
      const s = sections[idx];
      const frac = Math.min(Math.max((mid - s.offsetTop) / s.offsetHeight, 0), 1);
      progress.current = (idx + frac) / (sections.length - 1);
    };
    lenis.on("scroll", onScroll);
    onScroll();

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        const dir = el.dataset.reveal;
        const from: gsap.TweenVars = { opacity: 0, duration: 1.1, ease: "power3.out" };
        if (dir === "up") from.y = 60;
        if (dir === "down") from.y = -60;
        if (dir === "left") from.x = -90;
        if (dir === "right") from.x = 90;
        if (dir === "zoom") { from.scale = 0.92; }
        gsap.from(el, { ...from, scrollTrigger: { trigger: el, start: "top 88%", toggleActions: "play none none reverse" } });
      });
      gsap.utils.toArray<HTMLElement>(".split").forEach((el) => {
        gsap.from(el.querySelectorAll(".word-in"), {
          yPercent: 110, rotate: 6, duration: 1, stagger: 0.035, ease: "expo.out",
          scrollTrigger: { trigger: el, start: "top 85%", toggleActions: "play none none reverse" },
        });
      });
      const track = document.querySelector<HTMLElement>(".h-track");
      if (track) {
        gsap.to(track, {
          x: () => -(track.scrollWidth - window.innerWidth + 80), ease: "none",
          scrollTrigger: { trigger: ".h-section", pin: true, scrub: 1, end: () => `+=${track.scrollWidth}`, invalidateOnRefresh: true },
        });
      }
      gsap.to(".hero-grid", { yPercent: -18, opacity: 0, scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });
      gsap.fromTo(".gate-bar", { scaleX: 0 }, { scaleX: 1, scrollTrigger: { trigger: ".gate", start: "top 70%", end: "bottom 60%", scrub: true } });
    });

    return () => { ctx.revert(); lenis.destroy(); gsap.ticker.remove(raf); };
  }, []);

  const boot = () => { pulse.current = 4; setBooting(true); };

  return (
    <div className="landing" data-skin={skin}>
      <Cursor />
      <div className="scene-fixed"><KernelScene key={theme} progress={progress} pulse={pulse} labels={false} light={theme !== "holo"} /></div>
      <div className="scrim" />
      <div className="grain" />
      <header className="nav">
        <div className="logo"><span className="hex" /> TaskForge <span className="slash">OS</span></div>
        <nav>
          <a href="#lines">Factory</a><a href="#gate">Validation</a><a href="#depts">Departments</a><a href="#jarvis">JARVIS</a>{PROFILE === "render" && <a href="/downloads">Docs</a>}
          <button className="btn-ghost sm" onClick={toggleTheme} title={theme === "holo" ? "Switch to the light theme (Aurora)" : "Switch to the dark theme (Holo)"}
            aria-label={theme === "holo" ? "Switch to the light theme" : "Switch to the dark theme"}>{theme === "holo" ? "☀ Aurora" : "◐ Holo"}</button>
          <button className="btn-ghost sm magnetic" onClick={() => navigate("/os")}>Open the OS</button>
        </nav>
      </header>

      <section className="hero" data-scene>
        <div className="hero-grid">
          <div className="hero-title">
            <div className="status-line mono"><span className="livedot" /> Innodata AI Hackathon · Track 1 · pallets/click 8.5.1 → Harbor 0.25</div>
            <h1 className="display">The coding-task factory<br />for pallets/click,<br /><span className="accent">with an OS<br />for a control room.</span></h1>
            <p className="lede">TaskForge turns a real repository into validated feature-development tasks. Each comes with a requirement,
              a reference patch and hidden tests that <b>provably fail before and pass after</b>: nop 0.0, oracle 1.0 in Docker, with mutation testing.
              The control room then shows every gate and benchmarks AI agents against the tasks.</p>
            <div className="cta-row">
              <button className="btn-primary magnetic" onClick={boot}>Boot TaskForge OS</button>
              <a className="btn-ghost" href="#gate">See a task get validated</a>
            </div>
            <div className="stack-strip mono">FastAPI · pytest · scikit-learn · RAG · three.js · Open-Meteo · GDELT</div>
          </div>
          <div className="hero-ticket" data-reveal="right"><LiveTicket /></div>
        </div>
        <div className="scroll-hint mono">scroll</div>
      </section>

      <section id="problem" className="panel left" data-scene>
        <div className="glass">
          <div className="eyebrow mono" data-reveal="left">01 — The problem</div>
          <h3 className="h-big"><Split text="Benchmarks leak. Models memorise. Scores drift." /></h3>
          <p data-reveal="up">Static suites such as HumanEval and SWE-bench end up in training data. Hand-written tasks don’t scale,
            and LLM-written tasks are rarely <b>proven</b> correct. Evaluation needs a factory: fresh, grounded in real code, executed and verified.</p>
          <div className="problem-grid" data-reveal="up">
            <div><b>Contamination</b><span>public tasks are memorised</span></div>
            <div><b>Unverified tests</b><span>tests that never fail prove nothing</span></div>
            <div><b>Diversity collapse</b><span>50 variants of “add a field”</span></div>
            <div><b>Non-repeatable</b><span>no seed, no audit trail</span></div>
          </div>
        </div>
      </section>

      <section id="lines" className="panel right" data-scene>
        <div className="stack">
          <div className="eyebrow mono" data-reveal="right">02 — Three factory lines</div>
          <h3 className="h-big narrow"><Split text="Mined from real code, not imagined." /></h3>
          <div className="cards">
            <div className="card" data-spot data-reveal="up">
              <div className="card-top"><span className="mono">L1</span><b>Feature excavation</b></div>
              <CodeCard file="people/leave.py" lines={[["def in_probation(joined, today, months=6):"], ['    """True while fewer than `months` have elapsed."""', "cm"], ['-   elapsed = (today.year - joined.year) * 12 + ...', "del"], ['+   raise NotImplementedError', "add"]]} />
              <p>Hollow out a real function; the spec is rebuilt from its docstring, call-sites and retrieved context.</p>
            </div>
            <div className="card" data-spot data-reveal="up">
              <div className="card-top"><span className="mono">L2</span><b>Bug injection</b></div>
              <CodeCard file="storefront/pricing.py" lines={[["def shipping_cost(subtotal, express=False):"], ["-   base = 0.0 if subtotal >= THRESHOLD else FLAT", "del"], ["+   base = 0.0 if subtotal > THRESHOLD else FLAT", "add"], ["    # mutant killed by 2 tests ✓", "cm"]]} />
              <p>Span-precise AST mutations. Only mutants that the test-suite actually catches become tasks.</p>
            </div>
            <div className="card" data-spot data-reveal="up">
              <div className="card-top"><span className="mono">L3</span><b>Feature blueprints</b></div>
              <CodeCard file="blueprints/discount_codes.yaml" lines={[["kind:      percent | fixed"], ["value:     {10, 15, 20, 25}"], ["min_order: {0, 30, 50, 75, 100}"], ["expires:   seeded date", "cm"]]} />
              <p>Parametric product features — discount codes, SLA ladders, late-fee policies — rendered with tests.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="gate" className="panel left gate" data-scene>
        <div className="gate-grid">
          <div className="glass">
            <div className="eyebrow mono" data-reveal="down">03 — The validation gate</div>
            <h3 className="h-big"><Split text="Red before. Green after. Or it never ships." /></h3>
            <ul className="gate-list" data-reveal="up">
              <li><b>Starter + hidden tests</b> must fail — the task is real.</li>
              <li><b>Starter + reference patch</b> must pass — the task is solvable.</li>
              <li><b>Same seed, twice</b> must hash-match — the task is repeatable.</li>
            </ul>
            <div className="gate-track"><div className="gate-bar" /></div>
          </div>
          <div data-reveal="right"><PytestTerminal /></div>
        </div>
      </section>

      <section id="depts" className="h-section" data-scene>
        <div className="h-head"><div className="eyebrow mono">04 — Departments as processes</div><h3 className="h-big">Fourteen codebases. One kernel.</h3></div>
        <div className="h-track">
          <div className="kbus" aria-hidden><span className="kbus-label mono">KERNEL BUS · 14 × process · one scheduler · one evidence ledger</span></div>
          {DEPTS.map((d, i) => (
            <DeptModule key={d.key} i={i} k={d.key} name={d.name} color={d.color} copy={DEPT_COPY[d.key]} tasks={deptCounts[d.key] ?? 6} />
          ))}
        </div>
      </section>

      <section className="panel center" data-scene>
        <div className="stack">
          <div className="eyebrow mono" data-reveal="up">05 — Evidence, not vibes</div>
          <div className="stats">
            <div className="stat" data-spot data-reveal="up"><div className="num"><Counter to={stats.tasks} /></div><div>validated tasks</div></div>
            <div className="stat" data-spot data-reveal="up"><div className="num"><Counter to={stats.rate} suffix="%" /></div><div>candidates pass the gate</div></div>
            <div className="stat" data-spot data-reveal="up"><div className="num"><Counter to={100} suffix="%" /></div><div>reference solve rate · null 0%</div></div>
            <div className="stat" data-spot data-reveal="up"><div className="num"><Counter to={stats.depts} /></div><div>demo department codebases (control-room data, not Track 1 tasks)</div></div>
          </div>
          <div className="hash mono" data-reveal="up">batch sha256 {hash}… <span className="ok">identical across runs</span></div>
        </div>
      </section>

      <section id="flywheel" className="panel center" data-scene>
        <div className="stack">
          <div className="eyebrow mono" data-reveal="up">05½ — The flywheel</div>
          <h3 className="h-big narrow center-t"><Split text="Every feature feeds the next one." /></h3>
          <p className="sub" data-reveal="up">Health scans find problems, the factory turns them into validated tasks, agents attempt them, Trust Court judges
            the changes, people earn signed credentials and agents get evidence-based reviews. The numbers are live counts.</p>
          <div data-reveal="up"><Flywheel /></div>
        </div>
      </section>

      <section id="jarvis" className="panel center" data-scene>
        <div className="stack">
          <div className="eyebrow mono" data-reveal="up">06 — J.A.R.V.I.S.</div>
          <h3 className="h-big narrow center-t"><Split text="Watches. Predicts. Prescribes. Asks before it acts." /></h3>
          <p className="sub" data-reveal="up">Live KPIs, weather and news sentiment flow into anomaly detection and 24-hour forecasts. Safe actions run automatically;
            anything touching money, people or customers waits for a human.</p>
          <div data-reveal="up"><JarvisHUD /></div>
        </div>
      </section>

      <section id="stories" className="panel center" data-scene>
        <div className="stack">
          <div className="eyebrow mono" data-reveal="up">07 — Stories &amp; Business</div>
          <h3 className="h-big narrow center-t"><Split text="Watch real work move across the OS. Then plug it into yours." /></h3>
          <p className="sub" data-reveal="up">A story passes one piece of work from app to app — every hand-off is a real backend call, every decision a human stamp,
            every contribution in a ledger. The Business Space wires the same steps into GitHub, CI, Slack, Jira, webhooks and MCP.</p>
          <div className="land-cards" data-reveal="up">
            <button className="land-card" data-spot onClick={() => navigate("/os?story=click-forge&mode=replay")}><b>▶ Forging Track 1</b><span>Repo → 6 validated Harbor tasks → Merkle proof, in about a minute</span></button>
            <button className="land-card" data-spot onClick={() => navigate("/os?story=ai-pr-gate")}><b>▶ AI PR Gate</b><span>An AI pull request meets Trust Court, Slopsquat Shield and the vaccines</span></button>
            <button className="land-card" data-spot onClick={() => navigate("/os?open=bizhome")}><b>Business Space</b><span>Gate · Benchmark · Operate · Grow — honest connector status, ROI with formulas</span></button>
          </div>
        </div>
      </section>

      <section className="panel center final" data-scene>
        <div className="stack">
          <h2 className="display big" data-reveal="up">Ready to boot?</h2>
          <button className="btn-primary xl magnetic" onClick={boot} data-reveal="up">Power on TaskForge OS</button>
          <div className="mono small dim" data-reveal="up" style={{ marginTop: 18 }}>Seeded · reproducible · open source</div>
        </div>
      </section>

      {booting && <BootSequence onDone={() => navigate("/os")} />}
    </div>
  );
}
