"""Looks, product lines, packages, a studio membership and a stylist plan on the THROWAWAY test server."""
import json, pathlib
from api import call, login

HERE = pathlib.Path(__file__).parent
GPW = json.loads((HERE / 'guide_users.json').read_text())['password']
mgr = login('sofia@velamuse.test', GPW)
adm = login()
ok = lambda r: 'ok' if isinstance(r, dict) and 'HTTP' not in r else r

svc = call('GET', '/catalog/services?salonId=1', tok=mgr)
S = {s['name']: s for s in svc}
img = lambda n: S[n].get('imageUrl') or S[n].get('photoUrl')

# Product lines the studio stocks.
lines = [('Wella', 'Blondor Freelights', 'LIGHTENER'), ('Wella', 'Welloxon Perfect 20 vol', 'DEVELOPER'), ('Redken', 'Shades EQ Gloss', 'COLOR'),
         ('Olaplex', 'No.1 Bond Multiplier', 'BOND_CARE'), ('Davines', 'OI Oil', 'CARE'), ('K18', 'Leave-in Molecular Repair Mask', 'BOND_CARE')]
print('product lines', ok(call('PUT', '/product-lines/1', {'lines': [{'brand': b, 'line': l, 'category': c} for b, l, c in lines]}, tok=mgr)))

# Style gallery looks (pictures reuse the sample service photos).
existing = call('GET', '/styles?salonId=1', tok=mgr)
if not (isinstance(existing, list) and existing):
    looks = [('Sun-kissed balayage', 'Balayage & Gloss', 'Color', 'Women', 'Long', 'balayage, caramel, lived-in', 'Soft caramel ribbons that grow out gracefully.'),
             ('Glossy face-frame', 'Gloss & Tone Refresh', 'Color', 'Women', 'Medium', 'gloss, face framing, shine', 'Brightness around the face with a mirror shine.'),
             ('Textured bob', 'Bob & Lob Cut', 'Haircut', 'Women', 'Short', 'bob, texture, chin length', 'A soft, swingy bob with movement.'),
             ('Beach waves', 'Beach Waves Styling', 'Styling', 'Women', 'Long', 'waves, beachy, volume', 'Loose, undone waves for any day.'),
             ('Defined curls', 'Curl Defining Cut', 'Texture & curls', 'Unisex', 'Medium', 'curls, definition, coils', 'Shape that lets every curl sit right.'),
             ('Classic taper', "Classic Men's Cut", "Men's grooming", 'Men', 'Short', 'taper, fade, classic', 'Clean taper with a natural finish.')]
    for i, (t, s, cat, aud, ln, tags, desc) in enumerate(looks):
        r = call('POST', '/styles', {'salonId': 1, 'title': t, 'imageUrl': img(s), 'category': cat, 'audience': aud, 'length': ln,
                                     'tags': tags, 'description': desc, 'active': True, 'sortOrder': i}, tok=mgr)
        print('look', t, ok(r))

# Packages.
pk = call('GET', '/packages/manage?salonId=1', tok=mgr)
for body in [
    {'salonId': 1, 'name': 'Color & Care Day', 'description': 'Balayage with a deep hydration mask, in one visit.', 'imageUrl': img('Balayage & Gloss'),
     'kind': 'BUNDLE', 'items': [{'serviceId': S['Balayage & Gloss']['id'], 'quantity': 1}, {'serviceId': S['Deep Hydration Mask']['id'], 'quantity': 1}],
     'price': 205, 'validDays': None, 'active': True, 'sortOrder': 1},
    {'salonId': 1, 'name': 'Blowout Club (5 visits)', 'description': 'Five express blowouts to use within four months.', 'imageUrl': img('Express Blowout'),
     'kind': 'PREPAID', 'items': [{'serviceId': S['Express Blowout']['id'], 'quantity': 5}], 'price': 170, 'validDays': 120, 'active': True, 'sortOrder': 2},
]:
    print('package', body['name'], ok(call('POST', '/packages', body, tok=mgr)))

# A studio membership (sold by the flagship studio) and a stylist plan.
print('membership', ok(call('POST', '/billing/plans', {
    'name': 'Flagship Insider', 'description': 'Member pricing and priority booking at the flagship studio.', 'audience': 'CLIENT',
    'price': 29, 'currency': None, 'interval': 'MONTH', 'trialDays': 14, 'seatPricing': None, 'seatLimit': None, 'features': [],
    'active': True, 'sortOrder': 1, 'salonId': 1, 'discountPercent': 10, 'waiveDeposit': True, 'bookAheadDays': 30,
    'perksText': 'Free fringe trims between visits\nComplimentary gloss on your birthday month'}, tok=mgr)))
print('stylist plan', ok(call('POST', '/billing/plans', {
    'name': 'Stylist Pro', 'description': 'Unlimited guided consultations with AI analysis.', 'audience': 'INDIVIDUAL',
    'price': 39, 'currency': None, 'interval': 'MONTH', 'trialDays': 14, 'seatPricing': None, 'seatLimit': None, 'features': None,
    'active': True, 'sortOrder': 1, 'salonId': None, 'discountPercent': None, 'waiveDeposit': None, 'bookAheadDays': None, 'perksText': None}, tok=adm)))
