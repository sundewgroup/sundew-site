"""Sundew Instagram kit: renders posts, carousels, avatar and highlight covers from simple specs.
Brand matches www.sundewgroup.com: Instrument Serif + Instrument Sans, bone/espresso/bronze/sand/cherry."""
import asyncio, json, os, sys
from html import escape
from playwright.async_api import async_playwright

FONTS = os.path.expanduser("~/.fonts")
IMG = "/home/claude/sundew-site/img/v2"
OUT = "/mnt/user-data/outputs/instagram-new"
C = {"bone": "#f4eee6", "paper": "#fbf8f3", "sand": "#e8dccb", "ink": "#1e1611", "soft": "#6b5d52",
     "bronze": "#a0603a", "glow": "#e0a679", "cherry": "#b8322a"}

BASE = f"""
@font-face {{ font-family: 'IS'; src: url('file://{FONTS}/InstrumentSerif-Regular.ttf'); }}
@font-face {{ font-family: 'IS'; font-style: italic; src: url('file://{FONTS}/InstrumentSerif-Italic.ttf'); }}
@font-face {{ font-family: 'SA'; src: url('file://{FONTS}/InstrumentSans[wdth,wght].ttf'); font-weight: 100 900; }}
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
html, body {{ width: 1080px; height: 1350px; overflow: hidden; }}
body {{ font-family: 'SA'; -webkit-font-smoothing: antialiased; position: relative; }}
.serif {{ font-family: 'IS'; font-weight: 400; letter-spacing: -0.02em; line-height: .95; }}
em {{ font-family: 'IS'; font-style: italic; }}
.kicker {{ font: 600 26px 'SA'; letter-spacing: .16em; text-transform: uppercase; }}
.mark {{ position: absolute; left: 80px; bottom: 64px; font: 400 54px 'IS'; letter-spacing: -0.03em; }}
.count {{ position: absolute; right: 80px; bottom: 78px; font: 500 24px 'SA'; letter-spacing: .14em; }}
.url {{ position: absolute; right: 80px; bottom: 78px; font: 500 24px 'SA'; letter-spacing: .06em; }}
.sticker {{ position: absolute; width: 230px; height: 230px; }}
.sticker circle {{ fill: {C['cherry']}; }}
.sticker text {{ fill: {C['bone']}; font: 600 10.5px 'SA'; letter-spacing: 1px; text-transform: uppercase; }}
"""

STICKER = """<svg class="sticker" style="{pos}" viewBox="0 0 120 120"><defs><path id="r" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0"/></defs>
<circle cx="60" cy="60" r="58"/><text><textPath href="#r" textLength="272" lengthAdjust="spacing">{text}</textPath></text>
<text x="60" y="70" text-anchor="middle" style="font-size:22px;letter-spacing:0">&#10022;</text></svg>"""


def foot(color, count=None, url=False):
    s = f'<div class="mark" style="color:{color}">sundew</div>'
    if count:
        s += f'<div class="count" style="color:{color}">{count}</div>'
    elif url:
        s += f'<div class="url" style="color:{color}">sundewgroup.com</div>'
    return s


def photo(p):
    """Full-bleed photo with headline at the bottom. p: img, head, kicker, count, pos, sticker, top (headline at top)"""
    src = p["img"] if p["img"].startswith("/") else f"{IMG}/{p['img']}.webp"
    grad = ("linear-gradient(to top, rgba(20,14,10,.78) 0%, rgba(20,14,10,.35) 38%, rgba(20,14,10,0) 62%)" if not p.get("top")
            else "linear-gradient(to bottom, rgba(20,14,10,.7) 0%, rgba(20,14,10,.2) 40%, rgba(20,14,10,0) 60%), linear-gradient(to top, rgba(20,14,10,.45), rgba(20,14,10,0) 22%)")
    place = p.get("place") or ("top: 120px" if p.get("top") else "bottom: 190px")
    stick = STICKER.format(pos=p["sticker"]["pos"], text=p["sticker"]["text"]) if p.get("sticker") else ""
    kick = f'<p class="kicker" style="color:{C["bone"]};opacity:.85;margin-bottom:26px">{p["kicker"]}</p>' if p.get("kicker") else ""
    sub = f'<p style="font:400 34px/1.35 SA;color:{C["bone"]};opacity:.9;margin-top:28px;max-width:820px">{p["sub"]}</p>' if p.get("sub") else ""
    size = p.get("size", 132)
    return f"""<body style="background:{C['ink']}">
<img src="file://{src}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:{p.get('pos','50% 40%')}">
<div style="position:absolute;inset:0;background:{grad}"></div>
<div style="position:absolute;left:80px;right:80px;{place}">{kick}
<h1 class="serif" style="font-size:{size}px;color:{C['bone']}">{p['head']}</h1>{sub}</div>
{stick}{foot(C['bone'], p.get('count'), p.get('url', False))}</body>"""


