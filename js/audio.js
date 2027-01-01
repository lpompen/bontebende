// Afspelen met WebAudio. Start pas na de eerste aanraking (iOS); aan/uit wordt onthouden.
import { render, HZ } from './synth.js';

const SLEUTEL = 'bontebende-geluid', buffers = new Map();
let context, muziek = null, wilMuziek = false, aan = true;
try { aan = localStorage.getItem(SLEUTEL) !== 'uit'; } catch { /* privémodus */ }

function buffer(naam) {
  if (!buffers.has(naam)) {
    const samples = render(naam), b = context.createBuffer(1, samples.length, HZ);
    b.getChannelData(0).set(samples); buffers.set(naam, b);
  }
  return buffers.get(naam);
}
function bron(naam, herhaal) {
  const s = context.createBufferSource();
  s.buffer = buffer(naam); s.loop = herhaal; s.connect(context.destination); s.start();
  return s;
}
function werkMuziekBij() {
  const moet = aan && wilMuziek && context?.state === 'running' && !document.hidden;
  if (moet && !muziek) muziek = bron('deuntje', true);
  else if (!moet && muziek) { muziek.stop(); muziek = null; }
}
export function ontgrendel() {
  const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Audio) return;
  context ??= new Audio();
  if (context.state !== 'running') context.resume().then(werkMuziekBij).catch(() => {});
}
export function speel(naam) { if (aan && context?.state === 'running') bron(naam, false); }
export function zetMuziek(v) { wilMuziek = v; werkMuziekBij(); }
export const isAan = () => aan;
export function zetAan(v) {
  aan = v;
  try { localStorage.setItem(SLEUTEL, v ? 'aan' : 'uit'); } catch { /* niet bewaard */ }
  werkMuziekBij();
}
addEventListener('visibilitychange', werkMuziekBij);
