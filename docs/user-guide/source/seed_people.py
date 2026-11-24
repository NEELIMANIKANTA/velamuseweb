"""Stage a realistic salon on the THROWAWAY local test server for guide screenshots. Re-runnable."""
import datetime as dt, json, pathlib, secrets, string
from api import call, login, wait_up, ADMIN, PW

HERE = pathlib.Path(__file__).parent
CRED = HERE / 'guide_users.json'  # test-only logins for the staged people (never printed)
if CRED.exists():
    GPW = json.loads(CRED.read_text())['password']
else:
    GPW = 'Gd-' + ''.join(secrets.choice(string.ascii_letters + string.digits) for _ in range(14)) + '!'
    CRED.write_text(json.dumps({'password': GPW}))

PEOPLE = [
    ('Sofia Reyes', 'sofia@velamuse.test', ['ROLE_MANAGER'], 1),
    ('Maya Lopez', 'maya@velamuse.test', ['ROLE_STYLIST'], 1),
    ('Jordan Blake', 'jordan@velamuse.test', ['ROLE_STYLIST'], 1),
    ('Leo Chen', 'leo@velamuse.test', ['ROLE_STUDENT'], 1),
    ('Priya Sharma', 'priya@velamuse.test', ['ROLE_CLIENT'], None),
    ('Daniel Kim', 'daniel@velamuse.test', ['ROLE_CLIENT'], None),
    ('Emma Wilson', 'emma@velamuse.test', ['ROLE_CLIENT'], None),
    ('Noah Patel', 'noah@velamuse.test', ['ROLE_CLIENT'], None),
    ('Ava Johnson', 'ava@velamuse.test', ['ROLE_CLIENT'], None),
]

assert wait_up(), 'server not up'
adm = login()
assert adm, 'admin login failed'


def users():
    r = call('GET', '/users?size=200', tok=adm)
    return r.get('users', []) if isinstance(r, dict) else r


ids = {}
existing = {u['email']: u for u in users()}
for name, email, roles, salon in PEOPLE:
    if email in existing:
        ids[email] = existing[email]['userId']
        continue
    body = {'fullName': name, 'email': email, 'password': GPW, 'countryCode': '+1', 'roles': roles}
    if salon:
        body['salonId'] = salon
    r = call('POST', '/users', body, tok=adm)
    print('create', name, 'ok' if isinstance(r, dict) and r.get('userId') else r)
    if isinstance(r, dict) and r.get('userId'):
        ids[email] = r['userId']

tok = {e: login(e, GPW) for _, e, _, _ in PEOPLE}
print('logins ok:', sum(1 for v in tok.values() if v), '/', len(tok))

# Licenses for the stylists, verified by the admin.
for e, num in (('maya@velamuse.test', 'CO-448120'), ('jordan@velamuse.test', 'CO-517734')):
    call('PUT', '/users/me/license', {'licenseNumber': num, 'licenseState': 'NY', 'licenseExpiry': '2028-06-30'}, tok=tok[e])
    r = call('POST', f'/users/{ids[e]}/license/verify', tok=adm)
    print('verify', e, 'ok' if isinstance(r, dict) and 'HTTP' not in r else r)

# Leo's mentor is Maya.
print('mentor', call('PUT', f"/leave/mentors/{ids['leo@velamuse.test']}", {'mentorUserId': ids['maya@velamuse.test']}, tok=adm) is not None)

(HERE / 'guide_ids.json').write_text(json.dumps(ids, indent=1))
svc = call('GET', '/catalog/services?salonId=1', tok=tok['priya@velamuse.test'])
print('services at studio 1:', len(svc) if isinstance(svc, list) else svc)