def typ(p):
    """Type poster. p: bg (bone/ink/sand/cherry), kicker, head, body, count, size, valign"""
    bg = p.get("bg", "bone")
    dark = bg in ("ink", "cherry", "bronze")
    fg = C["bone"] if dark else C["ink"]
    accent = C["glow"] if bg == "ink" else (C["bone"] if dark else C["bronze"])
    soft = "rgba(244,238,230,.78)" if dark else C["soft"]
    head = p["head"].replace("<em>", f'<em style="color:{accent}">')
    kick = f'<p class="kicker" style="color:{accent if not dark else soft};margin-bottom:34px">{p["kicker"]}</p>' if p.get("kicker") else ""
    body = f'<p style="font:400 36px/1.4 SA;color:{soft};margin-top:40px;max-width:840px">{p["body"]}</p>' if p.get("body") else ""
    cta = f'<p style="display:inline-block;margin-top:52px;font:500 30px SA;padding:26px 44px;border-radius:999px;background:{fg};color:{C[bg]}">{p["cta"]}</p>' if p.get("cta") else ""
    stick = STICKER.format(pos=p["sticker"]["pos"], text=p["sticker"]["text"]) if p.get("sticker") else ""
    top = p.get("top", 250)
    return f"""<body style="background:{C[bg]}">
<div style="position:absolute;left:80px;right:80px;top:{top}px">{kick}
<h1 class="serif" style="font-size:{p.get('size', 150)}px;color:{fg}">{head}</h1>{body}{cta}</div>
{stick}{foot(fg, p.get('count'), p.get('url', False))}</body>"""


def menu(p):
    rows = "".join(
        f'<div style="display:flex;justify-content:space-between;align-items:baseline;gap:30px;padding:30px 0;border-bottom:1.5px solid rgba(30,22,17,.18)">'
        f'<div><p class="serif" style="font-size:72px">{n}</p><p style="font:400 28px/1.35 SA;color:{C["soft"]};margin-top:10px;max-width:640px">{d}</p></div>'
        f'<p style="font:500 32px SA;white-space:nowrap">{pr}</p></div>' for n, d, pr in p["items"])
    return f"""<body style="background:{C['paper']}">
<div style="position:absolute;left:80px;right:80px;top:120px">
<h1 class="serif" style="font-size:118px;color:{C['ink']};margin-bottom:40px">{p['head'].replace('<em>', f'<em style="color:{C["bronze"]}">')}</h1>
<div style="border-top:2px solid {C['ink']}">{rows}</div>
<p style="font:400 26px/1.4 SA;color:{C['soft']};margin-top:30px">{p.get('note','')}</p></div>
{foot(C['ink'], p.get('count'))}</body>"""


def note(p):
    bg = p.get("bg", "ink")
    dark = bg == "ink"
    fg = C["bone"] if dark else C["ink"]
    return f"""<body style="background:{C[bg]}">
<div style="position:absolute;left:80px;right:80px;top:230px">
<p class="kicker" style="color:{C['glow'] if dark else C['bronze']};margin-bottom:34px">{p['kicker']}</p>
<h1 class="serif" style="font-size:{p.get('size',170)}px;color:{fg}">{p['head'].replace('<em>', f'<em style="color:{C["glow"] if dark else C["bronze"]}">')}</h1>
<p style="font:400 40px/1.42 SA;color:{'rgba(244,238,230,.8)' if dark else C['soft']};margin-top:48px;max-width:860px">{p['body']}</p></div>
{foot(fg, p.get('count'))}</body>"""


def avatar(p):
    bg, fg = C[p.get("bg", "ink")], C[p.get("fg", "bone")]
    return f"""<body style="background:{bg};width:1080px;height:1080px">
<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">
<p class="serif" style="font-size:300px;color:{fg};letter-spacing:-0.045em;margin-top:-40px">sundew</p></div></body>"""


def highlight(p):
    bg = C[p.get("bg", "ink")]
    fg = C["bone"] if p.get("bg", "ink") in ("ink", "bronze", "cherry") else C["ink"]
    return f"""<body style="background:{bg};width:1080px;height:1920px">
<div style="position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center">
<p style="font:400 150px 'IS';color:{C['glow'] if p.get('bg','ink')=='ink' else fg}">&#10022;</p>
<p class="serif" style="font-size:200px;color:{fg};margin-top:10px"><em>{p['word']}</em></p></div></body>"""


KINDS = {"photo": photo, "type": typ, "menu": menu, "note": note, "avatar": avatar, "highlight": highlight, "reel": photo, "end": typ}
SIZES = {"avatar": (1080, 1080), "highlight": (1080, 1920), "reel": (1080, 1920), "end": (1080, 1920)}


async def render(specs):
    os.makedirs("/tmp/ig/html", exist_ok=True)
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--allow-file-access-from-files"])
        for s in specs:
            kind = s["kind"]
            w, h = SIZES.get(kind, (1080, 1350))
            page = await b.new_page(viewport={"width": w, "height": h})
            html = f"<!doctype html><html><head><meta charset=utf-8><style>{BASE}</style></head>{KINDS[kind](s)}</html>"
            if kind in SIZES:
                html = html.replace("html, body { width: 1080px; height: 1350px;", f"html, body {{ width: {w}px; height: {h}px;")
            path = f"/tmp/ig/html/{s['out'].replace('/', '_')}.html"
            open(path, "w").write(html)
            await page.goto("file://" + path)
            await page.evaluate("document.fonts.ready")
            await page.wait_for_timeout(250)
            out = os.path.join(OUT, s["out"])
            os.makedirs(os.path.dirname(out), exist_ok=True)
            await page.screenshot(path=out, type="jpeg", quality=92)
            await page.close()
            print("rendered", s["out"])
        await b.close()


if __name__ == "__main__":
    asyncio.run(render(json.load(open(sys.argv[1]))))
