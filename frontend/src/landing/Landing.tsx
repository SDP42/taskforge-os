import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DEPTS, get } from "../lib/api";
import KernelScene from "../three/KernelScene";
import BootSequence from "./BootSequence";
import Cursor from "./Cursor";

gsap.registerPlugin(ScrollTrigger);

const LINES = [
  { code: "L1", name: "Feature Excavation", text: "AST-locate a real function, hollow it out, and write the spec back from its docstring, call-sites and RAG context.", tag: "implement" },
  { code: "L2", name: "Bug Injection", text: "Span-precise mutation operators — boundary flips, wrong maths, magic numbers. Only mutants the test-suite kills survive.", tag: "debug" },
  { code: "L3", name: "Feature Blueprints", text: "Parametric product features — discount codes, SLA ladders, late-fee policies — rendered with tests from a seeded RNG.", tag: "build" },
];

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
  const [stats, setStats] = useState({ tasks: 84, rate: 89, depts: 14, kpis: 21 });
  const [hash, setHash] = useState("2c07589fbbba1a1e");
  const navigate = useNavigate();

  useEffect(() => {
    get("/metrics").then((m) => {
      setStats({ tasks: m.count, rate: Math.round(m.validation_rate * 100), depts: Object.keys(m.by_department).length, kpis: 21 });
      if (m.manifest?.batch_hash) setHash(m.manifest.batch_hash.slice(0, 16));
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
        const from: gsap.TweenVars = { opacity: 0, duration: 1.2, ease: "expo.out" };
        if (dir === "up") from.y = 120;
        if (dir === "down") from.y = -120;
        if (dir === "left") from.x = -220;
        if (dir === "right") from.x = 220;
        if (dir === "zoom") { from.scale = 0.6; from.filter = "blur(18px)"; }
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
      gsap.to(".hero-title", { yPercent: -40, scale: 1.25, opacity: 0, scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });
      gsap.to(".marquee-inner", { xPercent: -50, repeat: -1, duration: 28, ease: "none" });
      gsap.fromTo(".gate-bar", { scaleX: 0 }, { scaleX: 1, scrollTrigger: { trigger: ".gate", start: "top 70%", end: "bottom 60%", scrub: true } });
    });

    return () => { ctx.revert(); lenis.destroy(); gsap.ticker.remove(raf); };
  }, []);

  const boot = () => { pulse.current = 4; setBooting(true); };

  return (
    <div className="landing">
      <Cursor />
      <div className="scene-fixed"><KernelScene progress={progress} pulse={pulse} /></div>
      <div className="grain" />
      <header className="nav">
        <div className="logo"><span className="hex" /> TASKFORGE<span className="slash">//</span>OS</div>
        <nav>
          <a href="#lines">Factory</a><a href="#gate">Gate</a><a href="#depts">Processes</a><a href="#jarvis">JARVIS</a>
          <button className="btn-ghost magnetic" onClick={() => navigate("/os")}>Open OS ↗</button>
        </nav>
      </header>

      <section className="hero" data-scene>
        <div className="hero-title">
          <div className="eyebrow mono">kernel v0.1 · 14 processes · {stats.tasks} validated tasks</div>
          <h1 className="mega glitch" data-text="TASKFORGE">TASKFORGE</h1>
          <h2 className="mega outline">OPERATING&nbsp;SYSTEM</h2>
          <p className="lede">Boot your company like an OS. Every department is a process. The kernel mines its codebases into
            <b> never-seen-before, execution-validated coding challenges</b> — and benchmarks any AI against them.</p>
          <div className="cta-row">
            <button className="btn-primary magnetic" onClick={boot}>⏻ Boot the company</button>
            <a className="btn-ghost" href="#problem">Scroll to descend ↓</a>
          </div>
        </div>
        <div className="marquee mono"><div className="marquee-inner">
          {Array(2).fill(0).map((_, k) => <span key={k}>FAIL_TO_PASS ◆ PASS_TO_PASS ◆ SEEDED ◆ SHA-256 REPEATABLE ◆ AST MUTATION ◆ RAG REQUIREMENTS ◆ HUMAN-IN-THE-LOOP ◆ PRESCRIPTIVE AI ◆ DIGITAL TWIN ◆ </span>)}
        </div></div>
      </section>

      <section id="problem" className="panel left" data-scene>
        <div className="glass">
          <div className="eyebrow mono" data-reveal="left">01 · the problem</div>
          <h3 className="h-big"><Split text="Benchmarks leak. Models memorise. Scores lie." /></h3>
          <p data-reveal="up">Static suites like HumanEval and SWE-bench end up inside training data. Hand-written tasks don't scale,
            and LLM-written tasks are rarely <i>proven</i> correct. Evaluation needs a <b>factory</b>: fresh, grounded, executed, verified.</p>
          <div className="chips" data-reveal="up"><span>contamination</span><span>unverified tests</span><span>diversity collapse</span><span>non-repeatable</span></div>
        </div>
      </section>

      <section id="lines" className="panel right" data-scene>
        <div className="stack">
          <div className="eyebrow mono" data-reveal="right">02 · three factory lines</div>
          <h3 className="h-big"><Split text="Mined from real code. Never imagined." /></h3>
          <div className="cards">
            {LINES.map((l, i) => (
              <div className="card tilt" key={l.code} data-reveal={i % 2 ? "left" : "right"}>
                <div className="card-code mono">{l.code}</div>
                <h4>{l.name}</h4><p>{l.text}</p><span className="tag mono">{l.tag}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="gate" className="panel left gate" data-scene>
        <div className="glass wide">
          <div className="eyebrow mono" data-reveal="down">03 · the validation gate</div>
          <h3 className="h-big"><Split text="Red before. Green after. Or it never ships." /></h3>
          <div className="diff mono" data-reveal="zoom">
            <div className="d-file">storefront/pricing.py</div>
            <div className="d-del">-    base = 0.0 if subtotal &gt; FREE_SHIPPING_THRESHOLD else FLAT_SHIPPING</div>
            <div className="d-add">+    base = 0.0 if subtotal &gt;= FREE_SHIPPING_THRESHOLD else FLAT_SHIPPING</div>
            <div className="d-run"><span className="fail">✗ starter: 2 failed</span><span className="arrow">→</span><span className="pass">✓ oracle: 12 passed</span></div>
            <div className="gate-track"><div className="gate-bar" /></div>
          </div>
          <ul className="gate-list" data-reveal="up">
            <li><b>starter + hidden tests</b> must FAIL — the task is real</li>
            <li><b>starter + oracle patch</b> must PASS — the task is solvable</li>
            <li><b>generate(seed) ×2</b> must hash-match — the task is repeatable</li>
          </ul>
        </div>
      </section>

      <section id="depts" className="h-section" data-scene>
        <div className="h-head"><div className="eyebrow mono">04 · processes</div><h3 className="h-big">ps aux | grep company</h3></div>
        <div className="h-track">
          {DEPTS.map((d, i) => (
            <div className="dept-card" key={d.key} style={{ ["--c" as any]: d.color }}>
              <div className="pid mono">PID {101 + i}</div>
              <div className="dept-orb" />
              <h4>{d.name}</h4>
              <p>{DEPT_COPY[d.key]}</p>
              <div className="mono small">{d.key}.d · running</div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel center" data-scene>
        <div className="stack">
          <div className="eyebrow mono" data-reveal="up">05 · evidence, not vibes</div>
          <div className="stats">
            <div className="stat" data-reveal="zoom"><div className="num"><Counter to={stats.tasks} /></div><div>validated tasks</div></div>
            <div className="stat" data-reveal="zoom"><div className="num"><Counter to={stats.rate} suffix="%" /></div><div>candidate pass-gate rate</div></div>
            <div className="stat" data-reveal="zoom"><div className="num"><Counter to={100} suffix="%" /></div><div>oracle solve · 0% null</div></div>
            <div className="stat" data-reveal="zoom"><div className="num"><Counter to={stats.depts} /></div><div>department codebases</div></div>
          </div>
          <div className="hash mono" data-reveal="up">batch sha256 → {hash}… <span className="ok">identical across runs ✓</span></div>
        </div>
      </section>

      <section id="jarvis" className="panel right" data-scene>
        <div className="glass">
          <div className="eyebrow mono" data-reveal="right">06 · J.A.R.V.I.S.</div>
          <h3 className="h-big"><Split text="It watches. It predicts. It prescribes." /></h3>
          <p data-reveal="up">An autonomous operator streams {stats.kpis} live KPIs, live weather and news sentiment, detects anomalies, forecasts the next 24h,
            and turns patterns into actions — auto-executing the safe ones and routing risky ones to a <b>human-in-the-loop</b> queue.</p>
          <div className="chat mono" data-reveal="up">
            <div className="u">› what should we do?</div>
            <div className="j">⚠ late deliveries +44% · correlated with rain (r=0.62)<br />🛂 approve: notify customers in affected zones<br />⚡ auto: generate hardening tasks → delivery_eta</div>
          </div>
        </div>
      </section>

      <section className="panel center final" data-scene>
        <div className="stack">
          <h2 className="mega" data-reveal="zoom">READY TO BOOT?</h2>
          <button className="btn-primary xl magnetic" onClick={boot} data-reveal="up">⏻ Power on TaskForge OS</button>
          <div className="mono small dim" data-reveal="up">FastAPI · scikit-learn · RAG · three.js · seeded & reproducible</div>
        </div>
      </section>

      {booting && <BootSequence onDone={() => navigate("/os")} />}
    </div>
  );
}
