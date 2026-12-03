# Frontend uplift brief (landing + OS)

*Written from the owner's request of 3 Dec 2026 and used as the working prompt. Local only until the owner approves.*

## Role
You are the design director and front-end engineer for TaskForge OS, the control room around the Track 1 task factory
(`frontend/`, React 18 + Vite + three.js/r3f + GSAP + framer-motion). Judges and first-time visitors land here.

## Goal
Make the project **easier to understand and use** without losing its identity. Keep every existing visual idea (3D
kernel, Foundry skin, the OS with windows, stories, Judge Mode). Add to it, do not replace it.

## Must keep
- The Foundry skin (molten/alloy palette, Instrument Serif headings, Geist UI) and the Holo/Aurora themes.
- The OS metaphor, the scroll-driven landing, and every feature and number that exists today.
- Performance budgets from docs/15 (Eco mode, on-demand rendering, reduced motion respected).
- All copy that states facts; change wording only for clarity, never add claims.

## Work, in order
1. **Hero background ("blocks and connections").** Rebuild the landing's `KernelScene` so it reads as a real machine,
   not abstract blobs:
   - The kernel is a forged, physically lit core (PBR metal, rim light, environment reflections) in Foundry colours.
   - The 14 department nodes become machined blocks (bevelled, lit, with an emissive status edge) joined to the core by
     real-looking conduits (tubes with travelling light pulses carrying "tasks").
   - Task crates move through a validation gate that visibly turns red → green.
   - Depth: soft shadows/contact shadows, fog, filmic tone mapping, subtle bloom only on emissive parts.
   - Interactive: hovering a block lights its conduit and shows its name; the camera still follows the scroll.
   - Same budgets: on-demand frames in the OS wallpaper, lower detail on low tiers, `prefers-reduced-motion` = still frame.
2. **Find and fix front-end flaws** (impeccable audit): overlays that cover content, z-index fights, cramped or
   clipped layouts at 800–1440 px, contrast, focus states, broken empty/loading states.
3. **Make it understandable**:
   - A clear "what is this / where do I start" path on the landing and on first entry to the OS.
   - Short in-context explanations for the factory stages and the Track 1 numbers (what nop/oracle/F2P/mutants mean).
   - Interactive explainers where a picture beats prose (e.g. the gate: red before, green after).
4. **Wow, with purpose**: motion that explains (stage-by-stage reveals, hover states that teach), not decoration.

## Tools allowed
Existing deps first (r3f, drei, postprocessing, GSAP, framer-motion). Optional additions the owner suggested:
`motion` (motion.dev) and React Bits components (copied in as source via the shadcn/jsrepo registry), only where they
earn their place.

## Done means
- Runs locally (`npm run dev` + backend), no console errors, `tsc` clean, existing vitest tests pass.
- Checked in the browser at desktop and narrow widths, light and dark skins.
- Nothing pushed: the owner reviews locally first.
