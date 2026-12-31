"""Rebuild the two complete guides (website and app) with the School Director and Instructor chapters added.
The five original chapters come from content.py / app_content.py with their pictures from figs/ (see recover_figs.py);
the two school chapters come from school_content.py with the pictures in new_roles/shots.
Usage: python build_complete.py [folder for the PDFs]     (default: docs/user-guide)"""
import html, pathlib, sys

HERE = pathlib.Path(__file__).parent
SRC = HERE.parent
for d in (SRC / 'app', SRC, HERE):
    sys.path.insert(0, str(d))
import build as web
import app_build as app
import build_new_roles as nr
import school_content as C

OLD = ['client', 'stylist', 'student', 'manager', 'admin']
NEW = ['director', 'instructor']
OUT_HTML = HERE / 'out'
NOTE = ('<div class="tips"><b>School roles</b><p>Schools add two named roles: <strong>School Director</strong>, built on Salon manager, and '
        '<strong>Instructor</strong>, built on Stylist. Each has those pages plus the school pages its permissions allow. '
        'Their chapters come after Admin in this guide.</p></div>')
SCOPED = (nr.PHONE_CSS.replace('figure img {', '.nr figure img {').replace('figure.tall img {', '.nr figure.tall img {')
          .replace('.phones img { width: 100%; max-height: none; }', '.nr .phones img { width: 100%; max-height: none; }'))
SCHOOL_FAQ = [C.FAQ['director'][2], C.FAQ['director'][3], C.FAQ['director'][4], C.FAQ['instructor'][0], C.FAQ['instructor'][3]]


def page(title, css, body):
    return f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{html.escape(title)}</title><style>{css}</style></head><body>{body}</body></html>'


def website():
    web.fig = lambda name, caption, cls='': (f'<figure class="{cls}"><img src="../../figs/{name}.jpg" alt="">'
                                             f'<figcaption>{web.md(caption)}</figcaption></figure>')
    roles = dict(web.ROLES); roles.update({k: C.ROLES[k] for k in NEW})
    web.ROLES, web.ORDER = roles, OLD + NEW
    intro = web.intro()
    assert intro.count('</svg>') == 1
    intro = intro.replace('</svg>', '</svg>' + NOTE)
    web.FAQ = list(web.FAQ) + [SCHOOL_FAQ[0], SCHOOL_FAQ[3]]   # two, so the answers stay on one page
    body = (web.cover('The complete <em>user guide</em>',
                      'Every role, every main screen, step by step: clients, stylists, students, salon managers and admins, and for schools, school directors and instructors.',
                      [roles[k]['name'] for k in OLD + NEW])
            + intro + ''.join(web.chapter(k) for k in OLD)
            + '<div class="nr">' + ''.join(nr.chapter(k, False) for k in NEW) + '</div>' + web.faq())
    name = 'Vela-Muse-Complete-User-Guide'
    (OUT_HTML / f'{name}.html').write_text(page('Vela Muse \u00b7 Complete user guide', web.CSS + SCOPED, body), encoding='utf-8')
    return name


def phone_app():
    app.phone_fig = lambda name: f'{name}.jpg'
    app.ROLES = dict(app.ROLES); app.ROLES.update({k: C.ROLES[k] for k in NEW})
    app.WEB_ROLES = dict(app.WEB_ROLES); app.WEB_ROLES.update({k: C.ROLES[k] for k in NEW})
    app.ORDER = OLD + NEW
    intro = app.intro()
    assert intro.count('</svg>') == 1
    intro = intro.replace('</svg>', '</svg>' + NOTE)
    app.FAQ = list(app.FAQ) + SCHOOL_FAQ
    old = (intro + ''.join(app.chapter(k) for k in OLD)).replace('src="../figs/', 'src="../../app/figs/')
    body = (web.cover('The app <em>user guide</em>',
                      'The Vela Muse Android app for clients, stylists, students, salon managers and admins, and for schools, school directors and instructors, step by step.',
                      [app.ROLES[k]['name'] for k in OLD + NEW])
            + old + '<div class="nr">' + ''.join(nr.chapter(k, True, own_page=True) for k in NEW) + '</div>' + app.faq())
    name = 'Vela-Muse-App-Complete-User-Guide'
    (OUT_HTML / f'{name}.html').write_text(page('Vela Muse app \u00b7 Complete user guide', app.CSS + SCOPED, body), encoding='utf-8')
    return name


if __name__ == '__main__':
    OUT_HTML.mkdir(exist_ok=True)
    names = [website(), phone_app()]
    web.OUT_HTML = OUT_HTML
    if sys.argv[1:]:
        web.OUT_PDF = pathlib.Path(sys.argv[1]); web.OUT_PDF.mkdir(parents=True, exist_ok=True)
    web.pdfs(names)
