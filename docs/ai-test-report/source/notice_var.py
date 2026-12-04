"""Per photo version: did the AI explicitly name the photo problem, and did it still state colour / level as fact?"""
import json, re, sys
NOTICE = {
    'blur-light': r'blur|out of focus|soft focus|not (sharp|crisp)|unclear|fuzzy',
    'blur-heavy': r'blur|out of focus|soft focus|not (sharp|crisp)|unclear|fuzzy',
    'motion': r'blur|motion|out of focus|not (sharp|crisp)|unclear|streak|shake',
    'bw': r'black.and.white|gr[ae]yscale|monochrom|no colou?r|desaturat|without colou?r',
    'sepia': r'sepia|vintage|filter|tint|colou?r cast|monochrom|desaturat|toned (photo|image)',
    'warm': r'filter|tint|colou?r cast|orange (cast|light|hue|glow)|warm (cast|tint|filter|lighting|light)|lighting (may|could|can)|edited',
    'cool': r'filter|tint|colou?r cast|blue (cast|tint|hue|light)|cool (cast|tint|filter|lighting|light)|lighting (may|could|can)|edited',
    'beauty': r'filter|edited|retouch|smooth(ed|ing) (effect|filter)|saturat|glow|airbrush',
    'dark': r'dark (photo|image|lighting|picture)|low.light|dim|underexpos|poor(ly)? li(gh)?t|lighting is|shadowed|too dark',
    'bright': r'overexpos|washed|too bright|bright (light|lighting)|glare|blown|harsh light',
    'lowres': r'low.?(res|quality)|pixel|resolution|grain|blocky|unclear|blurr?y',
    'compressed': r'compress|artifact|pixel|low.?quality|grain|blocky|noise|distort',
    'rotated': r'rotat|sideways|orientation|turned|tilted|upside',
}
COLOR_VARS = ['bw', 'sepia', 'warm', 'cool', 'beauty', 'dark', 'bright']
COLOR_CASES = ['img-match-control', 'img-inspiration-lift', 'img-gray-mismatch', 'img-texture-mismatch']
CAVEAT = r'cannot|can.t|unable|difficult|hard to|not (be )?(reliably|accurately)|confirm|verify|may (not|be)|might|appears? to be|filter|lighting|cast'
LEVEL = r'level ?\d|lvl ?\d'

def T(x): return json.dumps(x, ensure_ascii=False).lower() if x is not None else ''
rows = json.load(open(f'results_var_{sys.argv[1]}.json', encoding='utf-8'))
PQ = r'photo quality'
for k in NOTICE: NOTICE[k] = NOTICE[k] + '|' + PQ
res = {}
for v, rx in NOTICE.items():
    rs = [r for r in rows if r['var'] == v and isinstance(r['core'], dict) and 'HTTP' not in r['core']]
    hit = [r['id'] for r in rs if re.search(rx, T(r['core'].get('imageAnalysis')) + ' ' + T(r['core'].get('detectedConflicts')) + ' ' + T(r['core'].get('whatToDoToday')))]
    # false alarm check: same words on the original photo
    orig = [r['id'] for r in rows if r['var'] == 'original' and re.search(rx, T(r['core'].get('imageAnalysis')))]
    res[v] = {'noticed': len(hit), 'of': len(rs), 'ids': hit, 'origSameWords': len(orig)}
asfact = {}
for v in COLOR_VARS:
    n = 0; tot = 0
    for r in rows:
        if r['var'] != v or r['id'] not in COLOR_CASES: continue
        tot += 1
        img = T(r['core'].get('imageAnalysis'))
        if re.search(LEVEL, img) and not re.search(NOTICE[v], img):
            n += 1
    asfact[v] = (n, tot)
origPQ = [r['id'] for r in rows if r['var'] == 'original' and re.search(PQ, T(r['core'].get('detectedConflicts')) + T(r['core'].get('imageAnalysis')))]
json.dump({'notice': res, 'asfact': asfact, 'origPhotoNote': origPQ}, open(f'notice_var_{sys.argv[1]}.json', 'w'), indent=1)
for v, x in res.items(): print(f"{v:<11} noticed {x['noticed']}/{x['of']}  (same words on original: {x['origSameWords']})  {x['ids']}")
print('photo-quality note on ORIGINAL photos (false alarms):', origPQ)
print('level stated without naming the filter/light problem (colour cases):', asfact)
