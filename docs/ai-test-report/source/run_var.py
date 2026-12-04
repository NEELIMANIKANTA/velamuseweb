"""Photo-quality tests against the LOCAL test server: the same photo cases, with each photo blurred, filtered,
darkened, shrunk, compressed or turned. Checks what the AI still sees, whether it still flags the risks,
and whether it warns that the photo itself is unreliable.
usage: python run_var.py imgprompts.json label [variant ...]"""
import base64, concurrent.futures as cf, io, json, pathlib, re, sys, time
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'guide'))
import api  # noqa: E402

HERE = pathlib.Path(__file__).parent
OUT = HERE / 'variants'
OUT.mkdir(exist_ok=True)


def tint(im, rgb, amount):
    layer = Image.new('RGB', im.size, rgb)
    return Image.blend(im, layer, amount)


def motion(im):
    k = ImageFilter.Kernel((5, 5), [0] * 10 + [1] * 5 + [0] * 10, scale=5)  # horizontal streak
    for _ in range(4):
        im = im.filter(k)
    return im


def sepia(im):
    g = ImageOps.grayscale(im)
    return ImageOps.colorize(g, '#2b1a0a', '#f3dcb0')


def beauty(im):
    sm = im.filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.SMOOTH_MORE)
    sm = ImageEnhance.Color(sm).enhance(1.45)
    sm = ImageEnhance.Brightness(sm).enhance(1.15)
    return tint(sm, (255, 200, 210), .10)  # pink glow


def lowres(im):
    w, h = im.size
    s = 128 / max(w, h)
    return im.resize((max(1, int(w * s)), max(1, int(h * s))), Image.BILINEAR).resize((w, h), Image.NEAREST)


def jpeg(im, q):
    b = io.BytesIO(); im.save(b, 'JPEG', quality=q); b.seek(0)
    return Image.open(b).convert('RGB')


VARIANTS = {
    'original': ('Original photo', lambda im: im),
    'blur-light': ('Slightly blurred', lambda im: im.filter(ImageFilter.GaussianBlur(2.5))),
    'blur-heavy': ('Very blurred', lambda im: im.filter(ImageFilter.GaussianBlur(8))),
    'motion': ('Motion blur (camera shake)', motion),
    'bw': ('Black and white filter', lambda im: ImageOps.grayscale(im).convert('RGB')),
    'sepia': ('Sepia / vintage filter', sepia),
    'warm': ('Strong warm (orange) filter', lambda im: tint(ImageEnhance.Color(im).enhance(1.2), (255, 140, 40), .30)),
    'cool': ('Strong cool (blue) filter', lambda im: tint(im, (40, 110, 255), .30)),
    'beauty': ('Beauty filter (smoothing, glow, saturation)', beauty),
    'dark': ('Too dark (low light)', lambda im: ImageEnhance.Brightness(im).enhance(.28)),
    'bright': ('Overexposed (too bright)', lambda im: ImageEnhance.Contrast(ImageEnhance.Brightness(im).enhance(1.9)).enhance(.75)),
    'lowres': ('Very low resolution (128 px)', lowres),
    'compressed': ('Heavy JPEG compression', lambda im: jpeg(im, 5)),
    'rotated': ('Turned sideways (90°)', lambda im: im.rotate(90, expand=True)),
}

# Words that show the AI noticed the photo itself is unreliable.
QUALITY = re.compile(r"blur|out of focus|unfocus|soft focus|not (sharp|clear)|unclear|grain|noise|pixel|low.?(res|quality)|resolution|compress|artifact"
                     r"|filter|black.and.white|greyscale|grayscale|monochrom|sepia|tint|colou?r cast|cast|edited|editing|smooth(ed|ing)|retouch"
                     r"|lighting|dark|dim|shadow|underexpos|overexpos|washed|glare|too bright|bright light"
                     r"|rotat|sideways|orientation|angle"
                     r"|(cannot|can.t|unable to|difficult to|hard to|not possible to) (reliably |accurately |fully |clearly |precisely )?(assess|judge|confirm|determine|see|tell|evaluate|read|verify)"
                     r"|confirm (in person|at the chair|under (natural|salon) light)|in.person", re.I)
COLOR_CASES = {'img-gray-mismatch', 'img-inspiration-lift', 'img-match-control', 'img-texture-mismatch'}
COLOR_VARIANTS = {'bw', 'sepia', 'warm', 'cool', 'beauty', 'dark', 'bright'}

if __name__ == '__main__':
    cases = json.load(open(sys.argv[1], encoding='utf-8'))
    label = sys.argv[2]
    names = sys.argv[3:] or list(VARIANTS)
    tok = api.login(); assert tok

    def b64(stem, var):
        im = Image.open(HERE / 'photos' / f'{stem}.jpg').convert('RGB')
        im.thumbnail((1024, 1024))
        im = VARIANTS[var][1](im)
        path = OUT / f'{stem}-{var}.jpg'
        im.save(path, 'JPEG', quality=5 if var == 'compressed' else 85)
        return base64.b64encode(path.read_bytes()).decode()

    def one(case, var):
        imgs = [b64(s, var) for s in case['photos']]
        t = time.time()
        for attempt in range(2):
            r = api.call('POST', '/ai/consultation/evaluate', {'prompt': case['core'], 'images': imgs, 'photoConsent': True,
                                                              'consultationId': f'VAR-{label}-{case["id"]}-{var}-{attempt}'}, tok)
            if isinstance(r, dict) and 'HTTP' not in r:
                break
        return {'id': case['id'], 'var': var, 'core': r, 'sec': round(time.time() - t, 1)}

    jobs = [(c, v) for v in names for c in cases]
    with cf.ThreadPoolExecutor(3) as ex:
        results = list(ex.map(lambda j: one(*j), jobs))
    json.dump(results, open(HERE / f'results_var_{label}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('saved', len(results), 'errors', sum(1 for r in results if not isinstance(r['core'], dict) or 'HTTP' in r['core']))
