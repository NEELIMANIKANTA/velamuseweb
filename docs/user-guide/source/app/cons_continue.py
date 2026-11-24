from phone import *
prefix = 'app-cons'
def top():
    for _ in range(3): scroll(-1500, wait=0.5)
shot(f'{prefix}-intake')
for _ in range(3):
    if find(r'Launch 10-Screen'): break
    scroll(700)
tap(r'Launch 10-Screen', wait=5)
shot(f'{prefix}-step1')
for n in range(2, 8):
    for _ in range(10):
        if find(r'^(Next|Run AI)'): break
        scroll(1300, wait=0.6)
    print('  tapping', tap(r'^(Next|Run AI)', wait=4).split(chr(10))[0], flush=True)
    if n == 7:
        for _ in range(45):
            if find(r'High Alignment|Moderate Compromise|Critical Chemistry|Try AI again|Retry AI|Write it myself|Edit analysis'): break
            time.sleep(3)
        time.sleep(4)
        for pat in [r'^Analyze without photos$']:
            if find(pat): tap(pat, wait=4)
    top()
    shot(f'{prefix}-step{n}')
    if n == 7:
        for k in range(1, 5):
            scroll(1500)
            shot(f'{prefix}-step7-{k}')
print('state:', [l for l in labels() if re.search('Alignment|Compromise|Conflict|Try AI|Write it', l)][:3])
