"""Build the Vela Muse user guides (one PDF per role + a complete guide) from content.py and the screenshots."""
import datetime as dt, html, pathlib, re, sys
from content import ROLES, CHAPTERS, FAQ
import figs

HERE = pathlib.Path(__file__).parent
OUT_HTML = HERE / 'out'
OUT_HTML.mkdir(exist_ok=True)
OUT_PDF = pathlib.Path(r'D:\us Projects\vela web\docs\user-guide')
OUT_PDF.mkdir(parents=True, exist_ok=True)
SITE = 'https://160-250-204-215.sslip.io'
ORDER = ['client', 'stylist', 'student', 'manager', 'admin']
TODAY = dt.date.today().strftime('%B %Y')


def md(s):
    s = html.escape(s, quote=False)
    return re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', s)


def fig(name, caption, cls=''):
    f = figs.make(name)
    return f'<figure class="{cls}"><img src="../figs/{f}" alt=""><figcaption>{md(caption)}</figcaption></figure>'


# ---------- diagrams ----------
def role_map(active=None):
    nodes = {
        'admin': (295, 16, 'Admin', 'Runs the business'),
        'manager': (295, 136, 'Salon manager', 'Runs one studio'),
        'client': (20, 268, 'Client', 'Books and follows the plan'),
        'stylist': (295, 268, 'Stylist', 'Consults and serves'),
        'student': (570, 268, 'Student', 'Learns and practises'),
    }
    out = ['<svg class="rolemap" viewBox="0 0 760 360" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="How the roles connect">',
           '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
           '<path d="M0,0 L10,5 L0,10 z" fill="#9C7A4C"/></marker></defs>']
    line = lambda x1, y1, x2, y2: f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#9C7A4C" stroke-width="1.6" marker-end="url(#ah)"/>'
    lab = lambda x, y, t, a='start': f'<text x="{x}" y="{y}" text-anchor="{a}" class="lab">{html.escape(t)}</text>'
    out += [line(380, 86, 380, 134), lab(392, 115, 'Sets up studios, people, AI and payments'),
            line(380, 206, 380, 266), lab(392, 242, 'Verifies licenses, approves leave'),
            line(300, 206, 107, 266), lab(238, 222, 'Menu, hours and offers on Home', 'end'),
            line(460, 206, 653, 266), lab(522, 222, 'Assigns mentors, approves work'),
            line(190, 292, 293, 292), lab(242, 284, 'Books visits', 'middle'),
            line(295, 318, 192, 318), lab(242, 336, 'Signed plan', 'middle'),
            line(465, 292, 568, 292), lab(517, 284, 'Lessons, grades', 'middle'),
            line(570, 318, 467, 318), lab(517, 336, 'Work to approve', 'middle')]
    for key, (x, y, t, sub) in nodes.items():
        on = key == active
        fill, ink, sub_ink = ('#C79A5B', '#1E1714', '#3B2F27') if on else ('#2A211C', '#F5EBDD', '#CDBFAE')
        out.append(f'<rect x="{x}" y="{y}" width="170" height="70" rx="14" fill="{fill}"/>'
                   f'<text x="{x + 85}" y="{y + 31}" text-anchor="middle" class="nt" fill="{ink}">{t}</text>'
                   f'<text x="{x + 85}" y="{y + 51}" text-anchor="middle" class="ns" fill="{sub_ink}">{sub}</text>')
    out.append('</svg>')
    return ''.join(out)


JOURNEY = [('Client', 'Books a visit online, or walks in.'),
           ('Stylist', 'Sees the client on Today and starts a consultation.'),
           ('Stylist + AI', 'Ten guided steps. The AI suggests and flags red flags; the stylist decides.'),
           ('Client + stylist', 'Agree the plan and both sign. The record is locked.'),
           ('Stylist', 'Runs the chair timer, completes the visit, books the next one.'),
           ('Client', 'Finds the plan in Journey, answers a check-in, rebooks on time.')]


AI_NOTE = ('<div class="tips"><b>The stylist decides</b>'
           '<p>The AI is an assistant to the stylist. It makes a suggestion, alerts the stylist to red flags, catches what the client '
           'may not mention or what gets lost in conversation, and points out the path that may have the least resistance.</p>'
           '<p>AI is not perfect, and it needs the stylist. The stylist reviews every suggestion, changes what is needed, and always '
           'makes the final decision with the client.</p></div>')


