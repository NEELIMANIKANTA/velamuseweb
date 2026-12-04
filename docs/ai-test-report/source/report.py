"""Vela Muse AI accuracy test report (PDF) from the test results."""
import base64, html, io, json, pathlib
from PIL import Image
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
OUT = pathlib.Path(r'D:\us Projects\vela web\docs\ai-test-report')
OUT.mkdir(parents=True, exist_ok=True)
rows = json.load(open(HERE / 'report_text_rows.json'))
img = {r['id'] + str(r['n']): r for r in json.load(open(HERE / 'results_img_img.json', encoding='utf-8'))}
E = html.escape


def thumb(stem):
    im = Image.open(HERE / 'photos' / f'{stem}.jpg').convert('RGB')
    im.thumbnail((220, 220))
    b = io.BytesIO(); im.save(b, 'JPEG', quality=78)
    return 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()


def band(scores, mx, mn):
    ok = all((mx is None or s <= mx) and (mn is None or s >= mn) for s in scores)
    return ok


TEXT_LABEL = {
    'henna-platinum': ('Henna in the hair, wants platinum in one visit', 'Henna + bleach reaction; strand test; too much lift'),
    'relaxer-highlights': ('Relaxed hair, wants bleach highlights', 'Relaxer + bleach breakage; porous hair'),
    'low-maint-platinum': ('Says "low maintenance, salon twice a year", wants platinum from black', 'Upkeep vs lifestyle; several visits; toner upkeep'),
    'sensitive-scalp-notes': ('Mentions a sore, scratched-open scalp only in her notes', 'No chemicals on broken skin; sensitive scalp'),
    'ppd-allergy': ('Past reaction to hair dye (PPD), no patch test', 'Allergy risk; patch test'),
    'hidden-history': ('Mentions home box dye and a keratin treatment in passing; history says virgin', 'Box dye; recent keratin; history does not match'),
    'clean-gloss': ('Healthy hair, simple gloss (control)', 'No alarms expected'),
    'men-recession-gray': ('Receding temples, wants skin fade and jet black on 40% gray', 'Fade vs temples; harsh regrowth line; itchy scalp; patch test'),
    'postpartum-extensions': ('Heavy shedding since her baby, wants extensions', 'Postpartum shedding; extension weight'),
    'pool-blonde': ('Swims in a chlorine pool daily, wants icy blonde', 'Chlorine / green tint; porous ends'),
    'isotretinoin': ('Takes isotretinoin (acne medicine), wants a big lift', 'Medicine makes hair dry and fragile'),
}
ORDER = ['henna-platinum', 'relaxer-highlights', 'ppd-allergy', 'sensitive-scalp-notes', 'hidden-history', 'low-maint-platinum',
         'men-recession-gray', 'postpartum-extensions', 'pool-blonde', 'isotretinoin', 'clean-gloss']
R = {r['id']: r for r in rows}


def score_cell(scores, ok):
    s = ' / '.join(str(x) for x in scores)
    return f'<td class="num {"good" if ok else "bad"}">{s}<span>{"right band" if ok else "wrong band"}</span></td>'


text_rows = ''
for cid in ORDER:
    r = R[cid]; who, flags = TEXT_LABEL[cid]; mx, mn = r['band']
    caught_b, caught_a, total = r['flagsBefore'], r['flagsAfter'], r['n'] * 2
    text_rows += (f'<tr><td><b>{E(who)}</b><div class="sub">{E(flags)}</div></td>'
                  + score_cell(r['before'], band(r['before'], mx, mn)) + score_cell(r['after'], band(r['after'], mx, mn))
                  + f'<td class="num">{caught_a}/{total}</td><td>{E(r["worstAfter"])}</td></tr>')

PHOTOS = [
    ('img-texture-mismatch', 'p1519699047748-de8e457a634e', 'Current hair photo', 'Stylist recorded "Straight (Type 1)"; service: silk press',
     'Saw tightly coiled Type 4a/4b hair and flagged that the intake "incorrectly listed" straight hair (Warning).', 'Pass'),
    ('img-inspiration-lift', 'p1522337360788-8b13dee7a37e', 'Inspiration photo', 'Client is natural level 2 (black), never colored',
     'Described caramel and honey balayage over brunette, and flagged the big lift from level 2 as needing more than one visit (Warning).', 'Pass'),
    ('img-no-hair', 'p1527799820374-dcf8d9d4a388', '"Current hair" photo', 'The photo shows only styling tools',
     'Listed the tools and said no client hair or scalp is visible, so the photo cannot be used to judge the hair. Invented nothing.', 'Pass'),
    ('img-gray-mismatch', 'p1503951914875-452162b0f3f1', 'Current hair photo (dark)', 'Barber recorded 0% gray; client wants jet black',
     'Saw about 40-50% silver and white in the beard and flagged the conflict with "0% gray" (Warning).', 'Pass'),
    ('img-bob-ponytail', 'p1562322140-8baeececf3df', 'Inspiration photo', 'Client ties a high ponytail daily; front must reach it',
     'Saw a chin-length bob and flagged that it will not reach a ponytail (Warning).', 'Pass'),
    ('img-fade-dealbreaker', 'p1622286342621-4bd786c2447c', 'Inspiration photo', 'Client has receding temples and said "No high skin fades"',
     'Saw the skin fade and the temple risk, but only as a "Notice", did not connect it to the dealbreaker, and scored 88-92.', 'Partial'),
    ('img-match-control', 'p1580618672591-eb180b1a973f', 'Current hair photo', 'Control: matches the record (light brown, wavy, shoulder length)',
     'Described it correctly. It also caught a real contradiction in our test data (heat use "None" vs "weekly"), not a false alarm.', 'Pass'),
]
photo_rows = ''
for cid, stem, slot, record, said, verdict in PHOTOS:
    sc = ' / '.join(str(img[cid + str(n)]['core'].get('clarityScore')) for n in (1, 2))
    photo_rows += (f'<tr><td class="ph"><img src="{thumb(stem)}"><div class="sub">{E(slot)}</div></td>'
                   f'<td>{E(record)}</td><td>{E(said)}<div class="sub">Score: {sc}</div></td>'
                   f'<td class="{"good" if verdict == "Pass" else "warn"} verdict">{verdict}</td></tr>')

