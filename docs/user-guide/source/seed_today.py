"""Bookings for the salon's own today (America/New_York) on the THROWAWAY test server."""
import datetime as dt, json, pathlib

from api import call, login

HERE = pathlib.Path(__file__).parent
GPW = json.loads((HERE / 'guide_users.json').read_text())['password']
ids = json.loads((HERE / 'guide_ids.json').read_text())
tok = {e: login(e, GPW) for e in ids}
services = {s['name']: s for s in call('GET', '/catalog/services?salonId=1', tok=tok['priya@velamuse.test'])}
day = dt.datetime.now(dt.timezone(dt.timedelta(hours=-5))).date().isoformat()
print('salon today:', day)
M, J = 'maya@velamuse.test', 'jordan@velamuse.test'

plan = [
        ('noah@velamuse.test', "Classic Men's Cut", J, None),
        ('emma@velamuse.test', 'Gloss & Tone Refresh', M, 'Warmer tone than last time'),
        ('daniel@velamuse.test', 'Scalp Detox Treatment', M, None),
        ('priya@velamuse.test', 'Deep Hydration Mask', J, None)]
made = []
for c, sname, st, notes in plan:
    s = services.get(sname) or next(iter(services.values()))
    av = call('GET', f"/catalog/services/{s['id']}/availability?date={day}&stylistId={ids[st]}&salonId=1", tok=tok[c])
    slots = [x['time'] for x in (av.get('slots') or []) if x.get('available') and not x.get('past')] if isinstance(av, dict) else []
    if not slots:
        print('  no slots', c, sname)
        continue
    t = slots[min(len(slots) - 1, len(made) * 2)]
    b = call('POST', '/catalog/bookings', {'serviceId': s['id'], 'date': day, 'startTime': t, 'stylistId': ids[st], 'salonId': 1,
                                           'clientName': None, 'clientPhone': None, 'notes': notes, 'rescheduleOf': None}, tok=tok[c])
    ok = isinstance(b, dict) and b.get('bookingId')
    print('  book', c.split('@')[0], sname, t, 'ok' if ok else b)
    if ok:
        made.append(b)
if made:
    r = call('POST', f"/catalog/bookings/{made[0]['bookingId']}/status", {'status': 'IN_PROGRESS'}, tok=tok[M])
    print('  first one in chair:', 'ok' if isinstance(r, dict) and 'HTTP' not in r else r)
