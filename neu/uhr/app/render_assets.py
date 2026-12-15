"""Rechnet die Figma-Grafiken aus ../../assets/watch/*.svg in PNG um (1 Pixel = 1 Pixel der Uhr, 416 x 416).
Aufruf: python3 render_assets.py   (braucht: pip install cairosvg)
Ohne cairosvg geht es auch mit Chrome, je Bild:
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
    --default-background-color=00000000 --window-size=416,416 --screenshot=assets/watch/idle.png file:///…/assets/watch/idle.svg
  (--window-size = width/height aus der SVG, z. B. 129,115 für icon-umsteigen – sonst sitzen die Symbole falsch)"""
import glob, os
import cairosvg
here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, "..", "..", "assets", "watch")
dst = os.path.join(here, "assets", "watch")
os.makedirs(dst, exist_ok=True)
for f in sorted(glob.glob(os.path.join(src, "*.svg"))):
    out = os.path.join(dst, os.path.basename(f)[:-4] + ".png")
    cairosvg.svg2png(url=f, write_to=out)
    print(os.path.basename(out))
