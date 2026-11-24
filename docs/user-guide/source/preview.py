"""Render PDF pages to a contact sheet for checking. Usage: python preview.py <pdf> <out.jpg> [first last] [cols]"""
import sys
import pypdfium2 as pdfium
from PIL import Image

pdf = pdfium.PdfDocument(sys.argv[1])
first = int(sys.argv[3]) if len(sys.argv) > 3 else 1
last = int(sys.argv[4]) if len(sys.argv) > 4 else len(pdf)
cols = int(sys.argv[5]) if len(sys.argv) > 5 else 4
pages = []
for i in range(first - 1, min(last, len(pdf))):
    im = pdf[i].render(scale=1.1).to_pil()
    pages.append(im)
w, h = pages[0].size
rows = (len(pages) + cols - 1) // cols
sheet = Image.new('RGB', (cols * (w + 10), rows * (h + 10)), '#888')
for k, im in enumerate(pages):
    sheet.paste(im, ((k % cols) * (w + 10), (k // cols) * (h + 10)))
sheet.save(sys.argv[2], quality=80)
print('pages', len(pdf), 'shown', len(pages), sheet.size)
