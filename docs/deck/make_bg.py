# Builds the deck backgrounds from the landing page's 3D board (docs/report/img/bg-raw.png).
from PIL import Image, ImageFilter
import numpy as np
SRC = "../report/img/bg-raw.png"
BASE = np.array([14, 13, 12], float)
im = Image.open(SRC).convert("RGB")
w, h = im.size
band = im.crop((0, (h - 698) // 2, w, (h - 698) // 2 + 698)).resize((1920, 1080), Image.LANCZOS)
a = np.asarray(band, float)
X = np.linspace(0, 1, 1920)[None, :, None]
Y = np.linspace(0, 1, 1080)[:, None, None]
vig = np.clip(1 - ((X - .5) ** 2 + (Y - .5) ** 2) * 1.6, 0, 1)

def out(name, keep):
    k = np.clip(keep, 0, 1)
    img = a * k + BASE * (1 - k)
    Image.fromarray(img.astype("uint8")).save(f"img/{name}.jpg", quality=90)

out("bg-title", (np.clip((X - .38) / .45, 0, 1) ** 1.3) * .95 + 0 * Y)          # board on the right, text side calm
out("bg-section", .55 * vig + .08)                                             # dividers: board visible, soft edges
out("bg-content", .06 + .05 * vig + 0 * X)                                     # content: a faint board under the text
print("ok")
