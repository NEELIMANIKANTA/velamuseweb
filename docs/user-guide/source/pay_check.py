"""Cash + Stripe test-mode checks on the THROWAWAY test server. The Stripe TEST key comes from the STRIPE_TEST_SK
environment variable for this run only (never written to disk, never printed)."""
import datetime as dt, json, os, pathlib
from api import call, login, wait_up

HERE = pathlib.Path(__file__).parent
GPW = json.loads((HERE / 'guide_users.json').read_text())['password']
SK = os.environ.get('STRIPE_TEST_SK', '')
assert SK.startswith('sk_test_'), 'need a Stripe TEST key'
assert wait_up()
adm, cli, sty = login(), login('priya@velamuse.test', GPW), login('maya@velamuse.test', GPW)
ids = json.loads((HERE / 'guide_ids.json').read_text())
res = []


def check(name, ok, info=''):
    res.append(bool(ok))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{str(info)[:240]}]' if not ok else ''), flush=True)


st = call('PUT', '/billing/studios/1', {'secretKey': SK, 'bookingMode': 'DEPOSIT', 'depositType': 'PERCENT', 'depositValue': 20, 'allowCash': True}, tok=adm)
check('admin saves studio Stripe key + 20% deposit + cash', isinstance(st, dict) and st.get('hasSecretKey') and st.get('allowCash') is True and st.get('mode') == 'test',
      {k: st.get(k) for k in ('hasSecretKey', 'allowCash', 'mode', 'bookingMode')} if isinstance(st, dict) else st)
t = call('POST', '/billing/studios/1/test', tok=adm)
check('Stripe accepts the studio key', isinstance(t, dict) and t.get('success'), t)

pv = call('GET', '/billing/booking-preview?salonId=1&price=185', tok=cli)
check('preview: 20% deposit, cash allowed', pv.get('required') and abs(pv.get('amount', 0) - 37) < 0.01 and pv.get('cashAllowed') is True, pv)

svc = {s['name']: s for s in call('GET', '/catalog/services?salonId=1', tok=cli)}
s = svc['Balayage & Gloss']
day = (dt.date.today() + dt.timedelta(days=9)).isoformat()
av = call('GET', f"/catalog/services/{s['id']}/availability?date={day}&stylistId={ids['maya@velamuse.test']}&salonId=1", tok=cli)
slots = [x['time'] for x in av['slots'] if x.get('available') and not x.get('past')]


def book(t, cash):
    return call('POST', '/catalog/bookings', {'serviceId': s['id'], 'date': day, 'startTime': t, 'stylistId': ids['maya@velamuse.test'], 'salonId': 1,
                                              'clientName': None, 'clientPhone': None, 'notes': None, 'rescheduleOf': None, 'payAtStudio': cash}, tok=cli)


b1 = book(slots[0], True)
check('client books choosing "pay at the studio": confirmed, nothing to pay online',
      b1.get('paymentStatus') == 'AT_STUDIO' and not (b1.get('payment') or {}).get('required') and b1.get('status') == 'CONFIRMED', b1)
b2 = book(slots[6], False)
pay = b2.get('payment') or {}
check('client books paying online: Stripe test checkout link', b2.get('paymentStatus') == 'PENDING' and str(pay.get('url', '')).startswith('https://checkout.stripe.com'),
      {k: b2.get(k) for k in ('paymentStatus', 'status')} | {'url': str(pay.get('url'))[:40]})
(HERE / 'pay_state.json').write_text(json.dumps({'card_booking': b2.get('bookingId'), 'url': pay.get('url')}))

c1 = call('POST', f"/catalog/bookings/{b1['bookingId']}/cash", {'amount': 185}, tok=sty)
check('stylist marks the studio booking paid in cash', c1.get('paymentStatus') == 'PAID' and c1.get('paymentMethod') == 'CASH' and c1.get('paidAmount') == 185, c1)
again = call('POST', f"/catalog/bookings/{b1['bookingId']}/cash", {'amount': 185}, tok=sty)
check('cannot record cash twice', isinstance(again, dict) and again.get('HTTP') == 400, again)
bad = call('POST', f"/catalog/bookings/{b2['bookingId']}/cash", {'amount': 0}, tok=sty)
check('cash amount must be more than 0', isinstance(bad, dict) and bad.get('HTTP') == 400, bad)
cl = call('POST', f"/catalog/bookings/{b2['bookingId']}/cash", {'amount': 10}, tok=cli)
check('a client cannot mark their own booking paid', isinstance(cl, dict) and cl.get('HTTP') in (401, 403), cl)

# Cash off: paying online is required, "pay at the studio" is ignored.
call('PUT', '/billing/studios/1', {'allowCash': False}, tok=adm)
pv2 = call('GET', '/billing/booking-preview?salonId=1&price=185', tok=cli)
check('cash off: preview says no cash', pv2.get('cashAllowed') is False, pv2)
b3 = book(slots[3], True)
check('cash off: asking to pay at the studio still requires online payment', b3.get('paymentStatus') == 'PENDING', {k: b3.get(k) for k in ('paymentStatus',)})
call('PUT', '/billing/studios/1', {'allowCash': True}, tok=adm)
if b3.get('bookingId'):
    call('POST', f"/catalog/bookings/{b3['bookingId']}/status", {'status': 'CANCELLED'}, tok=cli)
print(f'{sum(res)}/{len(res)} passed')
