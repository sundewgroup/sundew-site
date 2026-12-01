"""Builds the Sundew site's HTML pages from shared pieces.

Run from the repository root:  python3 scripts/build.py
Edit the text here, run it, and commit the generated .html files.
"""
from html import escape

ACUITY = "https://app.acuityscheduling.com/schedule.php?owner=35236553"
ACUITY_SIGNATURE = ACUITY + "&appointmentType=76110284"
INSTAGRAM = "https://www.instagram.com/sundewdallas/"
PHONE = "(972) 677-9076"
PHONE_TEL = "+19726779076"
HERO = "/img/hero.jpg"
SITE = "https://www.sundewgroup.com"
PUBLIC = ["index.html", "spray-tans.html", "bridal-events.html", "sundew-private.html", "partners.html", "terms.html", "waiver-of-liability.html"]

NAV = [("/spray-tans", "Spray Tans"), ("/bridal-events", "Bridal & Events"),
       ("/sundew-private", "Sundew Private"), ("/partners", "Partners")]

IG_ICON = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">'
           '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/>'
           '<circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none"/></svg>')


def page(path, title, description, body, current=None, robots=None):
    robots = robots or ("index, follow" if path in PUBLIC else "noindex, nofollow")
    url = SITE + ("/" if path == "index.html" else "/" + path[:-5])
    nav = "".join(
        f'<a href="{href}"{" aria-current=\"page\"" if href == current else ""}>{escape(label)}</a>'
        for href, label in NAV)
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title>
<meta name="description" content="{escape(description)}">
<meta name="robots" content="{robots}">
<link rel="canonical" href="{url}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital@0;1&family=PT+Serif:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/site.css?v=7">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="bar">
    <a class="logo" href="/">SUNDEW</a>
    <nav class="nav" aria-label="Main">{nav}</nav>
    <a class="btn book" href="/book">Book Now</a>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-label="Menu"><span></span><span></span></button>
  </div>
</header>
<main id="main">
{body}
</main>
<footer class="site-footer">
  <p>Sundew is currently serving Highland Park, Turtle Creek, and select Dallas neighborhoods. All sessions are offered by private appointment only.</p>
  <p class="reach">Call or text <a href="tel:{PHONE_TEL}">{PHONE}</a> &middot; <a href="mailto:hello@sundewgroup.com">hello@sundewgroup.com</a></p>
  <p>&copy; Sundew <span id="year">2026</span> &middot; <a href="/terms">Terms &amp; Conditions</a> &middot; <a href="/waiver-of-liability">Waiver of Liability</a> &middot; <a href="/account">My account</a></p>
  <a class="ig" href="{INSTAGRAM}" aria-label="Sundew on Instagram">{IG_ICON}</a>
</footer>
<script src="/js/config.js?v=7"></script>
<script src="/js/site.js?v=7"></script>
</body>
</html>
"""
    with open(path, "w") as f:
        f.write(html)
    print("wrote", path)


# ---------- shared sections ----------

def hero():
    return f"""<section class="photo hero" style="background-image:url('{HERO}');--shade:.19;background-position:50% 40%">
  <h1>Because luxury should never fade.</h1>
  <p>As seen at New York Swim Week &middot; By private appointment</p>
</section>"""


def signature():
    return f"""<section class="photo items" style="background-image:url('/img/signature.jpg');--shade:.71">
  <div class="wrap">
    <div class="single">
      <h2>The Sundew Signature</h2>
      <p>$150 - Our custom airbrush spray tan offered in the comfort of your very own home.</p>
      <p><strong>Includes</strong>:<br>&bull; One Custom Airbrush Spray Tan.</p>
    </div>
    <p class="action"><a class="btn" href="/book">Book Now</a></p>
  </div>
</section>"""


def cols(title, items, button, href, photo=None, shade=".64", light=False):
    cards = "".join(f"<div><h2>{h}</h2><p>{p}</p></div>" for h, p in items)
    if light:
        open_tag = '<section class="items on-light">'
    else:
        open_tag = f'<section class="photo items" style="background-image:url(\'{photo}\');--shade:{shade}">'
    return f"""{open_tag}
  <div class="wrap">
    <p class="title">{title}</p>
    <div class="cols">{cards}</div>
    <p class="action"><a class="btn" href="{href}">{button}</a></p>
  </div>
