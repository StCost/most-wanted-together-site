# Headings in the game's own font (font_mw_body from GLOBAL/GLOBALA.BUN), for the mod page and the map page.
#   python -I tools/build_ui.py
# Needs the game install and D:/nfsmw-district-map/tools (font.py reads the font metrics and atlas).
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, r"D:/nfsmw-district-map/tools")
from font import GameFont

OUT = os.path.join(HERE, "..", "media", "ui")
os.makedirs(OUT, exist_ok=True)
AMBER, WHITE = (244, 172, 62), (236, 232, 220)
gf = GameFont()

# big titles: smoothed, white with a dark outline (like the map's borough names)
TITLES = {"rockport": "ROCKPORT", "what-you-get": "WHAT YOU GET", "install": "INSTALL", "download": "DOWNLOAD",
          "ride-with-us": "RIDE WITH US", "screens": "SCREENSHOTS",
          "made-by": "MADE BY"}
for key, text in TITLES.items():
    gf.render(text, 6, WHITE, ow=5).save(os.path.join(OUT, f"t-{key}.png"), optimize=True)
# panel headers: amber caps at 2x, kept pixel-sharp (as the game's menu windows)
HEADS = {"legend": "LEGEND", "streets": "STREETS BY NUMBER", "you-need": "YOU NEED", "latest": "LATEST RELEASE",
         "features": "CO-OP FEATURES", "steps": "STEPS"}
for key, text in HEADS.items():
    gf.render(text, 2, AMBER, ow=0, smooth=False).save(os.path.join(OUT, f"h-{key}.png"), optimize=True)
print("written:", sorted(os.listdir(OUT)))
