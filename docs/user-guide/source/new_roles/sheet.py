"""Contact sheet of pictures for checking. Usage: python sheet.py <prefix> <out.png> [cols] [thumb width]"""
import pathlib, sys
from PIL import Image, ImageDraw
HERE = pathlib.Path(__file__).parent
pre, out = sys.argv[1], sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 3; W = int(sys.argv[4]) if len(sys.argv) > 4 else 720
fs = sorted((HERE / 'shots').glob(pre + '*'), key=lambda f: f.stat().st_mtime)
ims = []
for f in fs:
    im = Image.open(f).convert('RGB'); im = im.resize((W, round(im.height * W / im.width)))
    d = ImageDraw.Draw(im); d.rectangle((0, 0, 190, 15), fill='black'); d.text((4, 2), f.stem, fill='white'); ims.append(im)
per = cols * 3
for part in range(0, len(ims), per):
    chunk = ims[part:part + per]; H = max(i.height for i in chunk)
    sheet = Image.new('RGB', (cols * (W + 6), ((len(chunk) + cols - 1) // cols) * (H + 6)), 'white')
    for i, im in enumerate(chunk): sheet.paste(im, ((i % cols) * (W + 6), (i // cols) * (H + 6)))
    name = out.replace('.png', f'-{part // per}.png'); sheet.save(name); print(name, sheet.size)
