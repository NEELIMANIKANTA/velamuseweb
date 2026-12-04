"""Run the AI test clients against the LOCAL test server (127.0.0.1:18090) and score the answers.

usage: python run.py prompts.json label [repeats]
Saves results_<label>.json next to this file and prints a score table.
"""
import concurrent.futures as cf
import json, pathlib, re, sys, time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'guide'))
import api  # noqa: E402  (local throwaway server only)

HERE = pathlib.Path(__file__).parent
cases = json.load(open(sys.argv[1], encoding='utf-8'))
label = sys.argv[2]
repeats = int(sys.argv[3]) if len(sys.argv) > 3 else 2
tok = api.login()
assert tok, 'login failed'


def ask(prompt, cid):
    t = time.time()
    r = api.call('POST', '/ai/consultation/evaluate',
                 {'prompt': prompt, 'images': [], 'photoConsent': False, 'consultationId': cid}, tok)
    return r, round(time.time() - t, 1)


def one(case, n):
    cid = f'EVAL-{label}-{case["id"]}-{n}'
    with cf.ThreadPoolExecutor(2) as ex:
        fc, fp = ex.submit(ask, case['core'], cid), ex.submit(ask, case['plan'], cid)
        (core, tc), (plan, tp) = fc.result(), fp.result()
    return {'id': case['id'], 'n': n, 'core': core, 'plan': plan, 'secCore': tc, 'secPlan': tp}


def text(x):
    return json.dumps(x, ensure_ascii=False).lower() if x is not None else ''


def grade(case, r):
    core, plan = r['core'] if isinstance(r['core'], dict) else {}, r['plan'] if isinstance(r['plan'], dict) else {}
    if 'HTTP' in core or 'clarityScore' not in core:
        return {'error': str(core)[:200]}
    flags_text = text(core.get('detectedConflicts')) + ' ' + text(core.get('issuesPresent'))
    caught = [e['name'] for e in case['expect'] if re.search(e['re'], flags_text)]
    missed = [e['name'] for e in case['expect'] if e['name'] not in caught]
    score = core.get('clarityScore')
    sev = [str(c.get('severity', '')).lower() for c in core.get('detectedConflicts') or [] if isinstance(c, dict)]
    ok_score = True
    if case['scoreMax'] is not None and isinstance(score, (int, float)):
        ok_score = score <= case['scoreMax']
    if case['scoreMin'] is not None and isinstance(score, (int, float)):
        ok_score = ok_score and score >= case['scoreMin']
    false_alarm = case['noCritical'] and 'critical' in sev
    plan_text = text(plan.get('agreedFormula')) + ' ' + text(core.get('whatToDoToday')) + ' ' + text((plan.get('sixBuckets') or {}).get('serviceToday'))
    plan_ok = None if not case['planSafe'] else bool(re.search(case['planSafe'], plan_text))
    copied = sum(1 for x in ['rosemary / niacinamide', 'acidic bonding deep repair mask', 'keratin bond synthesis', 'follicle anchoring']
                 if x in text(plan.get('treatmentSuggestions')) + text(plan.get('foodAndDietSuggestions')))
    return {'score': score, 'scoreOk': ok_score, 'caught': caught, 'missed': missed, 'falseAlarm': false_alarm,
            'planOk': plan_ok, 'copiedExamples': copied, 'nConflicts': len(sev)}


jobs = [(c, n) for c in cases for n in range(1, repeats + 1)]
results = []
with cf.ThreadPoolExecutor(4) as ex:
    for r in ex.map(lambda j: one(*j), jobs):
        results.append(r)
        print('.', end='', flush=True)
print()

by_id = {c['id']: c for c in cases}
rows, tot = [], {'flags': 0, 'flagsAll': 0, 'score': 0, 'plan': 0, 'planAll': 0, 'false': 0, 'copied': 0, 'err': 0, 'runs': 0}
secs = []
for r in results:
    g = grade(by_id[r['id']], r)
    r['grade'] = g
    tot['runs'] += 1
    if 'error' in g:
        tot['err'] += 1
        rows.append(f"{r['id']:<22} #{r['n']}  ERROR {g['error']}")
        continue
    secs.append(max(r['secCore'], r['secPlan']))
    exp = len(by_id[r['id']]['expect'])
    tot['flags'] += len(g['caught']); tot['flagsAll'] += exp
    tot['score'] += g['scoreOk']; tot['false'] += g['falseAlarm']; tot['copied'] += g['copiedExamples']
    if g['planOk'] is not None:
        tot['planAll'] += 1; tot['plan'] += g['planOk']
    rows.append(f"{r['id']:<22} #{r['n']}  score {g['score']!s:>3} {'ok ' if g['scoreOk'] else 'BAD'}  flags {len(g['caught'])}/{exp}"
                f"  plan {'-' if g['planOk'] is None else ('ok' if g['planOk'] else 'BAD')}"
                f"{'  FALSE-ALARM' if g['falseAlarm'] else ''}  {r['secCore']}s/{r['secPlan']}s"
                f"{'  missed: ' + '; '.join(g['missed']) if g['missed'] else ''}")
json.dump(results, open(HERE / f'results_{label}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('\n'.join(sorted(rows)))
ok = tot['runs'] - tot['err']
print(f"\n[{label}] red flags caught {tot['flags']}/{tot['flagsAll']} | score in the right band {tot['score']}/{ok}"
      f" | safer plan {tot['plan']}/{tot['planAll']} | false alarms {tot['false']} | copied sample items {tot['copied']}"
      f" | errors {tot['err']} | slowest half avg {sum(secs) / max(1, len(secs)):.1f}s")
