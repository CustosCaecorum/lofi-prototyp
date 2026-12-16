// =====================================================================
//  Hören: Ton vom Handy → Text, lokal auf dem Mac (startet hoeren.py mit Whisper).
//  Läuft nur, wenn mlx_whisper installiert und das Modell schon geladen ist; sonst erkennt das Handy selbst.
//  Einrichten (Mac mit Apple-Chip):  uv tool install mlx-whisper  und einmal das Modell laden (siehe README)
// =====================================================================
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAX_BYTES = 1500000;        // etwa 45 s Ton
let proc = null, ready = false, nextId = 1;
const jobs = new Map();

// Python, mit dem mlx_whisper installiert ist: steht in der ersten Zeile des Programms
function findPython() {
  const dirs = [path.join(os.homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', ...(process.env.PATH || '').split(':')];
  for (const d of dirs) {
    try {
      const first = fs.readFileSync(path.join(d, 'mlx_whisper'), 'utf8').split('\n')[0];
      if (first.startsWith('#!') && fs.existsSync(first.slice(2).trim())) return first.slice(2).trim();
    } catch {}
  }
  return null;
}

function start(onChange) {
  const py = findPython();
  if (!py) return onChange(false, 'mlx_whisper ist nicht installiert');
  proc = spawn(py, [path.join(__dirname, 'hoeren.py')], { stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = '', why = '';
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (d) => {
    buf += d;
    for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) {
      let m; try { m = JSON.parse(buf.slice(0, i)); } catch { continue; }
      if ('ready' in m) { ready = m.ready; why = m.error || ''; if (ready) onChange(true); continue; }
      const job = jobs.get(m.id);
      if (job) { jobs.delete(m.id); m.error ? job.reject(new Error(m.error)) : job.resolve(m.text); }
    }
  });
  proc.stdin.on('error', () => {});
  const gone = (err) => {
    if (!proc) return;
    proc = null; ready = false;
    for (const job of jobs.values()) job.reject(new Error('Whisper beendet'));
    jobs.clear();
    onChange(false, why || (err && err.message) || 'Whisper beendet');
  };
  proc.on('error', gone);
  proc.on('exit', () => gone());
}
process.on('exit', () => { if (proc) proc.kill(); });

async function transcribe(wav) {
  if (!ready) throw new Error('Whisper ist nicht bereit');
  const id = nextId++, file = path.join(os.tmpdir(), `begleiter-${process.pid}-${id}.wav`);
  await fs.promises.writeFile(file, wav, { mode: 0o600 });
  try {
    return await new Promise((resolve, reject) => {
      jobs.set(id, { resolve, reject });
      proc.stdin.write(JSON.stringify({ id, path: file }) + '\n');
      setTimeout(() => { if (jobs.delete(id)) reject(new Error('Whisper antwortet nicht')); }, 20000);
    });
  } finally { fs.promises.unlink(file).catch(() => {}); }   // Aufnahmen nicht aufheben
}

module.exports = { start, transcribe, isReady: () => ready, MAX_BYTES };