</section>"""


def bridal():
    return cols("Bridal &amp; Events", [
        ("Bridal, $275", "Your trial tan and your wedding tan, custom-mixed to photograph beautifully. Book your trial at least three weeks before the day."),
        ("Wedding weekends", "In-suite tanning for the whole bridal party at your hotel, two days before the ceremony. $150 a person."),
        ("Events and groups", "Bachelorettes, girls&rsquo; nights, shoots and brand events. Tell us the date and headcount for a quote."),
    ], "Inquire", "/?topic=Bridal#contact", photo="/img/bridal.jpg", shade=".63")


def private():
    return cols("Sundew Private: your tan on retainer", [
        ("$495 a month, cancel anytime", "Four tans a month. The same four booked one at a time cost $600, so you save $105 every month, and we come to you every time."),
        ("Everyone under your roof", "Your partner, your teenagers before a formal, your houseguests. One membership covers the household."),
        ("Twenty households only", "We keep it small so your slot is always there. Apply below and we will call you to set your standing evening."),
    ], "Apply for a membership", "/?topic=Sundew+Private#contact", photo="/img/private.jpg", shade=".64")


def partners():
    return cols("Partner with Sundew", [
        ("Residential communities", "A resident amenity that comes to the door. Weekly in-building tan nights at a resident rate, with nothing for your team to manage."),
        ("Hotels", "In-suite airbrush tanning for your guests, booked through your concierge or directly with ours."),
        ("Planners and brands", "Wedding parties, shoots, runway and events. One point of contact for the whole group."),
    ], "Become a partner", "/?topic=Partnership#contact", light=True)


FAQS = [
    ("What is Sundew?", "<p>Sundew is a private, concierge-style sunless tanning company in Dallas, Texas. Every detail is handled with white-glove care and customized to your skin, your schedule, and your standards.</p>"),
    ("Where does my service take place?", "<p>All Sundew sessions are offered by private appointment and take place in your home, hotel, or bridal suite. We bring everything needed for a seamless, mess-free experience. Currently serving Highland Park, Turtle Creek, and select Dallas neighborhoods.</p>"),
    ("How should I prepare for my appointment?", "<ol><li>Exfoliate 24&ndash;48 hours before.</li><li>Shave or wax at least 24 hours in advance.</li><li>Avoid lotion, deodorant, and perfume the day of.</li><li>Wear loose, dark clothing.</li></ol><p><em>Pro tip: schedule nails, facials, or waxing before your tan&mdash;not after.</em></p>"),
    ("What should I wear during the service?", "<p>Whatever makes you feel most comfortable. Most clients go nude or wear a disposable thong.<br><strong>Male clients must wear undergarments.</strong></p>"),
    ("When should I book before an event?", "<p>We recommend booking 1&ndash;2 days before your event.<br>Brides: schedule your trial tan at least 3 weeks before the big day.</p>"),
    ("What skincare should I use after my tan?", "<ol><li>Moisturize daily with fragrance-free lotion.</li><li>Avoid oils, exfoliants, or long steamy showers.</li><li>Use a tan extender to help your glow last even longer.</li></ol>"),
    ("Can you come to hotels or bridal suites?", "<p>Yes. Sundew serves private homes, hotels, and bridal suites across Highland Park, Turtle Creek, and select Dallas neighborhoods.</p>"),
    ("Still have questions?", '<p>Please feel free to contact us using the <a href="/#contact">form below</a>.</p>'),
]


def faqs():
    items = "".join(f'<details class="faq"><summary>{q}</summary><div class="answer">{a}</div></details>' for q, a in FAQS)
    return f"""<section class="faqs">
  <div class="wrap">
    <h2 class="heading">FAQs</h2>
    {items}
  </div>
