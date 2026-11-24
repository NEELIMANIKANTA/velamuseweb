"""Client screens on the phone (test copy of the app, local test server)."""
import traceback
from phone import *


def step(name, fn):
    try:
        dismiss_prompts()
        fn()
    except Exception as e:
        print('  ! step failed:', name, str(e)[:160], flush=True)


def tab(name):
    dismiss_prompts()
    tap('^' + name + '(\\n' + name + ')?$', wait=2.5)


def home_top():
    tab('Home')
    for _ in range(3):
        scroll(-1500, wait=0.6)


import sys
if 'skip-home' not in sys.argv:
    fresh_start()
    shot('app-signin')
    login('client')
    shot('app-client-home')
    scroll(1300); shot('app-client-home-2')
    scroll(1300); shot('app-client-home-3')


def service_and_book():
    home_top()
    for _ in range(6):
        if find(r'Balayage & Gloss') and not find(r'NEXT VISIT.*Balayage'):
            break
        scroll(900)
    hits = [h for h in find(r'Balayage & Gloss') if 'NEXT VISIT' not in h[0]]
    tap_xy(*center(hits[0][1]), wait=3)
    shot('app-client-service')
    tap(r'^Book', wait=3)
    shot('app-client-book-1')
    scroll(700)
    days = [h for h in nodes() if re.match(r'^(MON|TUE|WED|THU|FRI|SAT|Mon|Tue|Wed|Thu|Fri|Sat)\b', h[0])]
    if len(days) > 4:
        tap_xy(*center(days[4][1]), wait=2.5)
    times = [h for h in nodes() if re.match(r'^\d{1,2}:\d{2} (AM|PM)$', h[0])]
    if times:
        tap_xy(*center(times[min(2, len(times) - 1)][1]), wait=1.5)
    shot('app-client-book-2')
    scroll(900)
    shot('app-client-book-3')
    if find(r'^Pay at the studio$'):
        tap(r'^Pay at the studio$', wait=1.2)
        shot('app-client-book-pay')
    back(); back()


step('service/book', service_and_book)
step('bookings', lambda: (tab('Bookings'), shot('app-client-bookings')))


def journey():
    tab('Journey')
    shot('app-client-journey')
    scroll(900)
    shot('app-client-journey-2')
    if find(r'View signed record'):
        tap(r'View signed record', wait=3)
        shot('app-client-record')
        back()


step('journey', journey)


def profile():
    tab('Profile')
    shot('app-client-profile')
    scroll(1200)
    shot('app-client-profile-2')
    scroll(-1200)
    if find(r'^Inspiration'):
        tap(r'^Inspiration', wait=3)
        shot('app-client-inspiration')
        if find(r'Style gallery'):
            tap(r'Style gallery', wait=3)
            shot('app-client-gallery')
        back()
    if find(r'^Membership'):
        tap(r'^Membership', wait=3)
        shot('app-client-membership')
        back()


step('profile', profile)


def notes():
    tab('Home')
    home_top()
    tap(r'^Notifications', wait=3)
    shot('app-notifications')
    back()


step('notifications', notes)
print('done')
