"""Build the School Director and Instructor guides: a website guide and an app guide for each (4 PDFs).
Usage: python build_new_roles.py        Pictures come from shots/ (web_shots.py and app_shots.py make them)."""
import html, pathlib, sys
from PIL import Image

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))
import build as web  # styles, cover, PDF export of the other role guides
import school_content as C

SHOTS, FIGS, OUT_HTML = HERE / 'shots', HERE / 'figs', HERE / 'out'
FIGS.mkdir(exist_ok=True); OUT_HTML.mkdir(exist_ok=True)
md = web.md
S = 1.5                                   # website pictures are taken at 1.5x
MAIN = (248, 0, 1440, 900)                # without the left menu
BOX = {'signin': (0, 0, 1440, 900), 'dir-home': (248, 0, 1440, 1010), 'dir-school': (248, 0, 1440, 1150), 'dir-student-page': (248, 0, 1440, 1000),
       'dir-attendance': (248, 0, 1440, 1000), 'dir-roles': (248, 0, 1440, 1100), 'ins-review': (248, 0, 1440, 1060),
       'ins-student-page': (248, 0, 1440, 1000), 'ins-attendance': (248, 0, 1440, 1000), 'ins-leave': (248, 0, 1440, 640), 'dir-placements': (248, 0, 1440, 760)}
TALL = {'dir-school', 'dir-roles', 'ins-review', 'dir-home'}

PHONE_CSS = """
.phones { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; margin: 6pt 0 10pt; break-inside: avoid; }
.phones figure { margin: 0; }
.phones img { width: 100%; max-height: none; border: 1px solid #E2D6C6; border-radius: 4mm; display: block; }
.phones figcaption { font-size: 8.3pt; }
.appsec { break-inside: avoid; }
figure img { width: auto; max-width: 100%; max-height: 100mm; }
figure.tall img { max-height: 132mm; }
.phones img { width: 100%; max-height: none; }
"""


def fig(name, caption):
    im = Image.open(SHOTS / f'{name}.jpg')
    x0, y0, x1, y1 = [round(v * S) for v in BOX.get(name, MAIN)]
    im = im.crop((x0, y0, min(x1, im.width), min(y1, im.height)))
    if im.width > 1700:
        im = im.resize((1700, round(im.height * 1700 / im.width)), Image.LANCZOS)
    im.convert('RGB').save(FIGS / f'{name}.jpg', quality=82, optimize=True)
    return f'<figure class="{"tall" if name in TALL else ""}"><img src="../figs/{name}.jpg" alt=""><figcaption>{md(caption)}</figcaption></figure>'


def phones(figs):
    cells = []
    for name, caption in figs:
        im = Image.open(SHOTS / f'{name}.png').convert('RGB')
        im.resize((600, round(im.height * 600 / im.width)), Image.LANCZOS).save(FIGS / f'{name}.jpg', quality=84, optimize=True)
        cells.append(f'<figure><img src="../figs/{name}.jpg" alt=""><figcaption>{md(caption)}</figcaption></figure>')
    return f'<div class="phones">{"".join(cells)}</div>' if cells else ''


def section(title, lead, steps, figures, tips, app):
    out = [f'<div class="section{" appsec" if app else ""}"><div class="sh"><h3>{html.escape(title)}</h3><p class="lead">{md(lead)}</p>']
    if steps:
        out.append('<ol class="steps">' + ''.join(f'<li>{md(s)}</li>' for s in steps) + '</ol>')
    out.append('</div>')
    out.append(phones(figures) if app else ''.join(fig(n, c) for n, c in figures))
    if tips:
        out.append('<div class="tips"><b>Good to know</b>' + ''.join(f'<p>{md(t)}</p>' for t in tips) + '</div>')
    return ''.join(out) + '</div>'


def school_day():
    cells = [f'<div class="jstep"><div class="jn">{i}</div><div class="jwho">{who}</div><div class="jwhat">{what}</div></div>'
             for i, (who, what) in enumerate(C.SCHOOL_DAY, 1)]
    return '<div class="journey">' + '<div class="jarrow">\u2192</div>'.join(cells) + '</div>'


