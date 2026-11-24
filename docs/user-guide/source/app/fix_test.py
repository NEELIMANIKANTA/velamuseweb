"""Phone test of the two app fixes (test copy, local test server)."""
import json
from phone import *

st = json.load(open(HERE / 'cash_test.json'))
ok = []


def check(name, cond):
    ok.append(bool(cond))
    print(('PASS ' if cond else 'FAIL ') + name, flush=True)


def tab(name):
    dismiss_prompts()
    tap('^' + name + '(\\n' + name + ')?$', wait=2.5)


def safe_tap(pattern):
    """Scroll until the item sits well above the floating bottom bar, then tap it."""
    for _ in range(3):
        scroll(-1500, wait=0.4)
    for _ in range(12):
        h = find(pattern)
        if h and 200 < h[0][1][3] < 1950:
            break
        scroll(450)
    h = find(pattern)
    tap_xy(*center(h[0][1]), wait=3)



# ---- stylist: cash on My calendar
row = [h for h in nodes() if 'Noah Patel' in h[0] and 'Booked' in h[0]][0]
tap_xy(row[1][2] - 90, (row[1][1] + row[1][3]) // 2, wait=1.5)
shot('fix-cash-menu')
check('menu offers "Mark paid in cash"', find(r'^Mark paid in cash$'))
tap(r'^Mark paid in cash$', wait=1.5)
shot('fix-cash-dialog')
check('cash window suggests $65.00', find(r'65\.00'))
tap(r'^Record cash payment$', wait=3)
shot('fix-calendar-after')
check('visit now shows "Paid $65 cash"', find(r'Paid \$65(\.00)? cash'))
back(); back()

# ---- admin: shortcuts
login('admin', workspace=r'System Administrator|Admin')
if find(r'^System Administrator'):
    tap(r'^System Administrator', wait=4)
dismiss_prompts()
safe_tap(r'^AI settings')
shot('fix-admin-ai')
check('AI settings tile opens AI settings', find(r'AI|Gemini|Provider') and not find(r'User Management'))
back(1.5)
safe_tap(r'^Audit log')
shot('fix-admin-audit')
check('Audit log tile opens the audit log', find(r'Audit') and not find(r'ACTIVE PERSONA'))
back(1.5)
tab('Profile')
safe_tap(r'Platform Services Menu Hub')
shot('fix-admin-menuhub')
check('Platform Services Menu Hub opens More tools', find(r'^Services') and not find(r'Salon Analytics'))
safe_tap(r'^Services')
shot('fix-admin-services')
check('More tools > Services opens the services screen', find(r'Services') and not find(r'ACTIVE PERSONA'))
back(1.5); back(1.5)
tab('Profile')
safe_tap(r'Salon Services Master Catalog')
shot('fix-admin-catalog')
check('Salon Services Master Catalog opens the services screen', not find(r'ADMINISTRATOR COMMAND SHORTCUTS'))
back(1.5)
print(f'{sum(ok)}/{len(ok)} passed')
