#!/usr/bin/env python3
"""Weiterleitung localhost:15555 -> Uhr:5555 für adb.

macOS lässt den Hintergrunddienst von adb manchmal nicht ins lokale WLAN
("No route to host"), obwohl die Uhr erreichbar ist. adb verbindet sich dann
mit 127.0.0.1:15555 und dieses Skript reicht alles an die Uhr weiter.

Aufruf: python3 uhr-weiterleitung.py 192.168.178.29:5555
"""
import socket
import sys
import threading

ziel = (sys.argv[1] if len(sys.argv) > 1 else open(".uhr-adresse").read()).strip()
host, _, port = ziel.partition(":")
ZIEL = (host, int(port or 5555))
LOKAL = ("127.0.0.1", 15555)


def pumpe(a, b):
    try:
        while True:
            daten = a.recv(65536)
            if not daten:
                break
            b.sendall(daten)
    except OSError:
        pass
    finally:
        for s in (a, b):
            try:
                s.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass


srv = socket.socket()
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(LOKAL)
srv.listen(4)
print(f"Weiterleitung bereit: {LOKAL[0]}:{LOKAL[1]} -> {ZIEL[0]}:{ZIEL[1]}", flush=True)
while True:
    c, _ = srv.accept()
    try:
        u = socket.create_connection(ZIEL, timeout=10)
        u.settimeout(None)
    except OSError as e:
        print("Uhr nicht erreichbar:", e, flush=True)
        c.close()
        continue
    print("adb verbunden", flush=True)
    threading.Thread(target=pumpe, args=(c, u), daemon=True).start()
    threading.Thread(target=pumpe, args=(u, c), daemon=True).start()
