"""Builds the Sundew site's HTML pages from shared pieces.

Run from the repository root:  python3 scripts/build.py
Edit the text here, run it, and commit the generated .html files.
"""
import json
from html import escape

INSTAGRAM = "https://www.instagram.com/sundewdallas/"
PHONE = "(972) 677-9076"
PHONE_TEL = "+19726779076"
SMS = "sms:+19726779076"
SITE = "https://www.sundewgroup.com"
V = "v=20"  # bump to bust caches when css/js change
PUBLIC = ["index.html", "spray-tans.html", "bridal-events.html", "sundew-private.html", "partners.html", "terms.html", "waiver-of-liability.html"]

NAV = [("/spray-tans", "The tan"), ("/bridal-events", "Brides &amp; groups"),
       ("/sundew-private", "Private"), ("/partners", "Partners")]

IG_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">'
           '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/>'
           '<circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none"/></svg>')
ARROW = '<span class="arr" aria-hidden="true">&rarr;</span>'

DESC = "Sundew is private airbrush tanning in Dallas. Custom spray tans mixed for your skin and done in your home, hotel or bridal suite. Book online in two minutes."

LD = {
    "@context": "https://schema.org", "@type": "HealthAndBeautyBusiness", "name": "Sundew",
    "description": DESC, "url": SITE + "/", "telephone": "+1-972-677-9076", "email": "hello@sundewgroup.com",
    "image": SITE + "/img/v2/og.jpg", "priceRange": "$150–$495",
    "areaServed": ["Highland Park", "University Park", "Turtle Creek", "Uptown Dallas", "Preston Hollow", "Dallas, TX"],
    "openingHoursSpecification": [{"@type": "OpeningHoursSpecification",
                                   "dayOfWeek": ["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
                                   "opens": "09:00", "closes": "19:00"}],
    "sameAs": [INSTAGRAM],
}


def img(name, alt, cls="", eager=False, sizes="(max-width: 760px) 100vw, 50vw"):
    load = 'fetchpriority="high"' if eager else 'loading="lazy" decoding="async"'
    return (f'<img class="{cls}" src="/img/v2/{name}.webp" srcset="/img/v2/{name}-s.webp 800w, /img/v2/{name}.webp 1600w" '
            f'sizes="{sizes}" alt="{escape(alt)}" {load}>')


def page(path, title, description, body, current=None, robots=None, extra_head="", cta_bar=True):
    robots = robots or ("index, follow" if path in PUBLIC else "noindex, nofollow")
    url = SITE + ("/" if path == "index.html" else "/" + path[:-5])
    nav = "".join(
        f'<a href="{href}"{" aria-current=\"page\"" if href == current else ""}>{label}</a>' for href, label in NAV)
    bar = f"""<div class="cta-bar"><a class="btn btn-ink" href="/book">Book a tan</a><a class="btn btn-line" href="{SMS}">Text us</a></div>""" if cta_bar else ""
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{escape(title)}</title>
<meta name="description" content="{escape(description)}">
<meta name="robots" content="{robots}">
<meta name="theme-color" content="#f4eee6">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:title" content="{escape(title)}">
<meta property="og:description" content="{escape(description)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/img/v2/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&family=Instrument+Serif:ital@0;1&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/site.css?{V}">
<script>document.documentElement.classList.add("js")</script>
{extra_head}</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="bar">
    <a class="logo" href="/" aria-label="Sundew home">sundew</a>
    <nav class="nav" id="nav" aria-label="Main">{nav}<a class="nav-book" href="/book">Book a tan</a></nav>
    <a class="btn btn-ink btn-sm book" href="/book">Book</a>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="nav" aria-label="Menu"><span></span><span></span></button>
  </div>
</header>
<main id="main">
{body}
</main>
<footer class="site-footer">
  <div class="wrap">
    <p class="foot-mark">sundew</p>
    <div class="foot-cols">
      <div><h2>Visit</h2><a href="/book">Book a tan</a><a href="/spray-tans">The tan</a><a href="/bridal-events">Brides &amp; groups</a><a href="/sundew-private">Sundew Private</a><a href="/partners">Partners</a></div>
      <div><h2>Say hi</h2><a href="tel:{PHONE_TEL}">{PHONE}</a><a href="mailto:hello@sundewgroup.com">hello@sundewgroup.com</a><a href="mailto:business@sundewgroup.com">business@sundewgroup.com</a><a href="{INSTAGRAM}">@sundewdallas</a></div>
      <div><h2>Fine print</h2><a href="/account">My account</a><a href="/terms">Terms</a><a href="/waiver-of-liability">Waiver</a></div>
    </div>
    <p class="foot-note">Private airbrush tanning in Highland Park, Turtle Creek and select Dallas neighborhoods. By appointment, Tuesday to Saturday, 9 to 7. &copy; Sundew <span id="year">2026</span></p>
  </div>
</footer>
{bar}
<script src="/js/config.js?{V}"></script>
<script src="/js/site.js?{V}"></script>
</body>
</html>
"""
    with open(path, "w") as f:
        f.write(html)
    print("wrote", path)


# ---------- sections ----------

STICKER = """<svg class="sticker" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="ring" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0"/></defs>
<circle cx="60" cy="60" r="58"/><text><textPath href="#ring" textLength="272" lengthAdjust="spacing">as seen backstage &#183; new york swim week &#183;</textPath></text><text class="star" x="60" y="70" text-anchor="middle">&#10022;</text></svg>"""


def home_hero():
    return f"""<section class="hero">
  <div class="hero-copy">
    <p class="eyebrow">Private airbrush tanning &middot; Dallas</p>
    <h1>You forgot<br> your tan. <em>We brought it.</em></h1>
    <p class="lede">Custom airbrush tans, mixed for your skin and done in your home, hotel or bridal suite. Book in two minutes. Pay after.</p>
    <div class="actions"><a class="btn btn-ink" href="/book">Book a tan</a><a class="btn btn-line" href="#menu">See the menu</a></div>
  </div>
  <div class="hero-media">{img("cowboy", "A client laughing in a cowboy hat at a pool table, golden and glowing", eager=True)}{STICKER}</div>
</section>"""


PLACES = ["Highland Park", "Turtle Creek", "Uptown", "Preston Hollow", "University Park", "your living room", "the bridal suite", "Hotel Swexan"]


def ticker():
    row = "".join(f"<span>{p}</span><i>&#10022;</i>" for p in PLACES)
    return f"""<div class="ticker" aria-label="Where we tan: {', '.join(PLACES)}"><div class="track" aria-hidden="true">{row}{row}</div></div>"""


def how():
    steps = [
        ("tote", "A green Sundew tote that reads hot girls get checked, with Sundew slippers", "Book in two minutes",
         "Pick your tan, a day and a time. Save a card; nothing is charged until after."),
        ("tent", "The Sundew tanning tent set up in a hotel room, a white robe hanging inside", "We bring the whole spa",
         "Tent, robe, slippers and your solution, mixed on the spot. Set up in minutes, gone without a trace."),
        ("dress", "A woman in a white dress against an ivy wall, with a natural, even tan", "Sleep on it",
         "Rinse in the morning and wake up golden. No streaks, no orange, no one has to know."),
    ]
    cards = "".join(
        f'<li class="step reveal"><div class="frame">{img(n, a, sizes="(max-width: 760px) 100vw, 33vw")}</div>'
        f'<p class="num">0{i}</p><h3>{h}</h3><p>{p}</p></li>'
        for i, (n, a, h, p) in enumerate(steps, 1))
    return f"""<section class="how" id="how">
  <div class="wrap">
    <h2 class="section-title reveal">Three steps. <em>Zero</em> salons.</h2>
    <ol class="steps-grid">{cards}</ol>
  </div>
</section>"""


MENU = [
    ("The Signature", "A custom airbrush tan at your door, mixed for your skin and how dark you actually want to go.", "$150", "Book", "/book"),
    ("The Bride", "Your trial tan three weeks out and your wedding tan two days before. One formula, locked in.", "$275", "Book", "/book"),
    ("The Party", "Bridal parties, bachelorettes and girls&rsquo; nights, tanned back to back in the suite.", "$150 a person", "Plan it", "/bridal-events#contact"),
    ("Sundew Private", "Four tans a month for everyone under your roof. Twenty households, cancel anytime.", "$495 a month", "Apply", "/sundew-private#contact"),
]


def menu(title='The menu <em>(short, on purpose)</em>', note=True):
    rows = "".join(
        f'<li class="item reveal"><div class="item-head"><h3>{n}</h3><p class="price">{pr}</p></div>'
        f'<p class="desc">{d}</p><a class="item-cta" href="{href}">{cta} {ARROW}</a></li>'
        for n, d, pr, cta, href in MENU)
    foot = '<p class="menu-note reveal">Nothing is charged when you book. Your card is charged after your appointment, and you can cancel free up to 12 hours before.</p>' if note else ""
    return f"""<section class="menu" id="menu">
  <div class="wrap">
    <h2 class="section-title reveal">{title}</h2>
    <ul class="items">{rows}</ul>
    {foot}
  </div>
</section>"""


def girls():
    return f"""<section class="feature">
  <div class="feature-media reveal">{img("girls", "Two friends in white robes laughing with glasses of wine before their tans")}</div>
  <div class="feature-copy reveal">
    <p class="eyebrow">Bring the girls</p>
    <h2>Four tans. One living room. <em>Everyone leaves golden.</em></h2>
    <p>Bachelorettes, birthdays, wedding weekends and girls&rsquo; nights. Pour the wine; we&rsquo;ll set up the tent and tan everyone back to back.</p>
    <a class="btn btn-ink" href="/bridal-events">Plan a group tan</a>
  </div>
</section>"""


PLACES_GALLERY = [
    ("street", "Crossing a Tribeca street in a fringe skirt during New York Fashion Week", "New York, fashion week"),
    ("tribeca", "Leaning in a Tribeca doorway in sunglasses", "Tribeca"),
    ("zine", "The Sundew zine on a marble table: you forgot your tan, we brought it", "Hotel Swexan"),
    ("sign", "A striped Tan Station sign sponsored by Sundew, tied with a green bow", "The tan station"),
    ("suite", "A guest in a pink robe beside the Sundew tent at a hotel pop-up", "Suite service"),
    ("slippers", "Feet in white Sundew slippers on a hotel carpet", "House calls"),
    ("pool", "Lining up a shot at the pool table in a cowboy hat", "Off duty"),
]


def places():
    cards = "".join(
        f'<figure class="place">{img(n, a, sizes="(max-width: 760px) 75vw, 28vw")}<figcaption>{c}</figcaption></figure>'
        for n, a, c in PLACES_GALLERY)
    return f"""<section class="places">
  <div class="wrap places-head">
    <h2 class="section-title reveal">This tan has <em>been places.</em></h2>
    <p class="reveal">From runway week in New York to a suite at Hotel Swexan. Swipe through.</p>
  </div>
  <div class="strip" tabindex="0" aria-label="Photos of Sundew around the world">{cards}</div>
</section>"""


def mixed():
    return f"""<section class="feature flip">
  <div class="feature-media reveal">{img("bottle", "A bottle of Sundew tanning solution and the airbrush on a marble counter")}</div>
  <div class="feature-copy reveal">
    <p class="eyebrow">Custom, down to the shade</p>
    <h2>Mixed for you. <em>Never off the shelf.</em></h2>
    <p>Every tan is mixed on the spot for your skin tone, your plans and how dark you actually want to go. We keep your formula on file, so next time starts where this one left off.</p>
    <a class="link" href="/spray-tans">How a Sundew tan works {ARROW}</a>
  </div>
</section>"""


NOTES = [
    ("Before", "Exfoliate 24 to 48 hours out. Shave or wax at least a day before. Nails and facials go before your tan, not after."),
    ("Day of", "Clean skin only: no lotion, deodorant, perfume or makeup. Have something loose and dark to change into."),
    ("After", "Rinse after 2 to 8 hours, depending on your solution. Most people tan in the evening and shower in the morning."),
    ("Make it last", "Moisturize daily with something fragrance-free. Skip oils, scrubs and long, steamy showers."),
    ("Timing", "Book one to two days before an event. Brides: trial three weeks out, the real thing two days before."),
]


def notes():
    cards = "".join(f'<li class="note"><p class="num">Tan note 0{i}</p><h3>{h}</h3><p>{p}</p></li>'
                    for i, (h, p) in enumerate(NOTES, 1))
    return f"""<section class="notes" id="notes">
  <div class="wrap">
    <h2 class="section-title reveal">Tan notes</h2>
    <ul class="note-row" tabindex="0" aria-label="Prep and aftercare notes">{cards}</ul>
  </div>
</section>"""


FAQS = [
    ("Where does the tan happen?", "<p>Wherever you are: your home, your hotel or the bridal suite. We bring the tent, robe and slippers and leave the room exactly as we found it. We currently serve Highland Park, Turtle Creek and select Dallas neighborhoods.</p>"),
    ("What do I wear?", "<p>Whatever you&rsquo;re comfortable in. Most people go nude or wear a disposable thong, which we bring. Men must wear undergarments.</p>"),
    ("Will I look orange?", "<p>No. Your solution is mixed for your skin tone and how deep you want to go, and it develops into a natural, even colour.</p>"),
    ("How long does it last?", "<p>About a week, longer if you moisturize daily and skip oils and long hot showers.</p>"),
    ("When am I charged?", "<p>After your appointment. Saving a card holds your spot; cancel or move it yourself up to 12 hours ahead at no charge. Inside 12 hours, or if we can&rsquo;t reach you when we arrive, there is a $40 late-cancellation fee.</p>"),
    ("Can you do a whole group?", '<p>Yes, bridal parties, bachelorettes, birthdays and brand events, tanned back to back. <a href="/bridal-events#contact">Tell us the date and headcount</a> and we&rsquo;ll reply within 24 hours.</p>'),
]


def faqs():
    items = "".join(f'<details class="faq"><summary>{q}</summary><div class="answer">{a}</div></details>' for q, a in FAQS)
    return f"""<section class="faqs" id="faq">
  <div class="wrap faq-grid">
    <h2 class="section-title reveal">Good <em>questions.</em></h2>
    <div>{items}</div>
  </div>
</section>"""


def contact(title="Planning something bigger?", text="Bridal parties, events, partnerships and press. Tell us the date, the place and roughly how many people, and we&rsquo;ll reply within 24 hours.", selected=None):
    topics = ["Bridal", "Event or group", "Sundew Private", "Partnership", "Press", "Something else"]
    options = "".join(f"<option{' selected' if t == selected else ''}>{t}</option>" for t in topics)
    return f"""<section class="contact" id="contact">
  <div class="wrap grid">
    <div class="intro">
      <h2 class="section-title">{title}</h2>
      <p>{text}</p>
      <p>Rather talk? Call or text <a href="tel:{PHONE_TEL}">{PHONE}</a>, or email <a href="mailto:business@sundewgroup.com">business@sundewgroup.com</a>.</p>
    </div>
    <form class="form" id="inquiry" novalidate>
      <div class="row">
        <label>First name<input name="first" autocomplete="given-name" required></label>
        <label>Last name<input name="last" autocomplete="family-name" required></label>
      </div>
      <div class="row">
        <label>Email<input name="email" type="email" autocomplete="email" required></label>
        <label>Phone <small>(optional)</small><input name="phone" type="tel" autocomplete="tel"></label>
      </div>
      <div class="row">
        <label>What&rsquo;s it for?<select name="topic" id="f-topic" required><option value="">Choose one</option>{options}</select></label>
        <label>Date <small>(optional)</small><input name="date" type="date"></label>
      </div>
      <label>Tell us more<textarea name="message" required placeholder="Where, when and how many people"></textarea></label>
      <label hidden>Company<input name="company" tabindex="-1" autocomplete="off"></label>
      <button class="btn btn-ink" type="submit">Send</button>
      <p class="status" role="status" aria-live="polite"></p>
    </form>
  </div>
</section>"""


def closer(line='Your glow, <em>on call.</em>'):
    return f"""<section class="closer">
  <div class="wrap">
    <h2>{line}</h2>
    <div class="actions"><a class="btn btn-bone" href="/book">Book a tan</a><a class="btn btn-line-light" href="{SMS}">Text {PHONE}</a></div>
  </div>
</section>"""


def page_hero(eyebrow, title, lede, image, alt, actions):
    return f"""<section class="hero sub">
  <div class="hero-copy">
    <p class="eyebrow">{eyebrow}</p>
    <h1>{title}</h1>
    <p class="lede">{lede}</p>
    <div class="actions">{actions}</div>
  </div>
  <div class="hero-media">{img(image, alt, eager=True)}</div>
</section>"""


def steps(title, items, intro=None):
    lis = "".join(f'<li class="reveal"><span class="num">0{i}</span><p>{x}</p></li>' for i, x in enumerate(items, 1))
    p = f'<p class="intro reveal">{intro}</p>' if intro else ""
    return f"""<section class="timeline">
  <div class="wrap narrow">
    <h2 class="section-title reveal">{title}</h2>{p}
    <ol class="tl">{lis}</ol>
  </div>
</section>"""


def prose(title, paras, tone=""):
    ps = "".join(f"<p>{x}</p>" for x in paras)
    return f"""<section class="prose {tone}">
  <div class="wrap narrow reveal">
    <h2 class="section-title">{title}</h2>{ps}
  </div>
</section>"""


def offer_cards(items):
    cards = "".join(f'<li class="offer reveal"><p class="price">{pr}</p><h3>{h}</h3><p>{d}</p></li>' for h, pr, d in items)
    return f'<section class="offers"><div class="wrap"><ul class="offer-grid">{cards}</ul></div></section>'


def legal(title, inner):
    return f"""<section class="legal-head"><div class="wrap narrow"><h1>{title}</h1></div></section>
<section class="legal"><div class="wrap narrow">{inner}</div></section>"""


# ---------- pages ----------

page("index.html", "Sundew — private airbrush tanning in Dallas", DESC,
     "\n".join([home_hero(), ticker(), how(), menu(), girls(), places(), mixed(), notes(), faqs(), contact(), closer()]),
     extra_head=f'<script type="application/ld+json">{json.dumps(LD)}</script>\n')

page("spray-tans.html", "The Signature tan — Sundew", "The Sundew Signature: a custom airbrush spray tan in your home, hotel or suite in Dallas. $150, charged after your appointment.",
     "\n".join([
         page_hero("The Signature &middot; $150", "One tan. <em>Mixed for you.</em>",
                   "A custom airbrush tan at your door, Tuesday to Saturday. About twenty minutes in the tent, and you sleep on the rest.",
                   "tent", "The Sundew tanning tent set up in a hotel room with a white robe inside",
                   f'<a class="btn btn-ink" href="/book">Book the Signature</a><a class="btn btn-line" href="#notes">Prep notes</a>'),
         steps("What actually happens", [
             "We arrive with the tent, the airbrush, a robe, slippers and your solution.",
             "We mix your shade on the spot: your skin, your plans and how dark you actually want to go.",
             "Twenty minutes in the tent. You rinse after 2 to 8 hours depending on your solution; most people tan in the evening and shower in the morning.",
             "Nothing is charged when you book. Your card is charged after your appointment is done.",
         ]),
         mixed(), notes(), menu(title="Everything <em>else</em>", note=True), faqs(), closer()]),
     current="/spray-tans")

page("bridal-events.html", "Brides & groups — Sundew", "Bridal and group spray tans in Dallas: trial and wedding tan for $275, and in-suite tanning for the whole bridal party at $150 a person.",
     "\n".join([
         page_hero("Brides &amp; groups", "Golden for the <em>whole group chat.</em>",
                   "Trial tans, wedding tans and the entire bridal party, tanned back to back in the suite. Everyone in the same light, mixed by the same hands.",
                   "suite", "A guest in a pink robe beside the Sundew tent in a hotel suite",
                   f'<a class="btn btn-ink" href="#contact">Plan your date</a><a class="btn btn-line" href="/book">Book a trial</a>'),
         offer_cards([
             ("The Bride", "$275", "Your trial tan three weeks out and your wedding tan two days before, with the formula locked to your file."),
             ("The Party", "$150 a person", "The bridal party, tanned in the suite the same evening as the bride."),
             ("Events &amp; groups", "Quote", "Bachelorettes, birthdays, shoots and brand events. Tell us the date and headcount."),
         ]),
         steps("The bride&rsquo;s timeline", [
             "<strong>Three weeks out:</strong> your trial tan. We mix your shade, you live with it for a week and tell us what to change.",
             "<strong>Two weeks out:</strong> we lock the formula to your file. Nothing is improvised on the day.",
             "<strong>Two days before:</strong> your wedding tan, at home or in your suite, with the bridal party if you want them in it.",
             "<strong>The morning of:</strong> nothing. It&rsquo;s done, it&rsquo;s settled, and it won&rsquo;t transfer onto the dress.",
         ]),
         prose("Why two days before, <em>not one</em>", ["A tan needs about eight hours to develop and a full day to settle into its true colour. Tanned the night before, you&rsquo;re rinsing on the one morning you least want to, and the colour is at its most fragile when the dress goes on. Two days out, you wake up on the day already finished."], tone="sand"),
         girls(),
         contact(title="Tell us about <em>the day.</em>", text="The date, the place and how many of you. We&rsquo;ll reply within 24 hours with a plan and a price.", selected="Bridal"),
     ]), current="/bridal-events")

page("sundew-private.html", "Sundew Private — Sundew", "Sundew Private: four custom airbrush tans a month for your household, $495 a month, cancel anytime. Limited to twenty households.",
     "\n".join([
         page_hero("Sundew Private &middot; $495 a month", "Your tan, <em>on retainer.</em>",
                   "Four tans a month for everyone under your roof, on a standing evening that&rsquo;s always yours. Twenty households, cancel anytime.",
                   "floral", "A woman with a soft, natural tan in a floral silk shirt",
                   f'<a class="btn btn-ink" href="#contact">Apply</a><a class="btn btn-line" href="#included">What&rsquo;s included</a>'),
         offer_cards([
             ("Save $105 a month", "4 tans", "The same four tans booked one at a time cost $600."),
             ("The whole household", "Shared", "Your partner, your teens before formal, your houseguests. One membership."),
             ("Twenty households", "Only", "We keep it small so your evening is always there."),
         ]),
         '<div id="included"></div>' + steps("What&rsquo;s included", [
             "Four tans a month, for you or anyone living under your roof. Unused tans don&rsquo;t roll over.",
             "First pick of Tuesday to Saturday times, before they open to anyone else.",
             "Your formula on file, so every visit starts where the last one left off.",
             "Cancel anytime. No contract, no fee, no notice period.",
         ]),
         prose("Who it&rsquo;s <em>for</em>", ["People who are tanned year-round, not just for one event: on camera, in front of clients, travelling often or simply used to looking a certain way. If you tan once a season, book singles. If you tan most weeks, this pays for itself.",
                                              "Apply below. We&rsquo;ll call to set your standing evening and take the first month. Move or skip any tan with twelve hours&rsquo; notice."], tone="sand"),
         contact(title="Apply for <em>Private.</em>", text="Tell us a little about your household and the evenings that suit you. We&rsquo;ll call within 24 hours.", selected="Sundew Private"),
     ]), current="/sundew-private")

page("partners.html", "Partners — Sundew", "Partner with Sundew: in-building tan nights for residential communities, in-suite tanning for hotel guests, and group tanning for planners and brands in Dallas.",
     "\n".join([
         page_hero("For hotels, residences &amp; planners", "An amenity people <em>actually book.</em>",
                   "In-suite tanning for hotel guests, tan nights for residents, and the whole group for planners and brands. We bring everything; you don&rsquo;t manage a thing.",
                   "sign", "A Tan Station sign sponsored by Sundew, with a green ribbon",
                   f'<a class="btn btn-ink" href="#contact">Become a partner</a>'),
         offer_cards([
             ("Residences", "Tan nights", "A resident amenity that comes to the building, at a resident rate, booked through a private link."),
             ("Hotels", "In-suite", "Airbrush tans for guests and bridal parties, booked through your concierge or ours."),
             ("Planners &amp; brands", "Groups", "Wedding parties, shoots, runway and events. One point of contact for everyone."),
         ]),
         steps("How it works", [
             "You pick the evening. We bring the tent, the airbrush and the solution and set up wherever suits: a treatment room, a spare suite, a quiet corner of the amenity floor.",
             "Residents or guests book through a private page we build for your property. The evening is yours alone.",
             "You don&rsquo;t manage anything. We arrive, run the evening and leave the space exactly as we found it.",
         ]),
         prose("What we <em>need</em>", ["A room with a bathroom nearby, a power outlet and a way to tell people it&rsquo;s happening. That&rsquo;s the whole list."], tone="sand"),
         contact(title="Let&rsquo;s <em>talk.</em>", text="Tell us the property, the night you have in mind and roughly how many people. We&rsquo;ll reply within 24 hours with a proposal.", selected="Partnership"),
     ]), current="/partners")

page("terms.html", "Terms & Conditions — Sundew", "Sundew's terms and conditions for booking a spray tan.", legal("Terms &amp; conditions", """
<p>Please read carefully. These policies protect both your experience and our standards. By booking a service with Sundew, you agree to the following.</p>
<h2>Scheduling and cancellations</h2>
<ul>
<li>All services are by private appointment only.</li>
<li>Cancellations and changes must be made at least 12 hours before your appointment. You can do both yourself from the link in your confirmation email.</li>
<li>Nothing is charged when you book. Your card is charged after your appointment is complete. If you cancel inside the 12-hour window, or we arrive and cannot reach you, a $40 late-cancellation fee applies.</li>
</ul>
<h2>Session prep</h2>
<p>You are expected to follow Sundew&rsquo;s prep instructions before your appointment. Improper prep (such as lotion, deodorant, or shaving too close to the appointment) can affect your results. All services are final and non-refundable once rendered.</p>
<h2>Results</h2>
<p>Every skin type reacts differently. Results may vary based on skin condition, medications, hormones, and aftercare. We do not guarantee identical outcomes across clients.</p>
<h2>Environment and setup</h2>
<ul>
<li>As a mobile service, Sundew requires a clean, safe, well-lit space with enough room to set up a tanning tent.</li>
<li>Please ensure surfaces are protected if needed. Sundew is not liable for any cosmetic transfer or damage to furniture, walls, flooring, bedding, or clothing.</li>
</ul>
<h2>Late arrivals</h2>
<p>We will wait up to 10 minutes if you are not ready when we arrive. Beyond that, your session may be shortened so the next client is not delayed, or rescheduled with the $40 late-cancellation fee applied.</p>
<h2>Children and pets</h2>
<p>For safety and sanitation, please keep pets and small children away from the tanning setup during your appointment.</p>
<h2>Memberships</h2>
<p>Sundew Private is a monthly membership billed at $495, which covers four tans a month shared across your household. It renews on the same date each month, and you may cancel at any time before your next renewal date with no cancellation fee. Membership is limited to twenty households.</p>
<p>If you have any questions, please contact us before booking. By booking a service with Sundew, you confirm that you have read and agreed to these terms.</p>"""))

page("waiver-of-liability.html", "Waiver of Liability — Sundew", "Sundew's waiver of liability for spray tanning services.", legal("Waiver of liability", """
<p>By booking a Sundew spray tanning service, you acknowledge and agree to the following:</p>
<ul>
<li>You understand that you are voluntarily receiving a cosmetic service using DHA (dihydroxyacetone).</li>
<li>You understand that spray tans do not provide UV protection.</li>
<li>You confirm that you have disclosed all relevant medical history, allergies, and skin conditions.</li>
<li>You agree to release Sundew and its artists from responsibility for any allergic reaction, uneven development, staining, or fading due to skin type, prep, or product use.</li>
<li>You agree that Sundew is not liable for any damage to clothing, carpet, walls, bedding, or furnishings that may occur during or after the service.</li>
<li>You accept all risks associated with spray tanning in a home or mobile setting.</li>
<li>You agree to follow all prep and aftercare instructions to the best of your ability.</li>
</ul>
<p>By proceeding with a booking, you accept these terms and agree to release liability. If you have any questions, please contact us before booking.</p>"""))

page("404.html", "Page not found — Sundew", DESC, legal("This page <em>went tanning.</em>",
     '<p>It isn&rsquo;t here. <a href="/">Head home</a> or <a href="/book">book a tan</a> instead.</p>'))

APP_JS = '<script type="module" src="/js/app.js?v=4"></script>'

page("book.html", "Book — Sundew", "Book a private airbrush spray tan with Sundew.", """<section class="app-page"><div class="wrap"><div class="col" data-app="book">
<p class="eyebrow">Book a tan</p>
<h1>Let&rsquo;s get you <em>golden.</em></h1>
<p class="lead">Choose your tan, then a day and a time. You&rsquo;ll save a card to hold your spot; nothing is charged until after your appointment.</p>
<h2 class="step-title">Choose your tan</h2>
<div class="choices" id="step-service"><p class="hint">Loading…</p></div>
<div id="step-date"></div>
<div id="step-time"></div>
<div id="step-finish"></div>
</div></div></section>""" + APP_JS, cta_bar=False)

page("event.html", "Book — Sundew", "Book your spot with Sundew.", """<section class="app-page"><div class="wrap"><div class="col" data-app="event">
<div id="event-head"><p class="hint">Loading…</p></div>
<div id="step-time"></div>
<div id="step-finish"></div>
</div></div></section>""" + APP_JS, cta_bar=False)

page("admin.html", "Admin — Sundew", "Sundew admin.", """<section class="app-page admin-page"><div class="wrap"><div class="col" data-admin>
<h1>Sundew admin</h1>
<div id="admin-body"><p class="hint">Loading…</p></div>
</div></div></section><script type="module" src="/js/admin.js?v=2"></script>""", cta_bar=False)

page("account.html", "My account — Sundew", "Your Sundew appointments, custom shade and saved card.", """<section class="app-page"><div class="wrap"><div class="col" data-app="account">
<h1>My account</h1>
<div id="account-body"><p class="hint">Loading…</p></div>
</div></div></section>""" + APP_JS, cta_bar=False)

with open("sitemap.xml", "w") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for p in PUBLIC:
        f.write(f"  <url><loc>{SITE}{'/' if p == 'index.html' else '/' + p[:-5]}</loc></url>\n")
    f.write("</urlset>\n")
print("wrote sitemap.xml")
