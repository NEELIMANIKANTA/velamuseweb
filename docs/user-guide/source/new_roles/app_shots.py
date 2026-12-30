"""Phone-size screenshots of the app for the School Director and Instructor guides.
Uses a web build of the app pointed at the throwaway server (never the live one) and drives it through appdrv.py.
Usage: python app_shots.py director|instructor      (VELA_TEST_API = folder holding the test api.py and appdrv.py)
"""
import os, pathlib, sys
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, os.environ.get('VELA_TEST_API', str(HERE.parent)))
os.environ.setdefault('APP_URL', 'http://localhost:5187/')
os.environ['APP_SHOTS'] = str(HERE / 'shots')
from playwright.sync_api import sync_playwright
from appdrv import labels, semantics, sign_in
import web_shots

VH = 890
WHO = {'director': 'elena@velamuse.test', 'instructor': 'marcus@velamuse.test'}


def norm(n):
    return n['t'].replace('\n', ' ')


def node(pg, start, lo=70, hi=VH - 105, scroll=True):
    for _ in range(22 if scroll else 1):
        hits = [n for n in labels(pg) if norm(n).startswith(start) and n['h'] < 230 and lo < n['y'] < hi]
        if hits:
            return min(hits, key=lambda n: n['w'] * n['h'])
        pg.mouse.move(215, 450); pg.mouse.wheel(0, 260); pg.wait_for_timeout(900)
    raise RuntimeError('not on screen: ' + start)


def press(pg, start, wait=4000, **kw):
    n = node(pg, start, **kw); pg.wait_for_timeout(600); n = node(pg, start, scroll=False, **{k: v for k, v in kw.items() if k != 'scroll'})
    pg.mouse.click(n['x'], n['y']); pg.wait_for_timeout(wait); semantics(pg)


def tab(pg, name):
    n = [x for x in labels(pg) if x['y'] > VH - 95 and norm(x).startswith(name)][0]
    pg.mouse.click(n['x'], n['y']); pg.wait_for_timeout(4000); semantics(pg)
    pg.mouse.move(215, 450); pg.mouse.wheel(0, -4000); pg.wait_for_timeout(700)


def back(pg):
    hit = [n for n in labels(pg) if norm(n) == 'Back' and n['y'] < 90]
    if hit:
        pg.mouse.click(hit[0]['x'], hit[0]['y'])
    else:
        pg.go_back()
    pg.wait_for_timeout(2500); semantics(pg)


def down(pg, px):
    pg.mouse.move(215, 450); pg.mouse.wheel(0, px); pg.wait_for_timeout(1200); semantics(pg)


def snap(pg, name):
    pg.mouse.move(215, 300); pg.wait_for_timeout(500)
    pg.screenshot(path=str(HERE / 'shots' / f'{name}.png')); print('  saved', name, flush=True)


# (picture, tab, tile to open on that tab or None, extra step)
STEPS = {
    'director': [
        ('app-dir-home', 'Salon', None, None), ('app-dir-tiles', 'Salon', None, lambda pg: down(pg, 520)),
        ('app-dir-school', 'Salon', 'School dashboard', None), ('app-dir-students', 'Salon', 'Students Current', None),
        ('app-dir-tracker', 'Salon', 'Student tracker', None), ('app-dir-attendance', 'Salon', 'Attendance & hours', None),
        ('app-dir-floor', 'Salon', 'Floor', None), ('app-dir-leave', 'Salon', 'Leave requests', None),
        ('app-dir-team', 'Salon', 'Team', None), ('app-dir-roles', 'Salon', 'Roles', None),
        ('app-dir-announce', 'Salon', 'Announcements', None), ('app-dir-academy', 'Academy', None, None),
    ],
    'instructor': [
        ('app-ins-today', 'Today', None, None), ('app-ins-clients', 'Clients', None, None),
        ('app-ins-review', 'Clients', 'Review', None), ('app-ins-academy', 'Academy', None, None),
        ('app-ins-grade', 'Academy', 'Grade', None), ('app-ins-tracker', 'Academy', 'Student tracker', None),
        ('app-ins-attendance', 'Academy', 'Attendance & hours', None), ('app-ins-floor', 'Academy', 'Floor', None),
        ('app-ins-students', 'Academy', 'Students Current', None), ('app-ins-help', 'Today', 'Ask for help and timers', None),
        ('app-ins-announce', 'Profile', 'Announcements', None), ('app-ins-profile', 'Profile', None, None),
    ],
}


def run(role, only):
    web_shots.floor_now()
    with sync_playwright() as p:
        b = p.chromium.launch(channel='msedge')
        pg = b.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=2).new_page()
        sign_in(pg, WHO[role])
        pg.set_viewport_size({'width': 430, 'height': VH}); pg.wait_for_timeout(3000); semantics(pg)
        for name, where, tile, extra in STEPS[role]:
            if only and name not in only:
                continue
            try:
                tab(pg, where)
                if tile:
                    press(pg, tile, hi=VH - 20 if tile.startswith('Ask for help') else VH - 105)
                if extra:
                    extra(pg)
                snap(pg, name)
                if tile:
                    back(pg)
            except Exception as e:
                print('  FAILED', name, str(e).splitlines()[0][:150], flush=True)
        b.close()


if __name__ == '__main__':
    run(sys.argv[1], set(sys.argv[2:]))
