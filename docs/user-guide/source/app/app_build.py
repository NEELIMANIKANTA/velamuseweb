"""Build the Vela Muse APP user guides (one PDF per role + complete) from app_content.py and phone screenshots."""
import html, pathlib, sys
from PIL import Image

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent / 'guide'))
import build as web  # reuse styles, cover, role diagram, journey
from content import ROLES as WEB_ROLES
from app_content import ROLES, START, CHAPTERS

SHOTS, FIGS = HERE / 'shots', HERE / 'figs'
FIGS.mkdir(exist_ok=True)
OUT_HTML = HERE / 'out'
OUT_HTML.mkdir(exist_ok=True)
ORDER = ['client', 'stylist', 'student', 'manager', 'admin']
md = web.md


def phone_fig(name):
    src = SHOTS / f'{name}.png'
    out = FIGS / f'{name}.jpg'
    if not out.exists() or out.stat().st_mtime < src.stat().st_mtime:
        im = Image.open(src).convert('RGB')
        im = im.crop((0, 104, im.width, min(im.height, 2340)))  # drop the phone's status and gesture bars
        im = im.resize((600, round(im.height * 600 / im.width)), Image.LANCZOS)
        im.save(out, quality=84, optimize=True)
    return out.name


CSS = web.CSS + """
.phones { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; margin: 6pt 0 10pt; break-inside: avoid; }
.phones figure { margin: 0; }
.phones img { width: 100%; max-height: none; border: 1px solid #E2D6C6; border-radius: 4mm; display: block; }
.phones figcaption { font-size: 8.3pt; }
"""


def phones(figs):
    if not figs:
        return ''
    cells = ''.join(f'<figure><img src="../figs/{phone_fig(n)}" alt=""><figcaption>{md(c)}</figcaption></figure>' for n, c in figs)
    return f'<div class="phones">{cells}</div>'


def section(title, lead, steps, figs, tips):
    out = [f'<div class="section"><div class="sh"><h3>{html.escape(title)}</h3><p class="lead">{md(lead)}</p>']
    if steps:
        out.append('<ol class="steps">' + ''.join(f'<li>{md(s)}</li>' for s in steps) + '</ol>')
    out.append('</div>')
    out.append(phones(figs))
    if tips:
        out.append('<div class="tips"><b>Good to know</b>' + ''.join(f'<p>{md(t)}</p>' for t in tips) + '</div>')
    out.append('</div>')
    return ''.join(out)


def intro(active=None):
    rows = ''.join(f'<tr class="{"you" if k == active else ""}"><td>{ROLES[k]["name"]}</td><td>{WEB_ROLES[k]["who"]}</td>'
                   f'<td>{" · ".join(ROLES[k]["tabs"])}</td></tr>' for k in ORDER)
    you = ' Your role is highlighted.' if active else ''
    return f"""
<section class="chapter"><div class="chapter-head"><div class="eyebrow">Before you start</div><h2>How Vela Muse works</h2>
<p class="lead">Vela Muse runs a salon group in one place, on the website and in the Android app. Both use the same accounts and the same data.
This guide covers the app; what you see depends on your role.{you}</p></div>
<table class="roles"><tr><th>Role</th><th>Who it is for</th><th>Tabs in the app</th></tr>{rows}</table>
<h3>How the roles connect</h3>
<p>Each arrow is something one role does for another.</p>
{web.role_map(active)}
<div class="keep"><h3>One visit, start to finish</h3><p>The path every visit follows.</p>{web.journey()}{web.AI_NOTE}</div>
</section>
<section style="margin-top:9mm"><div class="chapter-head keep"><div class="eyebrow">Before you start</div><h2>Getting the app</h2></div>
{''.join(section(*s) for s in START)}
</section>"""


def chapter(key):
    r = ROLES[key]
    head = (f'<section class="chapter"><div class="chapter-head"><div class="eyebrow">{r["name"]} · app guide</div><h2>{r["name"]}</h2>'
            f'<p class="lead">{md(r["summary"])}</p><p style="font-size:9.5pt;margin:0"><strong>Your tabs:</strong> {html.escape(" · ".join(r["tabs"]))}</p></div>')
    return head + ''.join(section(*s) for s in CHAPTERS[key]) + '</section>'


FAQ = [('The app says I must agree before signing in.', 'Tick **I agree to the Terms of Service and Privacy Policy** under the password, then tap **Sign In**.'),
       ('I can\'t find a screen from this guide.', 'Screens depend on your role. Open **Profile** and tap **Switch** to change role.'),
       ('Does the AI decide the service?', 'No. The AI makes a suggestion, alerts you to red flags and points out the path that may have the least resistance. The stylist reviews it and always makes the final decision with the client.'),
       ('Paying by card opened my browser.', 'Card payments use Stripe\'s secure page. When you finish, you come back to the app and the visit shows as paid.'),
       ('Can I use the website too?', 'Yes. Everything is shared. A few admin settings (payments and Stripe keys, plans, AI usage prices, email) are on the website only.')]


def faq():
    items = ''.join(f'<dt>{md(q)}</dt><dd>{md(a)}</dd>' for q, a in FAQ)
    return f'<section class="chapter"><div class="chapter-head"><div class="eyebrow">Help</div><h2>Questions and answers</h2></div><dl class="faq">{items}</dl></section>'


def build():
    docs = {}
    for k in ORDER:
        r = ROLES[k]
        body = web.cover(f'{r["name"]} <em>app guide</em>', r['summary'], r['tabs']) + intro(k) + chapter(k) + faq()
        docs[f'Vela-Muse-App-{r["name"].replace(" ", "-")}-Guide'] = (f'Vela Muse app · {r["name"]} guide', body)
    body = web.cover('The app <em>user guide</em>', 'The Vela Muse Android app for clients, stylists, students, salon managers and admins, step by step.',
                     [ROLES[k]['name'] for k in ORDER]) + intro() + ''.join(chapter(k) for k in ORDER) + faq()
    docs['Vela-Muse-App-Complete-User-Guide'] = ('Vela Muse app · Complete user guide', body)
    for name, (title, body) in docs.items():
        (OUT_HTML / f'{name}.html').write_text(
            f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{html.escape(title)}</title><style>{CSS}</style></head><body>{body}</body></html>',
            encoding='utf-8')
    return docs


if __name__ == '__main__':
    docs = build()
    web.OUT_HTML = OUT_HTML
    web.pdfs([n for n in docs if not sys.argv[1:] or any(a in n for a in sys.argv[1:])])