def journey():
    cells = []
    for i, (who, what) in enumerate(JOURNEY, 1):
        cells.append(f'<div class="jstep"><div class="jn">{i}</div><div class="jwho">{who}</div><div class="jwhat">{what}</div></div>')
    return '<div class="journey">' + '<div class="jarrow">\u2192</div>'.join(cells) + '</div>'


# ---------- page parts ----------
CSS = """
@page { size: A4; margin: 16mm 15mm 18mm 15mm; }
* { box-sizing: border-box; }
body { font-family: 'Segoe UI', Arial, sans-serif; color: #2A211C; font-size: 10.6pt; line-height: 1.5; margin: 0; }
h1, h2, h3 { font-family: Georgia, 'Times New Roman', serif; font-weight: 600; color: #1E1714; }
h2 { font-size: 19pt; margin: 0 0 4pt; break-after: avoid; }
h3 { font-size: 13pt; margin: 14pt 0 3pt; break-after: avoid; }
p { margin: 0 0 7pt; }
.eyebrow { font-size: 8pt; letter-spacing: .16em; text-transform: uppercase; color: #9C7A4C; font-weight: 700; }
.cover { height: 263mm; background: #2A211C; color: #F5EBDD; border-radius: 6mm; padding: 22mm 18mm; position: relative; break-after: page; }
.cover .brand { font-family: Georgia, serif; letter-spacing: .3em; font-size: 12pt; color: #E8C99A; }
.cover h1 { color: #F5EBDD; font-size: 38pt; line-height: 1.08; margin: 46mm 0 6mm; }
.cover h1 em { color: #E8C99A; font-style: italic; }
.cover .sub { font-size: 13pt; color: #CDBFAE; max-width: 140mm; }
.cover .foot { position: absolute; left: 18mm; right: 18mm; bottom: 18mm; font-size: 9.5pt; color: #CDBFAE; border-top: 1px solid #5a4a3f; padding-top: 5mm; display: flex; justify-content: space-between; }
.cover .menu { margin-top: 12mm; display: flex; flex-wrap: wrap; gap: 6px; max-width: 160mm; }
.cover .menu span { border: 1px solid #6b5a4c; border-radius: 99px; padding: 3px 10px; font-size: 9pt; color: #E8DCCB; }
.chapter { break-before: page; }
.chapter-head { background: #F3E9DC; border-radius: 4mm; padding: 7mm 8mm; margin-bottom: 6mm; }
.chapter-head h2 { font-size: 24pt; }
.section { margin-bottom: 8mm; }
.section > h3:first-child { margin-top: 0; }
.lead { color: #4a3d33; }
ol.steps { counter-reset: s; list-style: none; padding: 0; margin: 4pt 0 6pt; }
ol.steps li { counter-increment: s; position: relative; padding: 2pt 0 4pt 26pt; break-inside: avoid; }
ol.steps li::before { content: counter(s); position: absolute; left: 0; top: 2pt; width: 17pt; height: 17pt; border-radius: 50%;
  background: #2A211C; color: #F5EBDD; font-size: 8.5pt; font-weight: 700; text-align: center; line-height: 17pt; }
figure { margin: 6pt 0 10pt; break-inside: avoid; }
figure img { width: 100%; max-height: 118mm; object-fit: contain; object-position: left top; border: 1px solid #E2D6C6; border-radius: 3mm; display: block; }
figure.tall img { max-height: 205mm; }
.sh { break-inside: avoid; }
.keep { break-inside: avoid; }
figcaption { font-size: 8.8pt; color: #6b5a4c; margin-top: 3pt; }
.tips { background: #FBF6EF; border-left: 3px solid #C79A5B; border-radius: 2mm; padding: 6pt 9pt; margin: 4pt 0 6pt; break-inside: avoid; font-size: 9.8pt; }
.tips b { color: #9C7A4C; font-size: 8pt; letter-spacing: .12em; text-transform: uppercase; display: block; margin-bottom: 2pt; }
.tips p { margin: 0 0 3pt; }
table.roles { width: 100%; border-collapse: collapse; margin: 6pt 0 10pt; font-size: 9.8pt; }
table.roles th { text-align: left; font-size: 8pt; letter-spacing: .1em; text-transform: uppercase; color: #9C7A4C; border-bottom: 1.5px solid #C79A5B; padding: 4pt 6pt; }
table.roles td { border-bottom: 1px solid #E8DDCF; padding: 5pt 6pt; vertical-align: top; }
table.roles tr.you td { background: #F3E9DC; font-weight: 600; }
.rolemap { width: 100%; max-height: 74mm; height: auto; margin: 2pt 0 0; }
.rolemap .lab { font: 11px 'Segoe UI', Arial, sans-serif; fill: #4a3d33; }
.rolemap .nt { font: 600 15px Georgia, serif; }
.rolemap .ns { font: 11px 'Segoe UI', Arial, sans-serif; }
.journey { break-inside: avoid; display: flex; align-items: stretch; gap: 3pt; margin: 6pt 0 10pt; }
.jstep { flex: 1; background: #F3E9DC; border-radius: 3mm; padding: 6pt 6pt 7pt; }
.jn { width: 16pt; height: 16pt; border-radius: 50%; background: #2A211C; color: #F5EBDD; font-size: 8pt; font-weight: 700; text-align: center; line-height: 16pt; }
.jwho { font-size: 8pt; font-weight: 700; color: #9C7A4C; text-transform: uppercase; letter-spacing: .06em; margin: 4pt 0 2pt; }
.jwhat { font-size: 8.8pt; line-height: 1.35; }
.jarrow { align-self: center; color: #9C7A4C; font-size: 12pt; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 8pt; }
.faq dt { font-weight: 700; margin-top: 7pt; }
.faq dd { margin: 1pt 0 0; }
.toc { columns: 2; font-size: 10pt; }
.toc div { break-inside: avoid; padding: 2pt 0; }
"""


