"""Drive the Android emulator for app-guide screenshots (adb + uiautomator). Test copy of the app only."""
import pathlib, re, subprocess, sys, time, xml.etree.ElementTree as ET

sys.stdout.reconfigure(encoding='utf-8')
ADB = r'C:\Users\Admin\AppData\Local\Android\Sdk\platform-tools\adb.exe'
HERE = pathlib.Path(__file__).parent
SHOTS = HERE / 'shots'
SHOTS.mkdir(exist_ok=True)
PKG = None


SERIAL = 'ZD222846YB'


def adb(*args, binary=False, timeout=60):
    r = subprocess.run([ADB, '-s', SERIAL, *args], capture_output=True, timeout=timeout)
    return r.stdout if binary else r.stdout.decode('utf-8', 'replace')


def sh(cmd, timeout=60):
    return adb('shell', cmd, timeout=timeout)


def wait_boot(limit=300):
    t = time.time()
    while time.time() - t < limit:
        if sh('getprop sys.boot_completed').strip() == '1':
            return True
        time.sleep(3)
    return False


def nodes():
    """All on-screen nodes: (label, (x0,y0,x1,y1), node attrs)."""
    for _ in range(3):
        sh('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1')
        raw = adb('exec-out', 'cat /sdcard/ui.xml')
        if raw.strip().startswith('<?xml'):
            break
        time.sleep(1)
    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        return []
    out = []
    for n in root.iter('node'):
        label = (n.get('text') or '') + ('\n' + n.get('content-desc') if n.get('content-desc') else '')
        b = re.findall(r'\d+', n.get('bounds', '[0,0][0,0]'))
        out.append((label.strip(), tuple(map(int, b)), n.attrib))
    return out


def find(pattern, exact=False, clickable_first=True):
    rx = re.compile(pattern if not exact else '^' + re.escape(pattern) + '$', re.I | re.S)
    hits = [(l, b, a) for l, b, a in nodes() if l and rx.search(l)]
    if clickable_first:
        hits.sort(key=lambda h: h[2].get('clickable') != 'true')
    return hits


def tap_xy(x, y, wait=1.2):
    sh(f'input tap {x} {y}')
    time.sleep(wait)


def tap(pattern, exact=False, n=0, wait=1.4):
    hits = find(pattern, exact)
    if len(hits) <= n:
        raise LookupError(f'not found: {pattern}')
    x0, y0, x1, y1 = hits[n][1]
    tap_xy((x0 + x1) // 2, (y0 + y1) // 2, wait)
    return hits[n][0]


def exists(pattern, exact=False):
    return bool(find(pattern, exact))


def wait_for(pattern, limit=30, exact=False):
    t = time.time()
    while time.time() - t < limit:
        if find(pattern, exact):
            return True
        time.sleep(1.5)
    return False


def type_text(s):
    # adb input needs spaces as %s and some characters escaped
    esc = s.replace('\\', '\\\\').replace(' ', '%s').replace("'", "\\'").replace('"', '\\"').replace('&', '\\&') \
        .replace('(', '\\(').replace(')', '\\)').replace('!', '\\!').replace('@', '\\@').replace('<', '\\<').replace('>', '\\>')
    sh(f"input text '{esc}'" if False else f'input text {esc}')
    time.sleep(0.6)


def fill(field_pattern, value, n=0):
    tap(field_pattern, n=n, wait=0.8)
    sh('input keyevent KEYCODE_MOVE_END')
    for _ in range(3):
        sh('input keyevent --longpress KEYCODE_DEL')
    type_text(value)


def back(wait=1.2):
    sh('input keyevent KEYCODE_BACK')
    time.sleep(wait)


def hide_keyboard():
    if 'mInputShown=true' in sh('dumpsys input_method | grep mInputShown'):
        back(0.8)


def scroll(dy=900, x=540, y0=1800, ms=450, wait=1.2):
    sh(f'input swipe {x} {y0} {x} {y0 - dy} {ms}')
    time.sleep(wait)


def shot(name, wait=0.8):
    time.sleep(wait)
    png = adb('exec-out', 'screencap -p', binary=True, timeout=60)
    p = SHOTS / f'{name}.png'
    p.write_bytes(png)
    print('  saved', p.name, flush=True)
    return p


def labels():
    return [l.replace('\n', ' | ')[:80] for l, b, a in nodes() if l]


def by_class(cls):
    return [(l, b, a) for l, b, a in nodes() if a.get('class') == cls]


def center(b):
    return ((b[0] + b[2]) // 2, (b[1] + b[3]) // 2)


import json as _json, re as _re
_G = HERE.parent / 'guide'
GPW = _json.loads((_G / 'guide_users.json').read_text())['password']
APW = _re.search(r'PW\s*=\s*"([^"]+)"', (HERE.parent / 'seed_test.py').read_text()).group(1)
WHO = {'client': ('priya@velamuse.test', GPW), 'stylist': ('maya@velamuse.test', GPW), 'student': ('leo@velamuse.test', GPW),
       'manager': ('sofia@velamuse.test', GPW), 'admin': ('bootstrap@vela.test', APW)}
APP = 'com.velamuse.app'


def fresh_start():
    sh(f'pm clear {APP}')
    adb('reverse', 'tcp:18090', 'tcp:18090')
    sh('input keyevent KEYCODE_WAKEUP')
    sh(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1')
    wait_for('Sign In', 40)
    time.sleep(1.5)


def dismiss_prompts(rounds=4):
    for _ in range(rounds):
        hit = False
        for pat in [r'^Not now$', r"^Don.t allow$", r'^Skip$', r'^Later$']:
            if find(pat):
                tap(pat, wait=1.5)
                hit = True
        if not hit:
            return


def login(role, workspace=None):
    email, pw = WHO[role]
    fresh_start()
    fields = by_class('android.widget.EditText')
    tap_xy(*center(fields[0][1]), wait=0.6)
    type_text(email)
    fields = by_class('android.widget.EditText')
    tap_xy(*center(fields[1][1]), wait=0.6)
    type_text(pw)
    hide_keyboard()
    boxes = by_class('android.widget.CheckBox') or [h for h in nodes() if h[2].get('checkable') == 'true']
    agree = boxes[-1]
    if agree[2].get('checked') != 'true':
        tap_xy(*center(agree[1]), wait=0.6)
    hits = [h for h in find(r'^Sign In$') if h[2].get('clickable') == 'true'] or find(r'^Sign In$')
    tap_xy(*center(hits[-1][1]), wait=4)
    if workspace and wait_for('Select Workspace', 15):
        tap(workspace, wait=3)
    time.sleep(2)
    dismiss_prompts()
    time.sleep(1)
