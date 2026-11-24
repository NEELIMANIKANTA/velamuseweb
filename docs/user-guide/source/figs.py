"""Crop and shrink screenshots for the PDF guides. Boxes are in CSS pixels (screenshots are 1.5x)."""
import pathlib
from PIL import Image

HERE = pathlib.Path(__file__).parent
SHOTS, OUT = HERE / 'shots', HERE / 'figs'
OUT.mkdir(exist_ok=True)
S = 1.5
MAIN = (248, 0, 1440, 900)        # without the left menu
FULL = (0, 0, 1440, 900)

# name -> crop box (css px) ; default MAIN
BOX = {
    'guest': FULL, 'signin': FULL, 'signup': FULL, 'switch-role': (248, 0, 1440, 900),
    'cons-07-result': ('cons-07-full', (538, 1150, 1410, 2215)),
    'cons-07-care': ('cons-07-full', (538, 2215, 1410, 2720)),
    'cons-07-risks': ('cons-07-full', (538, 2720, 1410, 3335)),
    'client-consultation': (248, 0, 1440, 900),
    'stylist-clients-full': ('stylist-clients-full', (248, 0, 1440, 1300)),
    'manager-analytics-full': ('manager-analytics-full', (248, 0, 1440, 1350)),
    'admin-business-full': ('admin-business-full', (248, 0, 1440, 1300)),
    'manager-approvals': (248, 0, 1440, 640),
    'admin-cash-switch': (850, 60, 1440, 620),
    'stripe-filled': ('stripe-filled', (100/1.5, 20/1.5, 1180/1.5, 760/1.5)),
    'staff-pay-pills-after': (248, 0, 1440, 640),
}


def make(name):
    spec = BOX.get(name, MAIN)
    src = name
    if isinstance(spec, tuple) and isinstance(spec[0], str):
        src, spec = spec
    im = Image.open(SHOTS / f'{src}.jpg')
    x0, y0, x1, y1 = [round(v * S) for v in spec]
    im = im.crop((x0, y0, min(x1, im.width), min(y1, im.height)))
    if im.width > 1700:
        im = im.resize((1700, round(im.height * 1700 / im.width)), Image.LANCZOS)
    p = OUT / f'{name}.jpg'
    im.convert('RGB').save(p, quality=82, optimize=True)
    return p.name


if __name__ == '__main__':
    import sys
    for n in sys.argv[1:]:
        print(make(n))