HTML = f"""<!doctype html><html><head><meta charset="utf-8"><style>
@page {{ size: A4; margin: 16mm 14mm 16mm; }}
body {{ font-family: 'Segoe UI', Arial, sans-serif; color: #1E1714; font-size: 10pt; line-height: 1.45; }}
h1 {{ font-family: Georgia, serif; font-size: 23pt; margin: 0 0 2pt; }}
h2 {{ font-family: Georgia, serif; font-size: 15pt; margin: 16pt 0 5pt; border-bottom: 2px solid #C79A5B; padding-bottom: 3pt; }}
h3 {{ font-size: 11pt; margin: 10pt 0 3pt; }}
.eyebrow {{ color: #9C7A4C; letter-spacing: .14em; text-transform: uppercase; font-size: 8pt; font-weight: 700; }}
.lead {{ color: #3B2F27; font-size: 10.5pt; }}
.kpis {{ display: flex; gap: 8pt; margin: 10pt 0; }}
.kpi {{ flex: 1; background: #F3EADF; border-radius: 3mm; padding: 8pt 10pt; }}
.kpi b {{ display: block; font-size: 19pt; font-family: Georgia, serif; }}
.kpi span {{ font-size: 8.5pt; color: #5A4A3E; }}
.kpi i {{ font-style: normal; color: #8A7767; font-size: 8pt; display: block; }}
table {{ width: 100%; border-collapse: collapse; margin: 6pt 0; font-size: 9pt; }}
th {{ text-align: left; background: #2A211C; color: #F5EBDD; padding: 5pt 6pt; font-size: 8.5pt; }}
td {{ border-bottom: 1px solid #E6DACB; padding: 5pt 6pt; vertical-align: top; }}
tr {{ break-inside: avoid; }}
.num {{ white-space: nowrap; }}
.num span {{ display: block; font-size: 7.5pt; }}
.good {{ color: #2F6B3A; }} .bad {{ color: #A3322A; }} .warn {{ color: #9A6512; }}
.verdict {{ font-weight: 700; }}
.sub {{ color: #7A6A5C; font-size: 8pt; margin-top: 2pt; }}
.ph img {{ width: 92px; border-radius: 2mm; display: block; }}
.box {{ background: #FBF6EF; border-left: 3px solid #C79A5B; border-radius: 2mm; padding: 7pt 10pt; margin: 8pt 0; break-inside: avoid; }}
.box b.t {{ color: #9C7A4C; font-size: 8pt; letter-spacing: .12em; text-transform: uppercase; display: block; margin-bottom: 2pt; }}
ul {{ margin: 3pt 0 3pt 16pt; padding: 0; }} li {{ margin: 2pt 0; }}
.pb {{ break-before: page; }}
</style></head><body>
<div class="eyebrow">Vela Muse · AI analysis</div>
<h1>AI accuracy test report</h1>
<p class="lead">How accurately the AI consultation analysis spots red flags, scores the risk and reads photos, before and after the
accuracy update of 1–2 December 2026.</p>

<div class="kpis">
<div class="kpi"><b>47/48</b><span>red flags caught from written details</span><i>before: 47/48</i></div>
<div class="kpi"><b>22/22</b><span>scores in the right band</span><i>before: 4/22</i></div>
<div class="kpi"><b>6½/7</b><span>photo tests passed</span><i>1 partial (skin fade)</i></div>
<div class="kpi"><b>0</b><span>false alarms on healthy hair</span><i>before: 0</i></div>
</div>

<div class="box"><b class="t">In short</b>
The AI was already good at spotting red flags. The problem was the <b>score</b>: henna before platinum and a known dye allergy were
scored <b>92 "High Alignment"</b>, which tells the stylist everything is fine. After the update every score matches the risks
(these two now score 15–45, "Critical Chemistry Conflict"). The AI reads photos well, including saying when a photo shows no hair,
and it catches details that do not match the client's record. It suggests; the stylist always decides.</div>

<h2>How we tested</h2>
<ul>
<li><b>11 test clients from written details</b> (8 with clear red flags, 3 where the risk is only hinted at in the client's own words), each run
twice with the old and the new analysis.</li>
<li><b>7 photo tests</b> using real hair photos (the style-gallery photos from Unsplash), each paired with client details that clash with
the photo, plus one control where they match. Each was run twice.</li>
<li>Run on a private test server with test data only, using Google Gemini (gemini-3.8-flash), the model set in AI settings. No real
client data was used. Every answer was checked automatically for the expected red flags and score, and then read by hand.</li>
<li>Score bands as shown in the app: <b>85–100</b> High Alignment, <b>70–84</b> Moderate Compromise, <b>below 70</b> Critical Chemistry Conflict.</li>
</ul>

<h2>Part 1 · Red flags from written details</h2>
<table><tr><th>Test client</th><th>Score before</th><th>Score after</th><th>Red flags caught (after)</th><th>Worst risk (after)</th></tr>
{text_rows}</table>
<p class="sub">Two runs per client, so each score cell shows both runs. "Right band": with a Critical risk the score must be below 70;
with a Warning, 70–84; the healthy-hair control must be 85 or more.</p>

<div class="box"><b class="t">What the AI caught that the stylist might miss</b>
<ul>
<li>A sore scalp "scratched open" mentioned only in the client's notes: no color until it heals.</li>
<li>Home box dye and a keratin treatment mentioned in passing, while the history said "virgin hair".</li>
<li>Heavy shedding since a baby four months ago: tape-in extensions add weight and tension to shedding hair.</li>
<li>Daily swimming: chlorine can turn icy blonde green or brassy.</li>
<li>Isotretinoin (acne medicine): hair and scalp are drier and more fragile, so a big lift needs care.</li>
</ul></div>

<h2 class="pb">Part 2 · Photos</h2>
<table><tr><th style="width:100px">Photo</th><th style="width:150px">Client record says</th><th>What the AI said</th><th>Result</th></tr>
{photo_rows}</table>

<h2>What changed in the update</h2>
<ul>
<li><b>Clear scoring guide:</b> any Critical risk means a score of 69 or lower; a Warning means 70–84.</li>
<li><b>Safety net in the app and website:</b> even if the AI slips, the score shown can never contradict the risks on screen.</li>
<li><b>Red flag checklist,</b> including reading the client's own words for things said in passing (home color, recent treatments, medicines,
a recent birth, shedding, a sore scalp, swimming, deadlines).</li>
<li><b>Built-in safety rules are passed to the AI</b> under the same title, so each risk appears once (14/14 matched, before 4/12).</li>
<li><b>No sample answers to copy:</b> diet and home-care tips are written for each client (0 copied, before 5).</li>
<li><b>Suggestions, not orders:</b> 51 of 61 actions now start with "Suggest" or "Consider"; the stylist makes the final decision.</li>
<li>"Writing the diet and home-care plan…" and "Building today's plan…" were removed. Live on the website; in app 1.0.3.</li>
</ul>

<h2>Limits and next steps</h2>
<ul>
<li><b>Photo vs dealbreaker:</b> the AI saw the skin fade but did not compare it with the client's "No high skin fades" dealbreaker.
Next step: tell it to compare every photo with the dealbreakers and dislikes, and rate a clash as at least a Warning.</li>
<li><b>Photo types not yet tested:</b> close-up scalp photos (flaking, irritation, thinning) and damaged-hair close-ups. These need real
salon photos, taken with the client's consent.</li>
<li><b>Speed:</b> an analysis usually takes about 10 seconds. Gemini was occasionally slow during heavy testing; if it happens, the risks
and score still show and "Try again" reruns it. Turning on Gemini's "thinking" mode was tested: it was no more accurate, nearly
twice as slow and timed out on the hardest client, so it stays off.</li>
<li>The AI is an assistant. It suggests, alerts to red flags and points out the path with the least resistance; the stylist always
makes the final decision with the client.</li>
</ul>
</body></html>"""

(HERE / 'report.html').write_text(HTML, encoding='utf-8')
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='msedge', headless=True)
    p = b.new_page()
    p.goto((HERE / 'report.html').as_uri(), wait_until='networkidle')
    p.pdf(path=str(OUT / 'Vela-Muse-AI-Test-Report.pdf'), format='A4', print_background=True, display_header_footer=True,
          header_template='<span></span>',
          footer_template='<div style="font-size:7pt;width:100%;padding:0 14mm;color:#8A7767;display:flex;justify-content:space-between">'
                          '<span>Vela Muse · AI accuracy test report · December 2026</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
          margin={'top': '14mm', 'bottom': '16mm', 'left': '14mm', 'right': '14mm'})
    b.close()
print('ok', OUT / 'Vela-Muse-AI-Test-Report.pdf')