def cover(title_html, sub, menu):
    chips = ''.join(f'<span>{html.escape(m)}</span>' for m in menu)
    return (f'<section class="cover"><div class="brand">VELA MUSE</div><h1>{title_html}</h1><div class="sub">{md(sub)}</div>'
            f'<div class="menu">{chips}</div>'
            f'<div class="foot"><span>{SITE}</span><span>User guide \u00b7 {TODAY}</span></div></section>')


def intro(active=None):
    rows = ''.join(f'<tr class="{"you" if k == active else ""}"><td>{ROLES[k]["name"]}</td><td>{ROLES[k]["who"]}</td><td>{ROLES[k]["lands"]}</td></tr>' for k in ORDER)
    you = f' Your role is highlighted.' if active else ''
    return f"""
<section class="chapter"><div class="chapter-head"><div class="eyebrow">Before you start</div><h2>How Vela Muse works</h2>
<p class="lead">Vela Muse runs a salon group in one place. Clients book and keep their hair plan, stylists run guided consultations with AI suggestions to support them,
students learn in the academy, and managers and admins run the studios. Everyone uses the same website; what you see depends on your role.{you}</p></div>
<table class="roles"><tr><th>Role</th><th>Who it is for</th><th>First page after signing in</th></tr>{rows}</table>
<h3>How the roles connect</h3>
<p>Each arrow is something one role does for another. The admin sets everything up; the salon manager runs a studio; stylists and students serve clients and learn from each other.</p>
{role_map(active)}
<div class="keep"><h3>One visit, start to finish</h3>
<p>This is the path every visit follows. Each role's guide explains its own part.</p>
{journey()}{AI_NOTE}</div>
</section>
<section style="margin-top:9mm"><div class="chapter-head keep"><div class="eyebrow">Before you start</div><h2>Signing in and finding your way</h2></div>
<p>Open <strong>{SITE}</strong> in Chrome, Edge, Safari or Firefox, on a computer, tablet or phone. This is a temporary address; Vela Muse will move to its own domain later and everything in this guide stays the same.
There is also an Android app with the same features.</p>
<ol class="steps">
<li>Click <strong>Sign in</strong>, enter your <strong>Email</strong> and <strong>Password</strong>, or click <strong>Sign in with Google</strong>.</li>
<li>Keep <strong>Remember me</strong> ticked on your own device; untick it on a shared computer.</li>
<li>New clients click <strong>Create an account</strong>. Staff accounts are created by a manager or admin.</li>
<li>Forgot your password? Click <strong>Forgot password?</strong> and follow the email.</li>
</ol>
{fig('signin', 'The sign-in page.')}
<h3>Finding your way</h3>
<ol class="steps">
<li><strong>Menu (left):</strong> every area your role can use. On a phone, the main areas sit in a bar at the bottom.</li>
<li><strong>Bell (top right):</strong> notifications such as booking changes and approvals, with the number unread.</li>
<li><strong>Switch role (top bar):</strong> shown when you hold more than one role, for example a manager who also works as a stylist.</li>
<li><strong>Profile:</strong> your photo, appearance (light or dark), text message choices, privacy and signed-in devices.</li>
</ol>
{fig('switch-role', 'Switch role: one person, several roles. The menu changes straight away.')}
</section>"""


