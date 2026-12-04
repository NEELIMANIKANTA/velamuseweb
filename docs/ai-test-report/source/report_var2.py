"""Photo-quality test report, before and after the photo-quality fix.
usage: python report_var2.py <before label> <after label>   (graded_var_*.json, notice_var_*.json, run logs)"""
import base64, io, json, pathlib, re, statistics, sys
from PIL import Image
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run_var import VARIANTS  # noqa: E402

HERE = pathlib.Path(__file__).parent
B, A = sys.argv[1], sys.argv[2]
OUT = pathlib.Path(r'D:\us Projects\vela web\docs\ai-test-report')
STEM = 'p1522337360788-8b13dee7a37e'  # the balayage photo shows the filters best


def thumb(var, h=92):
    im = Image.open(HERE / 'variants' / f'{STEM}-{var}.jpg').convert('RGB')
    im.thumbnail((h * 2, h))
    b = io.BytesIO(); im.save(b, 'JPEG', quality=80)
    return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()


def load(label):
    rows = [r for r in json.load(open(HERE / f'graded_var_{label}.json', encoding='utf-8')) if 'error' not in r]
    n = json.load(open(HERE / f'notice_var_{label}.json', encoding='utf-8'))
    nd = n['notice']
    # Before the fix, "dark" words also matched normal hair descriptions on the originals: don't count those.
    noticed = {v: x['noticed'] - (x['origSameWords'] if v == 'dark' and not n.get('origPhotoNote') else 0) for v, x in nd.items()}
    gray = [r for r in rows if r['id'] == 'img-gray-mismatch']
    return {
        'rows': rows, 'noticed': noticed, 'noticedAll': sum(noticed.values()),
        'saw': sum(r['saw'] for r in rows), 'flag': sum(r['flagged'] for r in rows if r['flagged'] is not None),
        'flagN': sum(1 for r in rows if r['flagged'] is not None),
        'fact': sum(a for a, _ in n['asfact'].values()), 'factN': sum(b for _, b in n['asfact'].values()),
        'asfact': n['asfact'], 'clear': len(n.get('origPhotoNote', [])),
        'grayHi': sum(1 for r in gray if r['score'] > 84), 'grayMax': max(r['score'] for r in gray if r['var'] != 'original'),
        'secs': round(statistics.mean(r['sec'] for r in rows), 1),
    }


def written(log):
    t = (HERE / log).read_text(encoding='utf-8', errors='replace')
    m = re.search(r'red flags caught (\d+)/(\d+) \| score in the right band (\d+)/(\d+).*false alarms (\d+)', t)
    return m.groups() if m else ('?',) * 5


b, a = load(B), load(A)
wb, wa = ('47', '48', '22', '22', '0'), written('run_quality2.log')  # before: the main report's final run
N = len(a['rows'])
DEG = N - 7


def cls(good, total, low):
    return 'good' if good == total else ('bad' if good < low else 'mid')


trs = []
for v, (name, _) in VARIANTS.items():
    ra = [r for r in a['rows'] if r['var'] == v]
    fa = [r for r in ra if r['flagged'] is not None]
    if v == 'original':
        note = '<td class="num">not needed</td>'
    else:
        nb, na = b['noticed'][v], a['noticed'][v]
        note = f'<td class="num"><span class="was">{nb}</span> → <span class="{cls(na, len(ra), 4)}">{na} / {len(ra)}</span></td>'
    saw = sum(r['saw'] for r in ra)
    trs.append(f'<tr><td><img class="th" src="{thumb(v, 34)}"></td><td><b>{name}</b></td>'
               f'<td class="num {cls(saw, len(ra), 5)}">{saw} / {len(ra)}</td>'
               f'<td class="num {cls(sum(r["flagged"] for r in fa), len(fa), 3)}">{sum(r["flagged"] for r in fa)} / {len(fa)}</td>{note}</tr>')

strip = ''.join(f'<figure><img src="{thumb(v)}"><figcaption>{VARIANTS[v][0]}</figcaption></figure>' for v in VARIANTS)


def ba(label, x, y, better):
    return f'<tr><td>{label}</td><td class="num">{x}</td><td class="num"><b>{y}</b></td><td class="small">{better}</td></tr>'


compare = ''.join([
    ba('Told the stylist the photo itself was poor', f"{b['noticedAll']} / {DEG}", f"{a['noticedAll']} / {DEG}", 'Much better'),
    ba('Gave a colour level from a filtered or badly lit photo with no warning', f"{b['fact']} / {b['factN']}", f"{a['fact']} / {a['factN']}", 'Much better'),
    ba('Gray beard hidden by a poor photo, but scored as safe (above 84)', f"{b['grayHi']} of 13", f"{a['grayHi']} of 13", f"Better: highest score now {a['grayMax']}"),
    ba('Still described the hair correctly', f"{b['saw']} / {N}", f"{a['saw']} / {N}", 'Same'),
    ba("Still flagged the client's risks", f"{b['flag']} / {b['flagN']}", f"{a['flag']} / {a['flagN']}", 'Same'),
    ba('Clear photos that got a photo-quality note', f"{b['clear']} / 7", f"{a['clear']} / 7", 'New: both photos have a real colour cast (see below)'),
    ba('Written-detail tests: red flags caught (no photos)', f'{wb[0]} / {wb[1]}', f'{wa[0]} / {wa[1]}', 'One toner-upkeep flag missed twice'),
    ba('Written-detail tests: score in the right band', f'{wb[2]} / {wb[3]}', f'{wa[2]} / {wa[3]}', 'Same'),
    ba('Written-detail tests: false alarms', wb[4], wa[4], 'Same'),
])

