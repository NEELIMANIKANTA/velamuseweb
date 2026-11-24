"""Run one consultation as stylist Maya for client Priya on the LOCAL test site, photographing each step.
Stops at the step given by argv[1] (default 6) and prints that step's controls."""
import re, sys
from capture import *

STOP = int(sys.argv[1]) if len(sys.argv) > 1 else 6


def controls(page):
    main = page.locator('main')
    print('BUTTONS', [b.replace('\n', ' ') for b in main.get_by_role('button').all_inner_texts() if b.strip()][:120])
    print('INPUTS', [(i.get_attribute('id'), i.get_attribute('placeholder'), i.get_attribute('type'), i.get_attribute('aria-label')) for i in main.locator('input, select, textarea').all()][:40])


def chip(page, *labels):
    for l in labels:
        b = page.locator('main').get_by_role('button', name=l, exact=True)
        if b.count():
            b.first.click()
            page.wait_for_timeout(250)



FILL = {
    1: lambda p: chip(p, 'English'),
    2: lambda p: (chip(p, 'Natural wave pattern', 'Current length', 'Soft', 'Effortless', 'No warm brassy tones', 'No daily styling requirement'),
                  p.fill('#cn', 'Soft, sunny brightness around my face that grows out gracefully. I want to keep my length.')),
    3: lambda p: chip(p, 'Natural / air-dried finish', 'Face Framing', 'Caramel Tone', 'Blended Roots', 'Glossy Finish'),
    4: lambda p: chip(p, '2-3x / week', 'Mid-Height', 'Blow Dryer 2-3x / week', 'Every 2-3 Days'),
    5: lambda p: p.locator('main').get_by_text('Balayage / Bleach Highlights', exact=False).first.click(),
    9: lambda p: (sign(p), shot(p, 'cons-09-signed', full=True)),
    6: lambda p: (chip(p, 'Healthy / Normal', 'Wavy (2A to 2C)', 'Mild (some dryness or split ends)', 'Heat styles weekly'),
                  p.fill('#fn', 'Hand-painted balayage with 20 vol lightener and bond builder; gloss 8/73 to a soft caramel.')),
}


def wait_ai(page):
    for attempt in range(3):
        wait_ai_once(page)
        if not re.search(r'Try again', page.locator('main').inner_text()):
            return
        print('  AI failed, trying again', flush=True)
        page.locator('main').get_by_role('button', name='Try again').first.click()
        page.wait_for_timeout(3000)


def wait_ai_once(page):
    for i in range(90):
        t = page.locator('main').inner_text()
        if re.search(r'High Alignment|Moderate Compromise|Critical Chemistry Conflict|Try again|Write it myself', t):
            print('  AI ready after', i * 2, 's', flush=True)
            break
        page.wait_for_timeout(2000)
    settle(page, 2500)


def ack_risks(page):
    main = page.locator('main')
    boxes = main.get_by_role('checkbox', name=re.compile('Discussed with client'))
    if not boxes.count():
        boxes = main.get_by_label('Discussed with client')
    for i in range(boxes.count()):
        b = boxes.nth(i)
        if not b.is_checked():
            b.check(force=True)
            page.wait_for_timeout(500)
    for i in range(6):
        agreed = main.get_by_role('button', name=re.compile('Agreed to the recommended plan'))
        n = agreed.count()
        if not n:
            break
        for j in range(n):
            try:
                agreed.nth(j).click(timeout=2000)
                page.wait_for_timeout(300)
            except Exception:
                pass
        break


def sign(page):
    import math
    main = page.locator('main')
    for i in range(main.get_by_role('checkbox').count()):
        b = main.get_by_role('checkbox').nth(i)
        if not b.is_checked():
            b.check(force=True)
            page.wait_for_timeout(300)
    for k in range(main.locator('canvas').count()):
        c = main.locator('canvas').nth(k)
        c.scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        bb = c.bounding_box()
        x0, y0 = bb['x'] + bb['width'] * 0.12, bb['y'] + bb['height'] * 0.55
        page.mouse.move(x0, y0)
        page.mouse.down()
        for t in range(0, 60):
            x = x0 + t * bb['width'] * 0.011
            y = y0 - math.sin(t / 3.2 + k) * bb['height'] * 0.18 - (t % 17) * 0.6
            page.mouse.move(x, y, steps=2)
        page.mouse.up()
        page.wait_for_timeout(400)


def nxt(page):
    page.locator('main').get_by_role('button', name=re.compile(r'^(Next|Run AI|Sign & Lock|Go to Live)')).last.click()
    settle(page, 1500)


with sync_playwright() as pw:
    ctx = pw.chromium.launch_persistent_context(str(HERE / 'profile-stylist'), channel='msedge', headless=True,
                                                viewport={'width': 1440, 'height': 900}, device_scale_factor=1.5,
                                                locale='en-US', timezone_id='America/New_York', color_scheme='light')
    page = signed_in(ctx, 'stylist')
    page.goto(BASE + '/app/consult/new')
    settle(page, 4000)
    page.fill('input[type=search]', 'priya@velamuse.test')
    page.get_by_role('button', name='Find').click()
    settle(page, 1500)
    page.fill('#in-name', 'Priya Sharma')
    page.fill('#in-phone', '+1 212 555 0148')
    chip(page, 'Women')
    page.locator('#in-service').select_option(index=0)
    page.mouse.move(5, 5)
    shot(page, 'cons-00-intake')
    page.get_by_role('button', name='Launch 10-Screen Consultation Flow').click()
    settle(page, 4000)

    step = 1
    while True:
        if step == 7:
            wait_ai(page)
            hdr = page.locator('main').get_by_role('button', name=re.compile(r'INTAKE & PHOTOS SENT TO AI'))
            if hdr.count():
                hdr.first.click()
                page.wait_for_timeout(800)
            shot(page, 'cons-07-full', full=True)
            ack_risks(page)
            shot(page, 'cons-07-acked', full=True)
        if step in FILL:
            FILL[step](page)
            page.wait_for_timeout(600)
        page.mouse.move(5, 5)
        page.evaluate('window.scrollTo(0,0)')
        shot(page, f'cons-{step:02d}')
        if step >= STOP:
            controls(page)
            break
        nxt(page)
        txt = page.locator('main').inner_text()
        m = re.search(r'STEP (\d+) OF 10', txt)
        now = int(m.group(1)) if m else step
        if now == step:
            print('stuck at step', step)
            controls(page)
            print(txt[:1200].replace('\n', ' | '))
            break
        step = now
    print('URL', page.url)
    ctx.close()
