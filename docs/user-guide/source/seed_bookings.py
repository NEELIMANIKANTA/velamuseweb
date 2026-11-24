"""Bookings and leave on the THROWAWAY test server, so stylist/manager/client screens have a real-looking day."""
import datetime as dt, json, pathlib
from api import call, login, ADMIN

HERE = pathlib.Path(__file__).parent
GPW = json.loads((HERE / 'guide_users.json').read_text())['password']
ids = json.loads((HERE / 'guide_ids.json').read_text())
tok = {e: login(e, GPW) for e in ids}
adm = login()

services = call('GET', '/catalog/services?salonId=1', tok=tok['priya@velamuse.test'])
by_name = {s['name']: s for s in services}
print('some services:', list(by_name)[:8])


def pick(*names):
    for n in names:
        if n in by_name:
            return by_name[n]
    return services[0]


def book(client, service, day, stylist, prefer=None, notes=None):
    q = f"date={day}&stylistId={ids[stylist]}&salonId=1"
    av = call('GET', f"/catalog/services/{service['id']}/availability?{q}", tok=tok[client])
    slots = [s['time'] for s in (av.get('slots') or []) if s.get('available') and not s.get('past')] if isinstance(av, dict) else []
    if not slots:
        print('  no slots', client, service['name'], day, av if not isinstance(av, dict) else av.get('closed'))
        return None
    t = next((s for s in slots if prefer and s >= prefer), slots[0])
    b = call('POST', '/catalog/bookings', {'serviceId': service['id'], 'date': day, 'startTime': t, 'stylistId': ids[stylist],
                                           'salonId': 1, 'clientName': None, 'clientPhone': None, 'notes': notes, 'rescheduleOf': None}, tok=tok[client])
    ok = isinstance(b, dict) and b.get('bookingId')
    print('  book', client.split('@')[0], service['name'], day, t, 'ok' if ok else b)
    return b if ok else None


today = dt.date.today()
d = lambda n: (today + dt.timedelta(days=n)).isoformat()
M, J = 'maya@velamuse.test', 'jordan@velamuse.test'

existing = call('GET', '/catalog/bookings/mine', tok=tok['priya@velamuse.test'])
if isinstance(existing, list) and existing:
    print('bookings already staged:', len(existing))
else:
    cut = pick("Women's Precision Cut", 'Precision Cut', 'Signature Cut')
    hl = pick('Full Highlights', 'Balayage')
    blow = pick('Express Blowout', 'Blowout')
    men = pick("Classic Men's Cut", "Men's Cut")
    treat = pick('Curl Hydration Treatment', 'Deep Conditioning')
    today_list = [
        ('daniel@velamuse.test', men, M, '09:00', None),
        ('emma@velamuse.test', blow, M, '11:00', 'Big volume please, event tonight'),
        ('noah@velamuse.test', men, J, '12:00', None),
        ('ava@velamuse.test', treat, M, '14:00', None),
        ('priya@velamuse.test', cut, J, '16:00', None),
    ]
    made = {}
    for c, s, st, t, n in today_list:
        b = book(c, s, d(0), st, t, n)
        if b:
            made[c] = b
    for c, s, st, t, n, off in [
        ('priya@velamuse.test', hl, M, '10:00', 'Soft, lived-in brightness around the face', 3),
        ('priya@velamuse.test', blow, J, '15:00', None, 12),
        ('emma@velamuse.test', hl, M, '13:00', None, 1),
        ('daniel@velamuse.test', men, J, '10:00', None, 2),
        ('noah@velamuse.test', treat, M, '09:30', None, 4),
    ]:
        book(c, s, d(off), st, t, n)
    # Today's progress: Daniel done, Emma in the chair.
    for c, status in (('daniel@velamuse.test', ['IN_CHAIR', 'COMPLETED']), ('emma@velamuse.test', ['IN_CHAIR'])):
        b = made.get(c)
        if b:
            for s in status:
                r = call('POST', f"/catalog/bookings/{b['bookingId']}/status", {'status': s}, tok=tok[M])
                print('  status', c.split('@')[0], s, 'ok' if isinstance(r, dict) and 'HTTP' not in r else r)

# Leave requests waiting for approval.
mine = call('GET', '/leave/mine', tok=tok[M])
if not (isinstance(mine, list) and mine):
    print('leave maya', call('POST', '/leave', {'startDate': d(20), 'endDate': d(24), 'type': 'VACATION', 'reason': 'Family trip'}, tok=tok[M]) is not None)
    print('leave leo', call('POST', '/leave', {'startDate': d(8), 'endDate': d(8), 'type': 'PERSONAL', 'reason': 'Exam day'}, tok=tok['leo@velamuse.test']) is not None)
