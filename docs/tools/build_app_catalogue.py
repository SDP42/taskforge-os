"""Regenerate docs/22-app-catalogue.md from frontend/src/kernel/registry.ts: `python docs/tools/build_app_catalogue.py`."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
s = (ROOT / "frontend/src/kernel/registry.ts").read_text(encoding="utf-8")
spaces = re.findall(r'\{ id: "(\w+)", title: "(\w+)", alloy: "([\w-]+)", purpose: "([^"]+)"', s)
body = s[s.index("export const REGISTRY"):]
apps = []
for p in re.split(r'\n  \{ id: "', body)[1:]:
    p = '{ id: "' + p
    lab = re.search(r'label: "([^"]+)"', p); ep = re.search(r'endpoint: "([^"]+)"', p); sse = re.search(r'sse: "(\w+)"', p)
    names = lambda m: ", ".join(re.findall(r'"(\w+)"', m[1])) if m else ""
    apps.append(dict(id=re.search(r'id: "([\w-]+)"', p)[1], title=re.search(r'title: "([^"]+)"', p)[1],
                     sp=re.search(r'space: "(\w+)"', p)[1], purpose=re.search(r'purpose: "([^"]+)"', p)[1],
                     metric=lab[1] if lab else "", src=f"`{ep[1]}`" if ep else f"SSE `{sse[1]}`" if sse else "",
                     prod=names(re.search(r'produces: \[([^\]]*)\]', p)), acc=names(re.search(r'accepts: \[([^\]]*)\]', p)),
                     hero="hero: true" in p))

out = ["# 22 · App catalogue", "",
       f"TaskForge OS has **{len(apps)} apps in {len(spaces)} Spaces**. This page is generated from `frontend/src/kernel/registry.ts`, the single",
       "source the Floor, the launcher, ⌘K, the Feature Map, the Grand Tour and the coverage tests are all built from. If an",
       "app is added there, regenerate this page with `python docs/tools/build_app_catalogue.py`.", "",
       "How to read the tables:",
       "- **Live metric** is the number shown on the app's tile, and where it comes from: a REST endpoint, polled, or a key on",
       "  the server-sent event stream (`/api/stream`).",
       "- **Produces → accepts** are the entity types an app hands on and takes in. The Feature Map draws these as links, and",
       "  Story Mode uses them for its baton hand-offs.",
       "- ★ marks a *hero* app. Hero apps are pinned on the launcher bar and shown in the Highlights tour.", "",
       "| Space | Alloy | Purpose | Apps |", "|---|---|---|---:|"]
out += [f"| [{t}](#{sid}) | {al} | {pu} | {sum(a['sp'] == sid for a in apps)} |" for sid, t, al, pu in spaces]
for sid, t, al, pu in spaces:
    out += ["", f"## {t}", f"*{pu}*", "", "| App | What it is for | Live metric | Produces → accepts |", "|---|---|---|---|"]
    out += [f"| {'★ ' if a['hero'] else ''}**{a['title']}** `{a['id']}` | {a['purpose'].replace('|', '/')} | {a['metric']} · {a['src']} | "
            f"{a['prod'] or '—'} → {a['acc'] or '—'} |" for a in apps if a["sp"] == sid]
out += ["", "## Where the code is", "",
        "Most apps live in `frontend/src/os/apps/<Name>.tsx`. The visualisations (LED Wall, Galaxy, Frontier, Multiverse, Proof and",
        "Theatre) live in `frontend/src/os/viz/`. The Business apps live in `frontend/src/os/apps/biz/`. Every app body is",
        "wrapped in `shell/AppFrame.tsx`, which supplies:",
        "- the purpose line and the live metric with where it comes from;",
        "- a skeleton while loading;",
        "- an error boundary with Retry;",
        "- `data-story` hooks for Story Mode.",
        "",
        "Apps marked `ownHeader` draw their own header instead."]
(ROOT / "docs/22-app-catalogue.md").write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")
print(f"{len(apps)} apps in {len(spaces)} spaces")
