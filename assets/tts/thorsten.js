// Thorsten-Stimme (Piper, Modell de_DE-thorsten-medium) live im Browser – ohne Internet.
// Text -> Lautschrift (espeak-ng als WebAssembly, piper_phonemize.*) -> Modell (onnxruntime-web) -> Audio.
// Braucht vorher: assets/tts/ort.wasm.min.js und assets/tts/piper_phonemize.js (beide als <script>).
// Modell: github.com/thorstenMueller/Thorsten-Voice (CC0), Dateien von huggingface.co/rhasspy/piper-voices.
// Ablauf nach dem Vorbild von @mintplex-labs/piper-tts-web (MIT).
window.Thorsten = (() => {
  const BASE = "assets/tts/";
  const MODEL = BASE + "de_DE-thorsten-medium.onnx";
  let session = null, config = null, loading = null;

  function load() {
    if (!loading) loading = (async () => {
      ort.env.wasm.wasmPaths = BASE;
      ort.env.wasm.numThreads = 1;     // mehrere Threads gehen nur mit speziellen Server-Headern
      config = await (await fetch(MODEL + ".json")).json();
      const model = await (await fetch(MODEL)).arrayBuffer();
      session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
    })().catch(e => { loading = null; throw e; });
    return loading;
  }

  // Text -> Phonem-Nummern für das Modell
  function phonemize(text) {
    return new Promise((resolve, reject) => {
      createPiperPhonemize({
        print: out => { try { resolve(JSON.parse(out).phoneme_ids); } catch (e) { reject(e); } },
        printErr: msg => reject(new Error(msg)),
        locateFile: f => BASE + f,
      }).then(m => m.callMain(["-l", config.espeak.voice, "--input", JSON.stringify([{ text }]), "--espeak_data", "/espeak-ng-data"]))
        .catch(reject);
    });
  }

  // Liefert { samples: Float32Array, sampleRate }. speed > 1 = schneller sprechen.
  async function synth(text, speed = 1) {
    await load();
    const ids = await phonemize(text.trim());
    const inf = config.inference;
    const feeds = {
      input: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
      input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)])),
      scales: new ort.Tensor("float32", Float32Array.from([inf.noise_scale, inf.length_scale / speed, inf.noise_w])),
    };
    const { output } = await session.run(feeds);
    return { samples: output.data, sampleRate: config.audio.sample_rate };
  }

  return { load, synth, get ready() { return !!session; } };
})();