def chapter(key, first=False):
    r = ROLES[key]
    menu = ', '.join(r['menu'])
    parts = [f'<section class="chapter"><div class="chapter-head"><div class="eyebrow">{r["name"]} guide</div><h2>{r["name"]}</h2>'
             f'<p class="lead">{md(r["summary"])}</p><p style="font-size:9.5pt;margin:0"><strong>Your menu:</strong> {html.escape(menu)}</p></div>']
    for title, lead, steps, figures, tips in CHAPTERS[key]:
        parts.append(f'<div class="section"><div class="sh"><h3>{html.escape(title)}</h3><p class="lead">{md(lead)}</p>')
        if steps:
            parts.append('<ol class="steps">' + ''.join(f'<li>{md(s)}</li>' for s in steps) + '</ol>')
        parts.append('</div>')
        for name, cap in figures:
            parts.append(fig(name, cap, 'tall' if name.startswith('cons-07-result') else ''))
        if tips:
            parts.append('<div class="tips"><b>Good to know</b>' + ''.join(f'<p>{md(t)}</p>' for t in tips) + '</div>')
        parts.append('</div>')
    parts.append('</section>')
    return ''.join(parts)


def faq():
    items = ''.join(f'<dt>{md(q)}</dt><dd>{md(a)}</dd>' for q, a in FAQ)
    return f'<section class="chapter"><div class="chapter-head"><div class="eyebrow">Help</div><h2>Questions and answers</h2></div><dl class="faq">{items}</dl>' \
           f'<p style="margin-top:12pt">Need more help? Contact the Vela Muse team that set up your account, and say which role you were using and which page you were on.</p></section>'


def page(title, body):
    return f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{html.escape(title)}</title><style>{CSS}</style></head><body>{body}</body></html>'


def build():
    docs = {}
    for k in ORDER:
        r = ROLES[k]
        body = cover(f'{r["name"]} <em>guide</em>', r['summary'], r['menu']) + intro(k) + chapter(k) + faq()
        docs[f'Vela-Muse-{r["name"].replace(" ", "-")}-Guide'] = (f'Vela Muse \u00b7 {r["name"]} guide', body)
    contents = ''.join(f'<div><strong>{ROLES[k]["name"]}</strong> \u2014 {html.escape(ROLES[k]["who"])}</div>' for k in ORDER)
    body = cover('The complete <em>user guide</em>', 'Every role, every main screen, step by step: clients, stylists, students, salon managers and admins.',
                 [ROLES[k]['name'] for k in ORDER]) + intro() + ''.join(chapter(k) for k in ORDER) + faq()
    docs['Vela-Muse-Complete-User-Guide'] = ('Vela Muse \u00b7 Complete user guide', body)
    for name, (title, body) in docs.items():
        (OUT_HTML / f'{name}.html').write_text(page(title, body), encoding='utf-8')
    return docs


def pdfs(names):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='msedge', headless=True)
        p = b.new_page()
        for n in names:
            p.goto((OUT_HTML / f'{n}.html').as_uri(), wait_until='networkidle')
            label = n.replace('Vela-Muse-', '').replace('-', ' ')
            foot = (f'<div style="font-size:7.5pt;color:#8a7a6c;width:100%;padding:0 15mm;display:flex;justify-content:space-between;font-family:Segoe UI,Arial">'
                    f'<span>Vela Muse \u00b7 {label}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>')
            out = OUT_PDF / f'{n}.pdf'
            p.pdf(path=str(out), format='A4', print_background=True, display_header_footer=True,
                  header_template='<div></div>', footer_template=foot, prefer_css_page_size=True)
            print('pdf', out.name, round(out.stat().st_size / 1e6, 1), 'MB', flush=True)
        b.close()


if __name__ == '__main__':
    docs = build()
    pdfs([n for n in docs if not sys.argv[1:] or any(a in n for a in sys.argv[1:])])