def intro(key, app):
    rows = ''.join(f'<tr class="{"you" if k == key else ""}"><td>{name}</td><td>{what}</td></tr>' for k, name, what in C.SCHOOL_ROLES)
    r = C.ROLES[key]
    where = 'on the website and in the Android app. Both use the same accounts and the same data. This guide covers the app' if app else \
            'on the website and in the Android app. Both use the same accounts and the same data. This guide covers the website'
    first = f'''
<section class="chapter"><div class="chapter-head"><div class="eyebrow">Before you start</div><h2>How a school runs on Vela Muse</h2>
<p class="lead">Vela Muse runs a cosmetology school and its clinic floor in one place, {where}. What you see depends on your role. Yours is highlighted.</p></div>
<table class="roles"><tr><th>Role</th><th>What they do</th></tr>{rows}</table>
<div class="keep"><h3>A school day, start to finish</h3><p>Each role's part in the same loop.</p>{school_day()}</div>
<div class="tips"><b>Named roles</b><p><strong>School Director</strong> and <strong>Instructor</strong> are named roles. School Director is built on Salon manager and Instructor on Stylist,
so each has those pages plus the school pages its permissions allow. Your school can change what each role may do under <strong>Roles</strong>.</p></div>
</section>'''
    if app:
        start = f'''
<section class="chapter"><div class="chapter-head keep"><div class="eyebrow">Before you start</div><h2>Getting the app</h2></div>
<ol class="steps">
<li>Install the Vela Muse Android app from the file your school sent you, and open it.</li>
<li>Enter your <strong>Email Address</strong> and <strong>Password</strong>, tick <strong>I agree to the Terms of Service and Privacy Policy</strong>, and tap <strong>Sign In</strong>. You can also use <strong>Sign in with Google</strong>.</li>
<li>Move around with the bar at the bottom. Your tabs are <strong>{html.escape(" · ".join(r["tabs"]))}</strong>.</li>
<li>The <strong>bell</strong> at the top right shows notifications: approvals, help requests and announcements.</li>
<li>If your account has more than one role, the app asks which one to use after signing in. Change it later under <strong>Profile</strong> with <strong>Switch</strong>. Your role is listed by its name, <strong>{r["name"]}</strong>.</li>
</ol></section>'''
    else:
        start = f'''
<section class="chapter"><div class="chapter-head keep"><div class="eyebrow">Before you start</div><h2>Signing in and finding your way</h2></div>
<p>Open <strong>{web.SITE}</strong> in Chrome, Edge, Safari or Firefox, on a computer, tablet or phone. This is a temporary address; Vela Muse will move to its own domain later and everything in this guide stays the same.</p>
<ol class="steps">
<li>Click <strong>Sign in</strong>, enter your <strong>Email</strong> and <strong>Password</strong>, or click <strong>Sign in with Google</strong>.</li>
<li>You land on <strong>{r["lands"]}</strong>. The <strong>menu</strong> on the left has every area your role can use.</li>
<li>The <strong>bell</strong> at the top right shows notifications: approvals, help requests and announcements.</li>
<li>Your name and role are at the bottom of the menu. If your account has more than one role, click it (or <strong>Switch role</strong> at the top) to change. Your role is listed by its name, <strong>{r["name"]}</strong>.</li>
<li><strong>Profile</strong> has your photo, appearance (light or dark), privacy and signed-in devices.</li>
</ol>
{fig('signin', 'The sign-in page.')}
</section>'''
    return first + start


def chapter(key, app, own_page=False):
    r = C.ROLES[key]
    label, items = ('Your tabs', ' · '.join(r['tabs'])) if app else ('Your menu', ', '.join(r['menu']))
    opening = 'style="margin-top:9mm"' if app and not own_page else 'class="chapter"'
    head = (f'<section {opening}><div class="chapter-head"><div class="eyebrow">{r["name"]} {"· app guide" if app else "guide"}</div><h2>{r["name"]}</h2>'
            f'<p class="lead">{md(r["summary"])}</p><p style="font-size:9.5pt;margin:0"><strong>{label}:</strong> {html.escape(items)}</p></div>')
    return head + ''.join(section(*s, app) for s in (C.APP_CHAPTERS if app else C.CHAPTERS)[key]) + '</section>'


def faq(key, app):
    items = ''.join(f'<dt>{md(q)}</dt><dd>{md(a)}</dd>' for q, a in C.FAQ[key])
    if app:
        items += ('<dt>Can I use the website too?</dt><dd>Yes. Everything is shared. The website shows more at once, which helps with long lists such as Students and the Student tracker.</dd>')
    return (f'<section class="chapter"><div class="chapter-head"><div class="eyebrow">Help</div><h2>Questions and answers</h2></div><dl class="faq">{items}</dl>'
            f'<p style="margin-top:12pt">Need more help? Contact the Vela Muse team that set up your account, and say which role you were using and which page you were on.</p></section>')


def build():
    names = []
    for key, r in C.ROLES.items():
        for app in (False, True):
            name = f'Vela-Muse-{"App-" if app else ""}{r["file"]}-Guide'
            title = f'Vela Muse{" app" if app else ""} \u00b7 {r["name"]} guide'
            body = (web.cover(f'{r["name"]} <em>{"app guide" if app else "guide"}</em>', r['summary'], r['tabs'] if app else r['menu'])
                    + intro(key, app) + chapter(key, app) + faq(key, app))
            (OUT_HTML / f'{name}.html').write_text(
                f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{html.escape(title)}</title><style>{web.CSS + PHONE_CSS}</style></head><body>{body}</body></html>',
                encoding='utf-8')
            names.append(name)
    return names


if __name__ == '__main__':
    names = build()
    web.OUT_HTML = OUT_HTML
    web.pdfs(names)
