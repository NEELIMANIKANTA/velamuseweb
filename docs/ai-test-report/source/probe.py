"""Time one plan half for one test client on the local test server (old vs new prompt)."""
import json, sys, time, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'guide'))
import api
tok = api.login()
for f in sys.argv[2:]:
    c = next(x for x in json.load(open(f, encoding='utf-8')) if x['id'] == sys.argv[1])
    t = time.time()
    r = api.call('POST', '/ai/consultation/evaluate', {'prompt': c['plan'], 'images': [], 'photoConsent': False, 'consultationId': 'PROBE'}, tok)
    ok = 'HTTP' not in r
    size = len(json.dumps(r)) if ok else 0
    print(f"{f:22} {time.time()-t:5.1f}s {'ok' if ok else 'FAILED'} answer {size} chars", flush=True)
