"""Tiny client for the THROWAWAY local test server (127.0.0.1:18090) used to stage guide screenshots."""
import json, pathlib, re, sys, time, urllib.error, urllib.request

sys.stdout.reconfigure(encoding='utf-8')
SP = pathlib.Path(__file__).resolve().parent.parent
PW = re.search(r'PW\s*=\s*"([^"]+)"', (SP / 'seed_test.py').read_text()).group(1)
BASE = 'http://127.0.0.1:18090/api/v1'
ADMIN = 'bootstrap@vela.test'


def call(method, path, body=None, tok=None, raw=False):
    req = urllib.request.Request(BASE + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={'Content-Type': 'application/json', **({'Authorization': 'Bearer ' + tok} if tok else {})})
    try:
        r = json.load(urllib.request.urlopen(req, timeout=180))
        return r if raw else (r.get('data') if isinstance(r, dict) and 'data' in r else r)
    except urllib.error.HTTPError as e:
        try:
            return {'HTTP': e.code, **json.load(e)}
        except Exception:
            return {'HTTP': e.code}


def wait_up():
    for _ in range(120):
        try:
            urllib.request.urlopen('http://127.0.0.1:18090/', timeout=3)
            return True
        except urllib.error.HTTPError:
            return True
        except Exception:
            time.sleep(2)
    return False


def login(email=ADMIN, pw=PW, device='GUIDE'):
    r = call('POST', '/auth/login', {'email': email, 'password': pw, 'deviceUniqueId': device + '-' + email, 'deviceName': 'Guide',
                                      'deviceModel': 'Script', 'deviceType': 'WEB', 'osVersion': '1', 'appVersion': '1'})
    return r.get('token') if isinstance(r, dict) else None
