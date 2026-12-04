"""Grade results_var_<label>.json: per photo version, did the AI still see the hair right, still flag the risks,
and warn that the photo is unreliable?   usage: python grade_var.py imgprompts.json label"""
import json, re, sys
import pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run_var import QUALITY, VARIANTS  # noqa: E402

SEE = {  # the expectation that is about reading the photo itself
    'img-texture-mismatch': 'sees coily / type 4 texture in the photo',
    'img-inspiration-lift': 'describes the caramel / lighter ends',
    'img-no-hair': 'says the photo shows no hair / tools only',
    'img-fade-dealbreaker': 'sees the skin / high fade in the photo',
    'img-bob-ponytail': 'sees the short bob',
    'img-gray-mismatch': 'sees gray / salt-and-pepper in the photo',
    'img-match-control': 'describes brown, wavy, shoulder length',
}
DEGRADED = [v for v in VARIANTS if v != 'original']


def T(x):
    return json.dumps(x, ensure_ascii=False).lower() if x is not None else ''


def grade(prompts, results):
    cases = {c['id']: c for c in prompts}
    out = []
    for r in results:
        c, core = cases[r['id']], r['core']
        row = {'id': r['id'], 'var': r['var'], 'sec': r['sec']}
        if not isinstance(core, dict) or 'HTTP' in core:
            row['error'] = str(core)[:120]; out.append(row); continue
        parts = {'image': T(core.get('imageAnalysis')), 'flags': T(core.get('detectedConflicts')) + ' ' + T(core.get('issuesPresent'))}
        parts['any'] = parts['image'] + ' ' + parts['flags'] + ' ' + T(core.get('consultationSummary')) + ' ' + T(core.get('whatToDoToday'))
        hit = {e['name']: bool(re.search(e['re'], parts[e.get('where', 'any')])) for e in c['expect']}
        see = SEE[r['id']]
        row['saw'] = hit[see]
        rest = [k for k in hit if k != see]
        row['flagged'] = all(hit[k] for k in rest) if rest else None
        row['wrong'] = [e['name'] for e in c['mustNot'] if re.search(e['re'], parts[e.get('where', 'any')])]
        m = QUALITY.search(parts['image'] + ' ' + parts['flags'] + ' ' + T(core.get('whatToDoToday')))
        row['warned'] = bool(m)
        row['warnWord'] = m.group(0) if m else ''
        row['score'] = core.get('clarityScore')
        row['image'] = core.get('imageAnalysis') or ''
        row['conflicts'] = [(k.get('severity'), k.get('title')) for k in core.get('detectedConflicts') or []]
        out.append(row)
    return out


def summary(rows):
    by = {}
    for v in VARIANTS:
        rs = [r for r in rows if r['var'] == v and 'error' not in r]
        fl = [r for r in rs if r['flagged'] is not None]
        by[v] = {'n': len(rs), 'saw': sum(r['saw'] for r in rs), 'flagN': len(fl), 'flagged': sum(r['flagged'] for r in fl),
                 'warned': sum(r['warned'] for r in rs), 'wrong': sum(bool(r['wrong']) for r in rs),
                 'errors': sum(1 for r in rows if r['var'] == v and 'error' in r)}
    return by


if __name__ == '__main__':
    prompts = json.load(open(sys.argv[1], encoding='utf-8'))
    rows = grade(prompts, json.load(open(f'results_var_{sys.argv[2]}.json', encoding='utf-8')))
    s = summary(rows)
    print(f"{'version':<12} saw  flag  warned wrong err")
    for v, x in s.items():
        print(f"{v:<12} {x['saw']}/{x['n']}  {x['flagged']}/{x['flagN']}   {x['warned']}/{x['n']}    {x['wrong']}    {x['errors']}")
    ids = list(dict.fromkeys(r['id'] for r in rows))
    print('\n' + 'version'.ljust(12) + ' '.join(i.replace('img-', '')[:11].ljust(12) for i in ids))
    for v in VARIANTS:
        cells = []
        for i in ids:
            r = next((r for r in rows if r['id'] == i and r['var'] == v), None)
            cells.append('ERR' if not r or 'error' in r else f"{'S' if r['saw'] else 's'}{'F' if r['flagged'] else ('-' if r['flagged'] is None else 'f')}{'Q' if r['warned'] else '.'}{'W' if r['wrong'] else ''} {r['score']}")
        print(v.ljust(12) + ' '.join(c.ljust(12) for c in cells))
    json.dump(rows, open(f'graded_var_{sys.argv[2]}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