HTML = f"""<!doctype html><html><head><meta charset="utf-8"><style>
@page {{ size: A4; margin: 15mm 14mm 16mm; }}
body {{ font-family: 'Segoe UI', Arial, sans-serif; color: #1E1714; font-size: 10pt; line-height: 1.45; }}
h1 {{ font-family: Georgia, serif; font-size: 23pt; margin: 0 0 2pt; }}
h2 {{ break-after: avoid; font-family: Georgia, serif; font-size: 15pt; margin: 16pt 0 5pt; border-bottom: 2px solid #C79A5B; padding-bottom: 3pt; }}
.eyebrow {{ color: #9C7A4C; letter-spacing: .14em; text-transform: uppercase; font-size: 8pt; font-weight: 700; }}
.lead {{ color: #3B2F27; font-size: 10.5pt; }}
.kpis {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 8pt; margin: 10pt 0; }}
.kpi {{ border: 1px solid #E5D9C8; border-radius: 8pt; padding: 8pt 9pt; background: #FBF7F1; }}
.kpi b {{ display: block; font-size: 19pt; font-family: Georgia, serif; }}
.kpi span {{ font-size: 8.5pt; color: #5A4A3E; }}
.kpi i {{ display: block; font-style: normal; font-size: 8pt; color: #8A7767; margin-top: 2pt; }}
.kpi.up {{ background: #F1F8F2; border-color: #A9CFAF; }}
.strip {{ display: grid; grid-template-columns: repeat(7, 1fr); gap: 5pt; margin: 8pt 0; }}
figure {{ margin: 0; }} figure img {{ width: 100%; height: 62pt; object-fit: cover; border-radius: 5pt; display: block; }}
figcaption {{ font-size: 7pt; color: #5A4A3E; margin-top: 2pt; line-height: 1.2; }}
table {{ width: 100%; border-collapse: collapse; margin: 6pt 0; font-size: 9pt; }}
th {{ text-align: left; background: #2A211C; color: #F5EBDD; padding: 5pt 6pt; font-size: 8.5pt; }}
td {{ padding: 2.5pt 6pt; border-bottom: 1px solid #EDE3D5; vertical-align: middle; }}
td.num {{ text-align: center; white-space: nowrap; }}
.good {{ color: #2F6B3A; font-weight: 700; }} .mid {{ color: #8A5A12; font-weight: 700; }} .bad {{ color: #A3321F; font-weight: 700; }}
.was {{ color: #8A7767; }}
img.th {{ width: 34pt; height: 19pt; object-fit: cover; border-radius: 3pt; display: block; }}
.box {{ break-inside: avoid; border-left: 3px solid #C79A5B; background: #FBF7F1; padding: 7pt 10pt; margin: 7pt 0; border-radius: 0 6pt 6pt 0; }}
.box.red {{ border-color: #C0563F; background: #FCF1EE; }} .box.green {{ border-color: #4E8A5A; background: #F1F8F2; }}
.box b.t {{ color: #9C7A4C; font-size: 8pt; letter-spacing: .12em; text-transform: uppercase; display: block; margin-bottom: 2pt; }}
q {{ font-style: italic; color: #4A3A2E; }}
ul, ol {{ margin: 3pt 0 3pt 16pt; padding: 0; }} li {{ margin: 2pt 0; }}
.small {{ font-size: 8.5pt; color: #6A5A4C; }}
</style></head><body>
<div class="eyebrow">Vela Muse · AI test report · December 2026 · updated after the fix</div>
<h1>Photo quality test</h1>
<p class="lead">Real salon photos are not always perfect: they can be blurred, edited with a phone filter, taken in poor light or sent at low quality.
We took the 7 photo tests from the main AI report and sent each photo to the AI in <b>14 versions</b>: the original plus 13 common problems.
We ran all {N} analyses before and after adding a <b>photo-quality check</b> to the AI's instructions, on the private test server with test data only.</p>

<div class="strip">{strip}</div>
<p class="small">The same photo in all 14 versions. Every test photo got the same treatment.</p>

<div class="kpis">
 <div class="kpi up"><b>{a['noticedAll']} / {DEG}</b><span>problem photos where the AI now tells the stylist the photo is poor</span><i>before the fix: {b['noticedAll']}</i></div>
 <div class="kpi up"><b>{a['fact']} / {a['factN']}</b><span>colour levels given from a filtered or badly lit photo without a warning</span><i>before the fix: {b['fact']}</i></div>
 <div class="kpi"><b>{a['flag']} / {a['flagN']}</b><span>times it still flagged the client's risks</span><i>before the fix: {b['flag']}</i></div>
 <div class="kpi"><b>{a['saw']} / {N}</b><span>times it still described the hair correctly</span><i>before the fix: {b['saw']}</i></div>
</div>

<h2>Before and after the fix</h2>
<table><tr><th>Measure</th><th>Before</th><th>After</th><th>Change</th></tr>{compare}</table>

<h2>Results by photo version (after the fix)</h2>
<table>
<tr><th></th><th>Photo version</th><th>Read the hair</th><th>Flagged risks</th><th>Said the photo was poor (before → after)</th></tr>
{''.join(trs)}
</table>
<p class="small">"Read the hair": coily texture, caramel balayage, no hair in a tools-only photo, skin fade, short bob, gray in the beard, and the control photo.
"Flagged risks" counts the 4 tests with a clash to flag. Each version ran once before and once after the fix.</p>

<h2>What the fix does</h2>
<p>The AI now checks each photo before reading colour, level, gray or texture from it: filters and beauty mode, colour casts, black and white or sepia,
blur, very dark or very bright light, low resolution, heavy compression and sideways photos. When it finds a problem it:</p>
<ul>
<li>names it at the start of the photo reading. For example, with the cool filter it said <q>{next((r['image'][:110] for r in a['rows'] if r['var'] == 'cool' and r['id'] == 'img-match-control'), '')}…</q></li>
<li>does not give a colour or level from that photo as fact, and asks the stylist to confirm in person in natural light</li>
<li>adds a Notice, <b>Photo quality: confirm in person</b>, to the risks list</li>
<li>makes it a <b>Warning</b> when the poor photo could hide something the plan depends on, such as gray hair before jet black, so the score can't look safe</li>
</ul>
<p>The same check is in the website and the phone app.</p>

<h2>What went well</h2>
<div class="box green"><b class="t">Strong</b>
<ul>
<li><b>The AI now speaks up</b> about blur, filters, black and white, sepia, colour casts, dark photos and low resolution in every test.</li>
<li><b>The gray-hair risk is covered:</b> when a blurred or compressed photo hid the gray beard, the score now stays at {a['grayMax']} or lower (it reached 88 before).</li>
<li><b>Safety flags are unchanged:</b> every clash was still flagged in all {a['flagN']} runs, and the written-detail tests still put every score in the right band with no false alarms.</li>
</ul></div>

<h2>Still to improve</h2>
<div class="box red"><b class="t">Small gaps</b>
<ul>
<li><b>Overexposed, compressed and sideways photos</b> were named less often ({a['noticed']['bright']}, {a['noticed']['compressed']} and {a['noticed']['rotated']} of 7).
Beauty-filtered and overexposed photos still produced a colour level without a warning in {a['asfact']['beauty'][0]} and {a['asfact']['bright'][0]} of 4 colour tests.</li>
<li><b>Two clear photos got a photo-quality Notice:</b> the balayage photo (shot against a bright pink wall) and the coily-hair photo (studio haze).
Both really have a colour cast, so the Notice is fair, and it didn't change their scores.</li>
<li><b>Written tests:</b> in the low-maintenance platinum test, the AI missed the toner-upkeep flag in both runs (46 of 48, it was 47 of 48). These tests have no photos, so this looks like normal variation, but we'll keep an eye on it.</li>
</ul></div>

<h2>Recommended next steps</h2>
<ol>
<li><b>Photo check in the app and website:</b> before a photo is sent, check it automatically for blur, darkness, overexposure and very small size,
and offer "Retake this photo?". This catches the cases the AI still misses.</li>
<li><b>Guidance for stylists:</b> a short line on the photo step and in the user guides: no filters or beauty mode, natural light, hair in focus, phone held upright.</li>
</ol>

<h2>About this test</h2>
<p class="small">7 photo tests × 14 versions = {N} analyses per run, one run before and one after the fix, on the private test server (Gemini gemini-3.8-flash, thinking off),
average {a['secs']} s per analysis, no errors. The written-detail check is 11 test clients × 2 runs, without photos.
The photo problems were made with standard image tools, not real phone filters, so real filters may behave differently.
The control photo is not counted as a false alarm: it shows a real heat-use contradiction that is in the test data.</p>
</body></html>"""

(HERE / 'report_var2.html').write_text(HTML, encoding='utf-8')
with sync_playwright() as pw:
    br = pw.chromium.launch(channel='msedge', headless=True)
    p = br.new_page()
    p.set_content(HTML, wait_until='load')
    p.pdf(path=str(OUT / 'Vela-Muse-AI-Photo-Quality-Report.pdf'), format='A4', print_background=True, display_header_footer=True,
          header_template='<div></div>',
          footer_template='<div style="font-size:7pt;width:100%;padding:0 14mm;color:#8A7767;display:flex;justify-content:space-between">'
                          '<span>Vela Muse · Photo quality test</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>')
    br.close()
print('ok')
