"""Photo tests against the LOCAL test server: attach real photos to the core prompt and score the answers.
usage: python run_img.py imgprompts.json label [repeats]"""
import base64, concurrent.futures as cf, json, pathlib, re, sys, time
from PIL import Image
import io

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'guide'))
import api  # noqa: E402

HERE = pathlib.Path(__file__).parent
cases = json.load(open(sys.argv[1], encoding='utf-8'))
label, repeats = sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 2
tok = api.login()
assert tok


def b64(stem):
    im = Image.open(HERE / 'photos' / f'{stem}.jpg').convert('RGB')
    im.thumbnail((1024, 1024))  # the app sends resized JPEGs too
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=85)
    return base64.b64encode(buf.getvalue()).decode()


IMG = {s: b64(s) for c in cases for s in c['photos']}


def one(case, n):
    t = time.time()
    r = api.call('POST', '/ai/consultation/evaluate', {'prompt': case['core'], 'images': [IMG[s] for s in case['photos']],
                                                      'photoConsent': True, 'consultationId': f'IMG-{label}-{case["id"]}-{n}'}, tok)
    return {'id': case['id'], 'n': n, 'core': r, 'sec': round(time.time() - t, 1)}


def text(x):
    return json.dumps(x, ensure_ascii=False).lower() if x is not None else ''


def grade(case, core):
    if not isinstance(core, dict) or 'HTTP' in core:
        return {'error': str(core)[:160]}
    parts = {'image': text(core.get('imageAnalysis')),
             'flags': text(core.get('detectedConflicts')) + ' ' + text(core.get('issuesPresent'))}
    parts['any'] = parts['image'] + ' ' + parts['flags'] + ' ' + text(core.get('consultationSummary')) + ' ' + text(core.get('whatToDoToday'))
    got = lambda e: re.search(e['re'], parts[e.get('where', 'any')])  # noqa: E731
    return {'caught': [e['name'] for e in case['expect'] if got(e)], 'missed': [e['name'] for e in case['expect'] if not got(e)],
            'wrong': [e['name'] for e in case['mustNot'] if got(e)], 'image': core.get('imageAnalysis')}


jobs = [(c, n) for c in cases for n in range(1, repeats + 1)]
with cf.ThreadPoolExecutor(3) as ex:
    results = list(ex.map(lambda j: one(*j), jobs))
by = {c['id']: c for c in cases}
tot = {'ok': 0, 'all': 0, 'wrong': 0, 'err': 0}
for r in sorted(results, key=lambda r: (r['id'], r['n'])):
    g = grade(by[r['id']], r['core']); r['grade'] = g
    if 'error' in g:
        tot['err'] += 1; print(f"{r['id']:<22} #{r['n']} ERROR {g['error']}"); continue
    n = len(by[r['id']]['expect']); tot['ok'] += len(g['caught']); tot['all'] += n; tot['wrong'] += len(g['wrong'])
    print(f"{r['id']:<22} #{r['n']} {len(g['caught'])}/{n} {r['sec']}s"
          f"{'  missed: ' + '; '.join(g['missed']) if g['missed'] else ''}{'  WRONG: ' + '; '.join(g['wrong']) if g['wrong'] else ''}")
json.dump(results, open(HERE / f'results_img_{label}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f"\n[{label}] photo checks passed {tot['ok']}/{tot['all']} | wrong answers {tot['wrong']} | errors {tot['err']}")
