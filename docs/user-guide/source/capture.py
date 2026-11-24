"""Screenshots of the LOCAL test website (localhost:5181 -> throwaway backend 18090) for the user guides.
Usage: python capture.py <role> [slug ...]   roles: client stylist student manager admin
"""
import json, pathlib, re, sys, time
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
SHOTS = HERE / 'shots'
SHOTS.mkdir(exist_ok=True)
BASE = 'http://localhost:5181'
GPW = json.loads((HERE / 'guide_users.json').read_text())['password']
APW = re.search(r'PW\s*=\s*"([^"]+)"', (HERE.parent / 'seed_test.py').read_text()).group(1)

WHO = {
    'client': ('priya@velamuse.test', GPW),
    'stylist': ('maya@velamuse.test', GPW),
    'student': ('leo@velamuse.test', GPW),
    'manager': ('sofia@velamuse.test', GPW),
    'admin': ('bootstrap@vela.test', APW),
}

# (slug, path, optional action(page)) per role
def click_text(t, exact=True):
    return lambda p: (p.get_by_text(t, exact=exact).first.click(), p.wait_for_timeout(1200))

def click_role(role, name):
    return lambda p: (p.get_by_role(role, name=name).first.click(), p.wait_for_timeout(1200))

PAGES = {
    'client': [
        ('home', 'home', None),
        ('bookings', 'bookings', None),
        ('journey', 'journey', None),
        ('inspiration', 'inspiration', None),
        ('inspiration-gallery', 'inspiration', click_text('Style gallery')),
        ('membership', 'membership', None),
        ('profile', 'profile', None),
    ],
    'stylist': [
        ('today', 'today', None),
        ('clients', 'consult', None),
        ('calendar', 'calendar', None),
        ('services', 'services', None),
        ('leave', 'leave', None),
        ('academy', 'academy', None),
    ],
    'student': [
        ('lessons', 'lessons', None),
        ('practice', 'practice', None),
        ('consult', 'consult', None),
        ('leave', 'leave', None),
    ],
    'manager': [
        ('salon', 'salon', None),
        ('bookings', 'bookings', None),
        ('team', 'team', None),
        ('roster', 'roster', None),
        ('approvals', 'approvals', None),
        ('analytics', 'analytics', None),
        ('services', 'services', None),
        ('product-lines', 'product-lines', None),
        ('hours', 'hours', None),
        ('home-content', 'home-content', None),
        ('memberships', 'memberships', None),
        ('client-view', 'client-view', None),
    ],
    'admin': [
        ('platform', 'platform', None),
        ('features', 'features', None),
        ('users', 'users', None),
        ('salons', 'salons', None),
        ('ai', 'ai', None),
        ('ai-usage', 'ai-usage', None),
        ('consult-options', 'consult-options', None),
        ('business', 'business', None),
        ('payments', 'payments', None),
        ('plans', 'plans', None),
        ('email', 'email', None),
        ('audit', 'audit', None),
        ('tools', 'tools', None),
    ],
}


def settle(page, ms=1500):
    try:
        page.wait_for_load_state('networkidle', timeout=15000)
    except Exception:
        pass
    page.wait_for_timeout(ms)


def shot(page, name, full=False):
    path = SHOTS / f'{name}.jpg'
    page.screenshot(path=str(path), type='jpeg', quality=84, full_page=full)
    print('  saved', path.name, flush=True)


def signed_in(ctx, role):
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    page.goto(BASE + '/app', wait_until='domcontentloaded')
    settle(page, 800)
    if '/login' in page.url or page.locator('#email').count():
        if '/login' not in page.url:
            page.goto(BASE + '/login')
        email, pw = WHO[role]
        page.fill('#email', email)
        page.fill('#password', pw)
        page.press('#password', 'Enter')
        page.wait_for_url(re.compile(r'/app/'), timeout=90000)
        settle(page)
    return page


def run(role, only):
    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(
            str(HERE / f'profile-{role}'), channel='msedge', headless=True,
            viewport={'width': 1440, 'height': 900}, device_scale_factor=1.5, locale='en-US',
            timezone_id='America/New_York', color_scheme='light')
        page = signed_in(ctx, role)
        for slug, path, action in PAGES[role]:
            if only and slug not in only:
                continue
            page.goto(f'{BASE}/app/{path}')
            settle(page)
            if action:
                action(page)
                settle(page, 800)
            page.mouse.move(5, 5)
            shot(page, f'{role}-{slug}')
        ctx.close()


if __name__ == '__main__':
    run(sys.argv[1], set(sys.argv[2:]))
