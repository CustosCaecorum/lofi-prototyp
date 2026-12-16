import zipfile, sys
src, dex, dst = sys.argv[1:4]
zin = zipfile.ZipFile(src)
zout = zipfile.ZipFile(dst, "w")
def add(name, data, compress):
    zi = zipfile.ZipInfo(name, date_time=(2026, 11, 20, 12, 0, 0))
    zi.compress_type = compress
    zi.external_attr = 0o644 << 16
    if compress == zipfile.ZIP_STORED:      # wie zipalign: Daten auf 4 Bytes ausrichten
        pos = zout.fp.tell()
        hdr = 30 + len(name.encode())
        zi.extra = b"\0" * ((4 - (pos + hdr) % 4) % 4)
    zout.writestr(zi, data)
for i in zin.infolist():
    n = i.filename
    if n.startswith("META-INF/") and n.endswith((".RSA", ".SF", ".MF", ".DSA")): continue
    if n.startswith("assets/watch/"): continue        # Bilder kommen frisch aus assets/watch/ (siehe unten)
    if n == "classes3.dex":
        add(n, open(dex, "rb").read(), zipfile.ZIP_DEFLATED); continue
    data = zin.read(n)
    if n == "resources.arsc":   # App-Name auf der Uhr (gleich lang, damit die Datei gültig bleibt)
        data = data.replace(b"WoZ Watch", b"Begleiter")
    add(n, data, zipfile.ZIP_STORED if n == "resources.arsc" else i.compress_type)
import glob, os
here = os.path.dirname(os.path.abspath(__file__))
for f in sorted(glob.glob(os.path.join(here, "assets", "watch", "*.png"))):
    add("assets/watch/" + os.path.basename(f), open(f, "rb").read(), zipfile.ZIP_STORED)
zout.close()
print("ok")