</section>"""


IG_TILES = [
    ("/img/instagram-1.jpg", INSTAGRAM, "", True),
    ("/img/instagram-2.jpg", INSTAGRAM, "", True),
    ("/img/instagram-3.jpg", "https://www.instagram.com/p/DeR17hnjteR/", "Your tan has officially checked in at @hotelswexan.", False),
    ("/img/instagram-4.jpg", "https://www.instagram.com/p/DdHoD0oFKzC/", "A little color goes a long way", False),
]


def follow():
    tiles = "".join(
        f'<a class="tile{" video" if vid else ""}" href="{href}"><img src="{src}" alt="{escape(alt)}" loading="lazy"></a>'
        for src, href, alt, vid in IG_TILES)
    return f"""<section class="follow"><div class="wrap"><div class="tiles">{tiles}</div></div></section>"""


def contact():
    topics = ["Bridal", "Event or group", "Partnership", "Press", "Something else", "Sundew Private"]
    options = "".join(f"<option>{t}</option>" for t in topics)
    return f"""<section class="contact" id="contact">
  <div class="wrap grid">
    <div class="intro">
      <h2>Tell us what you&rsquo;re planning</h2>
      <p>For bridal, events, partnerships and press. Tell us the date, location and group size, and we&rsquo;ll reply within 24 hours. To book a single tan, use Book Now above.</p>
      <p>Prefer to talk? Call or text <a href="tel:{PHONE_TEL}">{PHONE}</a>, or email <a href="mailto:business@sundewgroup.com">business@sundewgroup.com</a>.</p>
    </div>
    <form class="form" id="inquiry" novalidate>
      <div class="row">
        <label>First Name <small>(required)</small><input name="first" autocomplete="given-name" required></label>
        <label>Last Name <small>(required)</small><input name="last" autocomplete="family-name" required></label>
      </div>
      <label>Email <small>(required)</small><input name="email" type="email" autocomplete="email" required></label>
      <label>Message <small>(required)</small><textarea name="message" required></textarea></label>
      <label>What can we help with? <small>(required)</small>
        <select name="topic" id="f-topic" required><option value="">Select an option</option>{options}</select>
      </label>
      <label>Phone<input name="phone" type="tel" autocomplete="tel"></label>
      <label>Event or wedding date<input name="date" type="date"></label>
      <label hidden>Company<input name="company" tabindex="-1" autocomplete="off"></label>
      <button class="btn btn-dark" type="submit">Send</button>
      <p class="status" role="status" aria-live="polite"></p>
    </form>
  </div>
