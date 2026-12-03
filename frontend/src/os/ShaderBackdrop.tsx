/**
 * U2 ShaderBackdrop — raw WebGL2 fragment shaders (no extra dependency).
 * Presets: aurora · plasma-grid · rain · strata · nebula. Renders at half resolution, caps DPR at 2,
 * pauses when the tab is hidden or `paused` is set, and falls back to a static gradient if WebGL2 is missing.
 */
import { useEffect, useRef, useState } from "react";
import { useWindowVis } from "../kernel/query";
import { ecoOn } from "../kernel/prefs";

export type Preset = "aurora" | "plasma-grid" | "rain" | "strata" | "nebula";

const HEAD = `#version 300 es
precision highp float; uniform float t; uniform vec2 r; out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.02;a*=.5;}return s;}
`;
const FRAG: Record<Preset, string> = {
  aurora: `void main(){vec2 u=gl_FragCoord.xy/r;float b=fbm(vec2(u.x*3.,t*.05))*.6;
    float band=smoothstep(.0,.35,.35-abs(u.y-.55-b*.4+.1*sin(u.x*4.+t*.3)));
    vec3 c=mix(vec3(.02,.04,.08),vec3(.13,.88,1.),band*.55)+vec3(.55,.48,1.)*band*band*.35*fbm(u*6.+t*.1);
    o=vec4(c,1);}`,
  "plasma-grid": `void main(){vec2 u=(gl_FragCoord.xy-.5*r)/r.y;float v=sin(u.x*6.+t*.6)+sin(u.y*7.-t*.5)+sin((u.x+u.y)*5.+t*.4);
    vec2 g=abs(fract(u*12.)-.5);float line=smoothstep(.48,.5,max(g.x,g.y));
    vec3 c=.5+.5*cos(v+vec3(0,2,4));c=mix(vec3(.02,.04,.08),c*.35,.6)+line*vec3(.13,.88,1.)*.18;o=vec4(c,1);}`,
  rain: `void main(){vec2 u=gl_FragCoord.xy/r;vec3 c=mix(vec3(.02,.04,.09),vec3(.04,.09,.16),u.y);
    for(int i=0;i<3;i++){float fi=float(i);vec2 p=u*vec2(60.+fi*30.,6.);p.y+=t*(2.+fi);float col=floor(p.x);
    float d=fract(p.y+h(vec2(col,fi))*10.);float drop=smoothstep(.0,.02,d)*smoothstep(.12,.0,d)*step(.82,h(vec2(col,fi+3.)));
    c+=drop*vec3(.35,.6,1.)*(.5-fi*.12);}o=vec4(c,1);}`,
  strata: `void main(){vec2 u=gl_FragCoord.xy/r;float y=u.y*14.+fbm(vec2(u.x*2.,t*.03))*3.+sin(u.x*3.)*.6;
    float l=floor(y);float tone=h(vec2(l,1.));vec3 c=mix(vec3(.12,.09,.06),vec3(.45,.34,.22),tone);
    c*=.55+.45*fbm(u*vec2(30.,4.));float crack=smoothstep(.02,.0,abs(fract(y)-.5)-.47);c+=crack*vec3(1.,.45,.12)*.35;o=vec4(c*.75,1);}`,
  nebula: `void main(){vec2 u=(gl_FragCoord.xy-.5*r)/r.y;float f=fbm(u*2.5+vec2(t*.02,-t*.015));float g=fbm(u*5.-f);
    vec3 c=mix(vec3(.01,.01,.04),vec3(.35,.18,.7),f)*1.1+vec3(.08,.6,.9)*g*g*.6;
    float s=step(.996,h(floor(u*300.)));c+=s*.8;o=vec4(c,1);}`,
};
const VERT = `#version 300 es
in vec2 p; void main(){gl_Position=vec4(p,0,1);}`;
const FALLBACK: Record<Preset, string> = {
  aurora: "linear-gradient(180deg,#050a14,#0a2a3a 55%,#050a14)", "plasma-grid": "radial-gradient(circle at 30% 30%,#1b1440,#050a14)",
  rain: "linear-gradient(180deg,#040912,#0a1526)", strata: "repeating-linear-gradient(180deg,#2a1f14 0 14px,#3d2e1e 14px 30px)",
  nebula: "radial-gradient(circle at 60% 40%,#2a1550,#020108 70%)",
};

export default function ShaderBackdrop({ preset = "aurora", paused = false, className = "" }: { preset?: Preset; paused?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  // P5: animate only while the window is focused (and not paused); minimised windows don't mount the canvas
  const { visible, focused } = useWindowVis();
  const stop = paused || !focused; const stopRef = useRef(stop); const kick = useRef<() => void>(() => {});
  useEffect(() => { stopRef.current = stop; if (!stop) kick.current(); }, [stop]);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const gl = cv.getContext("webgl2", { antialias: false, powerPreference: "low-power" });
    if (!gl) { setFailed(true); return; }
    const mk = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader"); return s; };
    let prog: WebGLProgram;
    try { prog = gl.createProgram()!; gl.attachShader(prog, mk(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, HEAD + FRAG[preset])); gl.linkProgram(prog); }
    catch { setFailed(true); return; }
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uT = gl.getUniformLocation(prog, "t"), uR = gl.getUniformLocation(prog, "r");
    const scale = 0.5 * Math.min(devicePixelRatio, 2);
    const resize = () => { cv.width = Math.max(1, cv.clientWidth * scale); cv.height = Math.max(1, cv.clientHeight * scale); gl.viewport(0, 0, cv.width, cv.height); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(cv);
    let raf = 0, slowT: ReturnType<typeof setTimeout> | undefined; const t0 = performance.now();
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const draw = () => {
      raf = 0;
      if (!document.hidden) { gl.uniform1f(uT, still ? 12 : (performance.now() - t0) / 1000); gl.uniform2f(uR, cv.width, cv.height); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      if (!still && !stopRef.current && !document.hidden) { if (ecoOn()) { raf = -1; slowT = setTimeout(() => { raf = requestAnimationFrame(draw); }, 40); } else raf = requestAnimationFrame(draw); }
    };
    kick.current = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const onVis = () => { if (!document.hidden && !stopRef.current) kick.current(); };
    document.addEventListener("visibilitychange", onVis);
    draw();
    return () => { if (raf > 0) cancelAnimationFrame(raf); clearTimeout(slowT); kick.current = () => {}; document.removeEventListener("visibilitychange", onVis); ro.disconnect(); gl.deleteBuffer(buf); gl.deleteProgram(prog); };
  }, [preset, visible]);
  if (!visible) return <div className={`shader-bg ${className}`} style={{ background: FALLBACK[preset] }} aria-hidden />;
  if (failed) return <div className={`shader-bg ${className}`} style={{ background: FALLBACK[preset] }} aria-hidden />;
  return <canvas ref={ref} className={`shader-bg ${className}`} aria-hidden />;
}
