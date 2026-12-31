"""Recover the pictures of the five original role guides from the two complete PDFs.
The original screenshots were kept outside the repository and are gone; the PDFs still hold every picture as its
original JPEG. Pictures are read in reading order and named after the figures in content.py / app_content.py."""
import hashlib, pathlib, sys
HERE = pathlib.Path(__file__).parent
SRC = HERE.parent
sys.path.insert(0, str(SRC)); sys.path.insert(0, str(SRC / 'app'))
import content, app_content
import pypdfium2 as pdfium, pypdfium2.raw as raw

ORDER = ['client', 'stylist', 'student', 'manager', 'admin']
WEB = ['signin', 'switch-role'] + [n for k in ORDER for sec in content.CHAPTERS[k] for n, _ in sec[3]]
APP = [n for sec in app_content.START for n, _ in sec[3]] + [n for k in ORDER for sec in app_content.CHAPTERS[k] for n, _ in sec[3]]


def recover(pdf, names, dest):
    dest.mkdir(exist_ok=True)
    d = pdfium.PdfDocument(str(pdf)); found = []
    for i in range(len(d)):
        objs = list(d[i].get_objects(filter=[raw.FPDF_PAGEOBJ_IMAGE], max_depth=4))
        objs.sort(key=lambda o: (-round(o.get_bounds()[3] / 12), o.get_bounds()[0]))   # top to bottom, then left to right
        found += objs
    assert len(found) == len(names), (len(found), len(names))
    seen = {}
    for name, obj in zip(names, found):
        tmp = dest / f'{name}.tmp'
        obj.extract(str(tmp))                         # writes <tmp>.jpg with the original JPEG data
        out = next(dest.glob(f'{name}.tmp.*'))
        h = hashlib.sha1(out.read_bytes()).hexdigest()
        assert seen.setdefault(name, h) == h, f'{name} is two different pictures'
        target = dest / f'{name}{out.suffix}'
        target.unlink(missing_ok=True); out.rename(target)
    kinds = {}
    for f in dest.iterdir(): kinds[f.suffix] = kinds.get(f.suffix, 0) + 1
    print(pdf.name, '->', dest, len(seen), 'pictures', kinds)


if __name__ == '__main__':
    recover(SRC.parent / 'Vela-Muse-Complete-User-Guide.pdf', WEB, SRC / 'figs')
    recover(SRC.parent / 'Vela-Muse-App-Complete-User-Guide.pdf', APP, SRC / 'app' / 'figs')
