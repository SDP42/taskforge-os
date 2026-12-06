"""QR codes for the deck's last slide (img/qr-*.png). Run: backend/.venv/bin/python docs/deck/make_qr.py"""
from pathlib import Path

import qrcode

LINKS = {
    "prototype": "https://taskforge-os.onrender.com/",
    "server": "http://139.99.135.145/",
    "github": "https://github.com/SDP42/taskforge-os",
    "solution": "https://drive.google.com/file/d/1hgSFFofZQzyaBdDImQuyiOCHtefaKq3T/view?usp=sharing",
    "demo": "https://drive.google.com/file/d/1DKmA8SIlwRGBUtBx2MAZ666Ar8f5FlAw/view?usp=sharing",
    "report": "https://drive.google.com/file/d/1aTB-3t7uOSnWfLendC-MqcWt1k4hZQuB/view?usp=sharing",
    "technical": "https://drive.google.com/file/d/1INoBRLNybAbj2gC1ZxDgVGjssCz5WMXD/view?usp=sharing",
    "downloads": "https://taskforge-os.onrender.com/downloads",
}
OUT = Path(__file__).resolve().parent / "img"
for name, url in LINKS.items():
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=16, border=2)
    q.add_data(url)
    q.make(fit=True)
    q.make_image(fill_color="#0E0D0C", back_color="#FFF7EA").save(OUT / f"qr-{name}.png")
    print(name, url)
