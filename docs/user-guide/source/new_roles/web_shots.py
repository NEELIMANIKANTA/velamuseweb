"""Website screenshots for the School Director and Instructor guides.
Runs against the LOCAL test website (localhost:5181 -> throwaway server 127.0.0.1:18090), never the live site.
Usage: python web_shots.py director|instructor [name ...]      (VELA_TEST_API = folder holding the test api.py)
"""
import io, json, os, pathlib, sys, time
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, os.environ.get('VELA_TEST_API', str(HERE.parent)))
from api import call, PW
from playwright.sync_api import sync_playwright
from PIL import Image

SHOTS = HERE / 'shots'
BASE = 'http://localhost:5181'
WHO = {'director': 'elena@velamuse.test', 'instructor': 'marcus@velamuse.test'}
STUDENT = {'diego': 'diego.ramos@velamuse.test', 'zoe': 'zoe.tanaka@velamuse.test', 'ava': 'ava.mitchell@velamuse.test'}


def sess(email):
    return call('POST', '/auth/login', {'email': email, 'password': PW, 'deviceUniqueId': 'NRG-' + email, 'deviceName': 'Guide',
                                        'deviceModel': 'Script', 'deviceType': 'WEB', 'osVersion': '1', 'appVersion': '1'})


def floor_now():
    """Help requests and timers only last a short while, so they are made right before the pictures."""
    t = {k: sess(e)['token'] for k, e in STUDENT.items()}
    mark = SHOTS / '.floor-made'
    if mark.exists() and time.time() - mark.stat().st_mtime < 25 * 60:
        return
    mark.write_text('')
    print('help', call('POST', '/floor/help', {'station': '3', 'need': 'CLIENT_HELP'}, tok=t['diego']).get('HTTP', 'ok'),
          call('POST', '/floor/help', {'station': '5', 'need': 'OTHER', 'note': 'Is this toner right for a level 8?', 'urgent': True}, tok=t['zoe']).get('HTTP', 'ok'))
    print('timer', call('POST', '/floor/timers', {'label': 'Colour processing', 'minutes': 35}, tok=t['ava']).get('HTTP', 'ok'))


def snap(page, name, tall=None):
    page.mouse.move(700, 5); page.wait_for_timeout(500)
    im = Image.open(io.BytesIO(page.screenshot(full_page=bool(tall)))).convert('RGB')
    if tall:
        im = im.crop((0, 0, im.width, min(im.height, round(tall * 1.5))))
    im.save(SHOTS / f'{name}.jpg', quality=86, optimize=True); print('  saved', name, im.size, flush=True)


def click(page, text, wait=1300, nth=0):
    """Click a button or link by its name, else any element with that exact text."""
    for loc in (page.get_by_role('button', name=text, exact=True), page.get_by_role('link', name=text, exact=True),
                page.get_by_role('button', name=text), page.get_by_text(text, exact=True)):
        if loc.count() > nth:
            loc.nth(nth).click(timeout=8000); page.wait_for_timeout(wait); return
    raise RuntimeError('nothing to click named ' + text)


def esc(page):
    page.keyboard.press('Escape'); page.wait_for_timeout(600)


# (picture name, page to open or None to stay, what to click first, height in page pixels for a tall picture)
STEPS = {
    'director': [
        ('dir-home', 'salon', None, 1010), ('dir-school', 'school', None, 1330), ('dir-students', 'students', None, None),
        ('dir-student-add', 'students', 'Add student', None), ('dir-tracker', 'tracker', None, None), ('dir-student-page', 'tracker', 'Ava Mitchell', 1300),
        ('dir-attendance', 'attendance', None, 1000), ('dir-school-rules', 'attendance', 'School rules', None), ('dir-academy', 'academy', None, None),
        ('dir-floor', 'floor', None, None), ('dir-approvals', 'approvals', None, None), ('dir-mentors', 'approvals#mentors', None, None),
        ('dir-team', 'team', None, None), ('dir-roles', 'roles', None, 1200), ('dir-messages', 'messages', None, None),
        ('dir-placements', 'placements', None, None), ('dir-roster', 'roster', None, None),
    ],
    'instructor': [
        ('ins-today', 'today', None, None), ('ins-consult', 'consult', None, None), ('ins-review', 'consult', 'Review', 1300),
        ('ins-academy', 'academy', None, None), ('ins-grade', 'academy', 'Grade', None), ('ins-assign', 'academy', 'Assign', None),
        ('ins-tracker', 'tracker', None, None), ('ins-student-page', 'tracker', 'Grace Okoye', 1300), ('ins-attendance', 'attendance', None, 1000),
        ('ins-floor', 'floor', None, None), ('ins-help', 'help', None, None), ('ins-students', 'students', None, None),
        ('ins-leave', 'leave', None, None), ('ins-messages', 'messages', None, None),
    ],
}


def run(role, only):
    floor_now()
    r = sess(WHO[role])
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel='msedge', headless=True)
        ctx = b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1.5, locale='en-US', timezone_id='America/New_York', color_scheme='light')
        ctx.add_init_script("try{localStorage.setItem('vela.token'," + json.dumps(r['token']) + ");localStorage.setItem('vela.remember','1');"
                            "localStorage.setItem('vela.user'," + json.dumps(json.dumps(r['user'])) + ")}catch(e){}")
        p = ctx.new_page()

        def go(path):
            p.goto(f'{BASE}/app/{path}'); p.wait_for_timeout(2800)
        for name, path, press, tall in STEPS[role]:
            if only and name not in only:
                continue
            try:
                go(path)
                if press:
                    click(p, press); p.wait_for_timeout(1200)
                snap(p, name, tall)
            except Exception as e:
                print('  FAILED', name, str(e).splitlines()[0][:150], flush=True)
        b.close()


if __name__ == '__main__':
    run(sys.argv[1], set(sys.argv[2:]))
