import sys, pathlib
from PIL import Image, ImageDraw
pat = sys.argv[1]; out = sys.argv[2]
fs = sorted(pathlib.Path('shots').glob(pat))
W, H, cols = 300, 667, 8
rows = (len(fs) + cols - 1) // cols
sheet = Image.new('RGB', (cols * W, rows * (H + 20)), 'white'); d = ImageDraw.Draw(sheet)
for i, f in enumerate(fs):
    im = Image.open(f).convert('RGB'); im.thumbnail((W, H)); x = (i % cols) * W; y = (i // cols) * (H + 20)
    sheet.paste(im, (x, y + 20)); d.text((x + 3, y + 4), f.stem[:40], fill='black')
sheet.save(out, quality=80); print(len(fs), sheet.size)
