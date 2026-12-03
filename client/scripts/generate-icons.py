"""Generate the Bar Easy cocktail app mark (requires Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw
out = Path(__file__).resolve().parents[1] / 'public' / 'icons'
out.mkdir(parents=True, exist_ok=True)
im = Image.new('RGB', (1024,1024)); px=im.load()
for y in range(1024):
    for x in range(1024):
        t=(x+y)/2046
        px[x,y]=(int(109*(1-t)+14*t),int(40*(1-t)+165*t),int(217*(1-t)+190*t))
d=ImageDraw.Draw(im)
d.polygon([(290,322),(734,322),(512,567)],fill='white')
d.polygon([(338,345),(686,345),(512,535)],fill='#d4fa56')
d.line([(512,560),(512,730)], fill='white', width=25)
d.rounded_rectangle((406,721,618,746),radius=12,fill='white')
d.line([(585,424),(686,266)],fill='#17304f',width=12)
d.ellipse((568,386,612,430),fill='#15803d')
for name,size in [('icon-192.png',192),('icon-512.png',512),('maskable-512.png',512),('apple-touch-icon.png',180)]:
    im.resize((size,size),Image.Resampling.LANCZOS).save(out/name)
