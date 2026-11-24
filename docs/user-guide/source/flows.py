"""Step-by-step screenshots per role on the LOCAL test site. Usage: python flows.py <role>"""
import sys, traceback
from capture import *


def ctx_for(pw, role):
    return pw.chromium.launch_persistent_context(str(HERE / f'profile-{role}'), channel='msedge', headless=True,
                                                 viewport={'width': 1440, 'height': 900}, device_scale_factor=1.5,
                                                 locale='en-US', timezone_id='America/New_York', color_scheme='light')


def go(p, path, ms=2000):
    p.goto(f'{BASE}/app/{path}')
    settle(p, ms)


def btn(p, name, scope=None, exact=False):
    (scope or p.locator('main')).get_by_role('button', name=re.compile(name) if not exact else name, exact=exact).first.click()
    p.wait_for_timeout(1200)


def snap(p, name, full=False):
    p.mouse.move(5, 5)
    shot(p, name, full)


def esc(p):
    p.keyboard.press('Escape')
    p.wait_for_timeout(600)


def client(p):
    go(p, 'home'); snap(p, 'client-home'); snap(p, 'client-home-full', True)
    # Service detail
    p.locator('main').get_by_text('Balayage & Gloss').first.click(); settle(p, 1500); snap(p, 'client-service')
    # Booking flow
    btn(p, r'^Book'); settle(p, 2500); snap(p, 'client-book-1')
    days = p.locator('main').get_by_role('button', name=re.compile(r'(Mon|Tue|Wed|Thu|Fri|Sat)'))
    if days.count() > 3:
        days.nth(3).click(); settle(p, 1500)
    times = p.locator('main').get_by_role('button', name=re.compile(r'^\d{1,2}:\d{2} (AM|PM)$'))
    if times.count():
        times.nth(min(2, times.count() - 1)).click(); p.wait_for_timeout(600)
    notes = p.locator('main textarea')
    if notes.count():
        notes.first.fill('Soft caramel, please keep my length.')
    snap(p, 'client-book-2'); snap(p, 'client-book-full', True)
    # Bookings, cancel dialog (not confirmed)
    go(p, 'bookings'); snap(p, 'client-bookings')
    btn(p, r'^Cancel$'); snap(p, 'client-cancel-dialog'); esc(p)
    go(p, 'journey'); snap(p, 'client-journey')
    p.locator('main').get_by_text('Balayage & Gloss').first.click(); settle(p, 2000); snap(p, 'client-consultation'); snap(p, 'client-consultation-full', True)
    go(p, 'inspiration'); btn(p, 'Style gallery'); settle(p, 1500); snap(p, 'client-inspiration-gallery')
    p.locator('main').get_by_text('Sun-kissed balayage').first.click(); p.wait_for_timeout(1200); snap(p, 'client-look')
    b = p.get_by_role('dialog').first.get_by_role('button', name=re.compile('Save to my board'))
    if b.count():
        b.first.click(); settle(p, 1200)
    esc(p)
    go(p, 'inspiration'); snap(p, 'client-inspiration')
    go(p, 'membership'); snap(p, 'client-membership')
    go(p, 'profile'); snap(p, 'client-profile'); snap(p, 'client-profile-full', True)


def stylist(p):
    go(p, 'today'); snap(p, 'stylist-today')
    go(p, 'calendar'); snap(p, 'stylist-calendar')
    b = p.locator('main').get_by_role('button', name=re.compile('^Booked'))
    if b.count():
        b.first.click(); p.wait_for_timeout(800); snap(p, 'stylist-calendar-menu'); esc(p)
    btn(p, 'Walk-in'); settle(p, 1500); snap(p, 'stylist-walkin'); esc(p)
    go(p, 'consult'); snap(p, 'stylist-clients'); snap(p, 'stylist-clients-full', True)
    go(p, 'services'); snap(p, 'stylist-services')
    btn(p, 'Add service'); settle(p, 1000); snap(p, 'stylist-service-form'); esc(p)
    go(p, 'leave'); snap(p, 'stylist-leave')
    btn(p, 'Request leave'); snap(p, 'stylist-leave-form'); esc(p)
    go(p, 'academy'); snap(p, 'stylist-academy')
    go(p, 'plan'); snap(p, 'stylist-plan')


def student(p):
    go(p, 'lessons'); snap(p, 'student-lessons')
    go(p, 'practice'); snap(p, 'student-practice')
    go(p, 'consult'); snap(p, 'student-consult')
    go(p, 'leave'); snap(p, 'student-leave')


def manager(p):
    go(p, 'salon'); snap(p, 'manager-salon')
    go(p, 'bookings'); snap(p, 'manager-bookings')
    go(p, 'team'); snap(p, 'manager-team')
    btn(p, 'Add person'); settle(p, 800); snap(p, 'manager-add-person'); esc(p)
    go(p, 'roster'); snap(p, 'manager-roster')
    go(p, 'approvals'); snap(p, 'manager-approvals'); snap(p, 'manager-approvals-full', True)
    go(p, 'analytics', 3000); snap(p, 'manager-analytics'); snap(p, 'manager-analytics-full', True)
    go(p, 'consult'); snap(p, 'manager-consult')
    go(p, 'services'); snap(p, 'manager-services')
    btn(p, 'Add service'); settle(p, 1000); snap(p, 'manager-service-form'); snap(p, 'manager-service-form-full', True); esc(p)
    go(p, 'product-lines'); snap(p, 'manager-product-lines')
    go(p, 'hours'); snap(p, 'manager-hours')
    go(p, 'home-content'); snap(p, 'manager-carousel')
    btn(p, 'New slide'); settle(p, 1000); snap(p, 'manager-slide-form'); esc(p)
    go(p, 'home-content'); btn(p, '^Packages'); settle(p, 1200); snap(p, 'manager-packages')
    btn(p, 'New package'); settle(p, 1000); snap(p, 'manager-package-form'); esc(p)
    go(p, 'home-content'); btn(p, 'Style gallery'); settle(p, 1200); snap(p, 'manager-looks')
    go(p, 'memberships'); snap(p, 'manager-memberships')
    go(p, 'client-view'); snap(p, 'manager-client-view')


def admin(p):
    for slug in ['platform', 'features', 'users', 'salons', 'ai', 'ai-usage', 'consult-options', 'business', 'payments', 'plans', 'email', 'audit', 'tools']:
        go(p, slug, 2500); snap(p, f'admin-{slug}')
    go(p, 'platform'); snap(p, 'admin-platform-full', True)
    go(p, 'ai-usage'); snap(p, 'admin-ai-usage-full', True)
    go(p, 'business', 3000); snap(p, 'admin-business-full', True)
    # role switcher
    go(p, 'platform')
    p.get_by_role('button', name='Switch role').first.click(); p.wait_for_timeout(1000); snap(p, 'switch-role'); esc(p)


if __name__ == '__main__':
    role = sys.argv[1]
    with sync_playwright() as pw:
        ctx = ctx_for(pw, role)
        page = signed_in(ctx, role)
        try:
            globals()[role](page)
        except Exception:
            traceback.print_exc(limit=2)
            page.mouse.move(5, 5)
            shot(page, f'_fail-{role}')
        ctx.close()
