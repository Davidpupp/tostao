"""Decodifica as amostras de scripts/amostras-qr.ts com o ZXing (leitor independente).

Uso:  node scripts/amostras-qr.ts | python scripts/verificar-qr.py
Requer: pip install zxing-cpp pillow
"""
import json
import sys

import zxingcpp
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")
amostras = json.loads(sys.stdin.buffer.read().decode("utf-8"))
falhas = 0
versoes = set()
for a in amostras:
    linhas = a["linhas"]
    n = len(linhas)
    escala, margem = 4, 4
    lado = (n + margem * 2) * escala
    img = Image.new("L", (lado, lado), 255)
    px = img.load()
    for y, linha in enumerate(linhas):
        for x, c in enumerate(linha):
            if c == "1":
                for dy in range(escala):
                    for dx in range(escala):
                        px[(x + margem) * escala + dx, (y + margem) * escala + dy] = 0
    lidos = zxingcpp.read_barcodes(img, formats=zxingcpp.BarcodeFormat.QRCode)
    ok = len(lidos) == 1 and lidos[0].text == a["texto"]
    versoes.add(a["versao"])
    if not ok:
        falhas += 1
        lido = lidos[0].text[:40] if lidos else None
        print(f"FALHOU v{a['versao']}-{a['nivel']} ({len(a['texto'])} chars): lido={lido!r}")

print(f"{len(amostras) - falhas}/{len(amostras)} QR Codes decodificados corretamente "
      f"(versões {min(versoes)}–{max(versoes)}, {len(versoes)} versões distintas)")
sys.exit(1 if falhas else 0)
