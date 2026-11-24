"""Staff screens on the phone. Usage: python flow_staff.py <stylist|student|manager|admin> [parts...]"""
import sys
from phone import *

role = sys.argv[1]
parts = set(sys.argv[2:])


def step(name, fn):
    if parts and name not in parts and 'all' not in parts:
        return
    try:
        dismiss_prompts()
        fn()
    except Exception as e:
        print('  ! step failed:', name, str(e)[:200], flush=True)


def tab(name):
    dismiss_prompts()
    tap('^' + name + '(\\n' + name + ')?$', wait=2.5)


def top():
    for _ in range(3):
        scroll(-1500, wait=0.5)


def tile(label, shotname, scrolls=0, extra=None):
    for _ in range(4):
        if find('^' + label):
            break
        scroll(900)
    tap('^' + label, wait=3)
    shot(shotname)
    if extra:
        extra()
    back(1.5)


def consultation(prefix):
    tab('Clients' if role != 'student' else 'Consult')
    top()
    for _ in range(4):
        if find(r'Start New Client Consultation'):
            break
        scroll(900)
    tap(r'Start New Client Consultation', wait=3)
    f = by_class('android.widget.EditText')
    if len(f) >= 4:
        tap_xy(*center(f[1][1]), wait=0.5); type_text('Priya Sharma')
        tap_xy(*center(f[3][1]), wait=0.5); type_text('priya@velamuse.test')
        hide_keyboard()
    if find(r'^Women$'):
        tap(r'^Women$', wait=1)
    for _ in range(3):
        if find(r'Balayage & Gloss'):
            break
        scroll(600)
    if find(r'Balayage & Gloss'):
        tap(r'Balayage & Gloss', wait=1.5)
    if find(r'Balayage & Gloss \(120m'):
        tap(r'Balayage & Gloss \(120m', wait=1.5)
    top()
    shot(f'{prefix}-intake')
    for _ in range(3):
        if find(r'Launch 10-Screen'):
            break
        scroll(700)
    tap(r'Launch 10-Screen', wait=5)
    shot(f'{prefix}-step1')
    for n in range(2, 8):
        for _ in range(8):
            if find(r'^(Next|Run AI|Submit for approval)'):
                break
            scroll(1200, wait=0.6)
        label = tap(r'^(Next|Run AI)', wait=4)
        if n == 7:
            for _ in range(40):
                if find(r'High Alignment|Moderate Compromise|Critical Chemistry|Try AI again|Write it myself|Edit analysis'):
                    break
                time.sleep(3)
            time.sleep(3)
            dismiss_prompts()
        top()
        shot(f'{prefix}-step{n}')
        if n == 7:
            for k in range(1, 4):
                scroll(1500)
                shot(f'{prefix}-step7-{k}')
    # leave the consultation (kept as a draft on this phone)
    if find(r'^Exit'):
        tap(r'^Exit', wait=1.5)
    else:
        back(1.5)
    if find(r'Exit to Dashboard'):
        tap(r'Exit to Dashboard', wait=3)


if role == 'stylist':
    if parts != {'consult'}:
        login('stylist')
    step('today', lambda: (shot('app-stylist-today'), scroll(1100), shot('app-stylist-today-2')))
    step('calendar', lambda: (top(), tile('My calendar', 'app-stylist-calendar')))
    step('services', lambda: (top(), tile('My services', 'app-stylist-services')))
    step('leave', lambda: (top(), tile('My leave', 'app-stylist-leave')))
    step('clients', lambda: (tab('Clients'), top(), shot('app-stylist-clients'), scroll(1200), shot('app-stylist-clients-2')))
    step('academy', lambda: (tab('Academy'), shot('app-stylist-academy')))
    step('profile', lambda: (tab('Profile'), top(), shot('app-stylist-profile')))
    step('consult', lambda: consultation('app-cons'))
elif role == 'student':
    login('student')
    step('lessons', lambda: (shot('app-student-lessons')))
    step('practice', lambda: (tab('Practice'), shot('app-student-practice')))
    step('consult', lambda: (tab('Consult'), top(), shot('app-student-consult')))
    step('profile', lambda: (tab('Profile'), top(), shot('app-student-profile'), scroll(1200), shot('app-student-profile-2')))
elif role == 'manager':
    login('manager')
    step('salon', lambda: (shot('app-manager-salon'), scroll(1100), shot('app-manager-salon-2'), scroll(1100), shot('app-manager-salon-3')))
    step('bookings', lambda: (tab('Bookings'), shot('app-manager-bookings')))
    step('academy', lambda: (tab('Academy'), shot('app-manager-academy')))
    step('analytics', lambda: (tab('Analytics'), shot('app-manager-analytics'), scroll(1300), shot('app-manager-analytics-2')))
    step('tiles', lambda: (tab('Salon'), top(),
                           tile('Hours & chairs', 'app-manager-hours'), top(),
                           tile('Leave requests', 'app-manager-leave'), top(),
                           tile('Team', 'app-manager-team'), top(),
                           tile('Services', 'app-manager-services'), top(),
                           tile('Home banners', 'app-manager-banners'), top(),
                           tile('Roster', 'app-manager-roster')))
    step('profile', lambda: (tab('Profile'), top(), shot('app-manager-profile')))
elif role == 'admin':
    if 'nologin' not in parts:
        login('admin', workspace=r'System Administrator|Admin')
    parts.discard('nologin')
    step('platform', lambda: (shot('app-admin-platform'), scroll(1100), shot('app-admin-platform-2'), scroll(1100), shot('app-admin-platform-3')))
    step('users', lambda: (tab('Users'), shot('app-admin-users')))
    step('analytics', lambda: (tab('Analytics'), shot('app-admin-analytics')))
    step('tiles', lambda: (tab('Platform'), top(),
                           tile('Salons', 'app-admin-salons'), top(),
                           tile('Send message', 'app-admin-message'), top(),
                           tile('AI settings', 'app-admin-ai'), top(),
                           tile('Audit log', 'app-admin-audit')))
    step('profile', lambda: (tab('Profile'), top(), shot('app-admin-profile'), tap(r'^Switch', wait=2), shot('app-switch-role'), back()))
print('done')