</section>"""


def text_section(blocks):
    """blocks: list of (heading, [paragraphs]) or (heading, ('steps', [items]))"""
    out = []
    for h, content in blocks:
        out.append(f"<h2>{h}</h2>")
        if isinstance(content, tuple) and content[0] == "steps":
            out.append('<ol class="steps">' + "".join(f"<li>{x}</li>" for x in content[1]) + "</ol>")
        else:
            out.extend(f"<p>{p}</p>" for p in content)
    return f'<section class="text"><div class="wrap"><div class="col">{"".join(out)}</div></div></section>'


DESC = "Sundew is a private, concierge-style airbrush tanning company in Dallas. Custom spray tans in your home, hotel or bridal suite, by private appointment."

# ---------- pages ----------

page("index.html", "SUNDEW", DESC,
     "\n".join([hero(), signature(), bridal(), private(), partners(), faqs(), follow(), contact()]))

page("spray-tans.html", "Spray Tans — SUNDEW", "The Sundew Signature: a custom airbrush spray tan in your own home, $150.",
     "\n".join([signature(), text_section([
         ("What actually happens", ("steps", [
             "We arrive with the tent, the equipment and your solution.",
             "We mix your shade on the spot &mdash; your skin tone, your event, and how dark you actually want to go.",
             "You rinse between 2-8 hours depending on solution type. Most clients book an evening and shower the next morning.",
             "Nothing is charged when you book. Your card is charged after your appointment is complete.",
         ])),
         ("Before you book", ["Shave and exfoliate the night before, not the morning of. Come with clean skin &mdash; no lotion, no deodorant, no makeup. Have something loose and dark to change into. Book a day ahead of an event, and two days ahead if it is being photographed."]),
     ]), faqs()]), current="/spray-tans")

page("bridal-events.html", "Bridal & Events — SUNDEW", "Bridal and event spray tans in Dallas: a trial and wedding tan for $275, and in-suite tanning for the whole bridal party.",
     "\n".join([bridal(), text_section([
         ("The timeline", ("steps", [
             "Three weeks out &mdash; your trial tan. We mix your shade, you live with it for a week, and you tell us what to change.",
             "Two weeks out &mdash; we lock the formula to your file. Nothing is improvised on the day.",
             "Two days before &mdash; your wedding tan, at your home or your hotel suite, with the bridal party if you want them in it.",
             "The morning of &mdash; nothing. It is already done, it has settled, and it will not transfer onto the dress.",
         ])),
         ("Why two days before and not the day before", ["A tan needs eight hours to develop and a full day to settle into its true colour. Tanned the night before, you are rinsing on the morning you least want to be rinsing, and the colour is still at its most fragile when the dress goes on. Two days out, you wake up on the day already finished."]),
         ("For the party", ["We tan the bridal party in the suite, back to back, the same evening as the bride. Everyone photographs in the same light because everyone was mixed by the same person on the same night."]),
     ]), contact()]), current="/bridal-events")

page("sundew-private.html", "Sundew Private — SUNDEW", "Sundew Private: four custom airbrush tans a month for your household, $495 a month, cancel anytime.",
     "\n".join([private(), text_section([
         ("What is included", ("steps", [
             "Four tans a month, for you or anyone living under your roof. Unused tans do not roll over.",
             "Priority booking. Members are offered Tuesday through Saturday slots before they open to anyone else.",
             "Your formula kept on file, so every visit starts where the last one left off instead of starting over.",
             "Cancel anytime. No contract, no cancellation fee, no notice period.",
         ])),
         ("Who it is for", ["People who are tanned year-round rather than for one event &mdash; on camera, in front of clients, travelling often, or simply used to looking a certain way. If you tan once a quarter, book singles; this will not save you money. If you tan most weeks, it will."]),
         ("How it works", ["Apply below. We call you, set your standing evening, and take the first month. Your tans are booked against that evening automatically, and you move or skip any of them with twelve hours&rsquo; notice."]),
     ]), contact()]), current="/sundew-private")

page("partners.html", "Partners — SUNDEW", "Partner with Sundew: in-building tan nights for residential communities, in-suite tanning for hotel guests, and group tanning for planners and brands.",
     "\n".join([partners(), text_section([
         ("How it works", ("steps", [
             "You tell us the evening. We bring the tent, the equipment and the solution, and we set up wherever suits &mdash; a treatment room, a spare suite, a quiet corner of the amenity floor.",
             "Your residents or guests book through a private link we build for your property. The evening is held for you and no one else.",
             "You are not managing anything. We arrive, we run the evening, and we leave the space exactly as we found it.",
         ])),
         ("What we need from you", ["A room with a bathroom nearby, a power outlet, and a way to let your residents or guests know it is happening. That is the whole list."]),
         ("Who we work with", ["Residential buildings with an amenity programme, hotels adding a service for guests and bridal parties, and private clubs. We hold one property per evening, so the calendar fills in advance.",
                               "Tell us the property, the night you have in mind and roughly how many people. We reply within 24 hours with a proposal."]),
     ]), contact().replace('<option>Partnership</option>', '<option selected>Partnership</option>')]), current="/partners")

page("terms.html", "Terms & Conditions — SUNDEW", "Sundew's terms and conditions for booking a spray tan.", """<section class="banner"><h1>Terms &amp; Conditions</h1></section>
<section class="legal"><div class="wrap"><div class="col">
<p>Please read carefully. These policies are designed to protect both your experience and our service standards.</p>
<p>By booking a service with Sundew, you agree to the following:</p>
<h2>Scheduling + Cancellations</h2>
<ul>
<li>All services are by private appointment only.</li>
<li>Cancellations and changes must be made at least 12 hours before your appointment. You can do both yourself from the link in your confirmation email.</li>
<li>Nothing is charged when you book. Your card is charged after your appointment is complete. If you cancel inside the 12-hour window, or we arrive and cannot reach you, a $40 late-cancellation fee applies.</li>
</ul>
<h2>Session Prep</h2>
<p>You are expected to follow Sundew&rsquo;s prep instructions prior to your appointment. Improper prep (such as lotion, deodorant, or shaving too close to the appointment) can affect your results. All services are final and non-refundable once rendered.</p>
<h2>Results Disclaimer</h2>
<p>Every skin type reacts differently. Results may vary based on skin condition, medications, hormones, and aftercare. We do not guarantee identical outcomes across clients.</p>
<h2>Environment &amp; Setup</h2>
<ul>
<li>As a mobile service, Sundew requires a clean, safe, well-lit space with enough room to set up a tanning tent.</li>
<li>Please ensure surfaces are protected if needed. Sundew is not liable for any cosmetic transfer or damage to furniture, walls, flooring, bedding, or clothing.</li>
</ul>
<h2>Late Arrivals</h2>
<p>We will wait up to 10 minutes if you are not ready when we arrive. Beyond that, your session may be shortened so the next client is not delayed, or rescheduled with the $40 late-cancellation fee applied.</p>
<h2>Children &amp; Pets</h2>
<p>For safety and sanitation, please keep pets and small children away from the tanning setup during your appointment.</p>
<h2>Memberships</h2>
<p>Sundew Private is a monthly membership billed at $495, which covers four tans a month shared across your household. It renews on the same date each month, and you may cancel at any time before your next renewal date with no cancellation fee. Membership is limited to twenty households.</p>
<p>If you have any questions, please contact us before booking. Your experience and safety matter to us.</p>
<p>By booking a service with Sundew, you confirm that you have read and agreed to these terms.</p>
</div></div></section>""")

page("waiver-of-liability.html", "Waiver of Liability — SUNDEW", "Sundew's waiver of liability for spray tanning services.", """<section class="banner"><h1>Waiver of Liability</h1></section>
<section class="legal"><div class="wrap"><div class="col">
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
<p>By proceeding with a booking, you accept these terms and agree to release liability.</p>
<p>If you have any questions, please contact us before booking. Your experience and safety matter to us.</p>
</div></div></section>""")

page("404.html", "Page not found — SUNDEW", DESC, """<section class="banner"><h1>Page not found</h1></section>
<section class="legal"><div class="wrap"><div class="col" style="text-align:center"><p>That page doesn&rsquo;t exist. <a href="/">Back to Sundew</a></p></div></div></section>""")

APP_JS = '<script type="module" src="/js/app.js?v=4"></script>'

page("book.html", "Book — SUNDEW", "Book a private airbrush spray tan with Sundew.", """<section class="app-page"><div class="wrap"><div class="col" data-app="book">
<h1>Book your tan</h1>
<p class="lead">Choose your appointment, then a day and time. You'll create your Sundew account and save a card; nothing is charged until after your appointment.</p>
<h2 class="step-title">Choose your appointment</h2>
<div class="choices" id="step-service"><p class="hint">Loading…</p></div>
<div id="step-date"></div>
<div id="step-time"></div>
<div id="step-finish"></div>
</div></div></section>""" + APP_JS)

page("event.html", "Book — SUNDEW", "Book your spot with Sundew.", """<section class="app-page"><div class="wrap"><div class="col" data-app="event">
<div id="event-head"><p class="hint">Loading…</p></div>
<div id="step-time"></div>
<div id="step-finish"></div>
</div></div></section>""" + APP_JS)

page("admin.html", "Admin — SUNDEW", "Sundew admin.", """<section class="app-page admin-page"><div class="wrap"><div class="col" data-admin>
<h1>Sundew admin</h1>
<div id="admin-body"><p class="hint">Loading…</p></div>
</div></div></section><script type="module" src="/js/admin.js?v=2"></script>""")

page("account.html", "My account — SUNDEW", "Your Sundew appointments, custom shade and saved card.", """<section class="app-page"><div class="wrap"><div class="col" data-app="account">
<h1>My account</h1>
<div id="account-body"><p class="hint">Loading…</p></div>
</div></div></section>""" + APP_JS)

with open("sitemap.xml", "w") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for p in PUBLIC:
        f.write(f"  <url><loc>{SITE}{'/' if p == 'index.html' else '/' + p[:-5]}</loc></url>\n")
    f.write("</urlset>\n")
print("wrote sitemap.xml")
