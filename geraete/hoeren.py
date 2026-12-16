"""Spracherkennung auf dem Mac (Whisper, lokal, ohne Internet). Wird von bridge.js gestartet.

Das Handy nimmt nur auf und schickt den Ton; hier wird daraus Text. Grund: Seit iOS 27 bleibt die Spracherkennung von
Safari nach dem ersten Stoppen taub (https://bugs.webkit.org/show_bug.cgi?id=321436).

Ablauf: je Zeile ein Auftrag auf stdin {"id": 1, "path": "….wav"} → eine Zeile auf stdout {"id": 1, "text": "…"}.
WAV: 16 kHz, mono, 16 Bit. Start mit dem Python von mlx_whisper (siehe bridge.js).
"""
import json, os, sys, wave
os.environ["HF_HUB_OFFLINE"] = "1"   # nie ungefragt ein Modell herunterladen (1,6 GB)
out, sys.stdout = sys.stdout, sys.stderr   # nur Antworten auf stdout, Meldungen der Bibliotheken auf stderr
import numpy as np
import mlx_whisper

MODEL = os.environ.get("WHISPER_MODEL", "mlx-community/whisper-large-v3-turbo")
# Whisper schreibt Namen eher richtig, wenn es sie vorher „gesehen“ hat (Platz für rund 200 Wortteile)
PROMPT = ("Fahrgast in der Münchner U-Bahn. Haltestellen: Fröttmaning, Odeonsplatz, Giselastraße, Kieferngarten, "
          "Moosach, Olympia-Einkaufszentrum, Feldmoching, Harthof, Hasenbergl, Messestadt, Trudering, Innsbrucker Ring, "
          "Laim, Westendstraße, Theresienwiese, Lehel, Arabellapark, Mangfallplatz, Wettersteinplatz, Thalkirchen, "
          "Obersendling, Großhadern, Garching.")


def reply(obj):
    out.write(json.dumps(obj, ensure_ascii=False) + "\n")
    out.flush()


def transcribe(audio):
    r = mlx_whisper.transcribe(audio, path_or_hf_repo=MODEL, language="de", initial_prompt=PROMPT, temperature=0.0,
                               condition_on_previous_text=False, verbose=None)
    # Bei Stille erfindet Whisper gern Text: solche Abschnitte weglassen
    text = " ".join(s["text"].strip() for s in r["segments"] if s["no_speech_prob"] < 0.6 and s["avg_logprob"] > -1.0).strip()
    return text if any(ch.isalpha() for ch in text) else ""


try:
    transcribe(np.zeros(16000, dtype=np.float32))   # Modell laden, damit der erste Satz nicht warten muss
except Exception as e:
    reply({"ready": False, "error": f"{type(e).__name__}: {e}"[:300]})
    sys.exit(1)
reply({"ready": True})

for line in sys.stdin:
    job = {}
    try:
        job = json.loads(line)
        with wave.open(job["path"]) as w:
            audio = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        peak = float(np.abs(audio).max()) if len(audio) else 0
        loud = peak > 0.01   # darunter ist es nur Rauschen
        if loud:
            audio = audio * min(20, 0.9 / peak)   # leise Aufnahmen anheben
        reply({"id": job["id"], "text": transcribe(audio) if loud and len(audio) > 3200 else ""})
    except Exception as e:
        reply({"id": job.get("id"), "error": f"{type(e).__name__}: {e}"[:300]})
