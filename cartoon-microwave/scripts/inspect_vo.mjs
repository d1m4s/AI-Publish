import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadEnv(envPath) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i === -1) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnv(path.join(rootDir, '.env'));

const wavPath = path.join(rootDir, 'audio', 'vo_raw.wav');
const buf = fs.readFileSync(wavPath);
const sampleRate = buf.readUInt32LE(24);
const channels = buf.readUInt16LE(22);
const bits = buf.readUInt16LE(34);
const dataOffset = 44;
const totalSamples = (buf.length - dataOffset) / (channels * (bits / 8));
const duration = totalSamples / sampleRate;
console.log(`WAV info: ${sampleRate}Hz, ${channels}ch, ${bits}bit, duration=${duration.toFixed(2)}s`);

// Compute 50ms RMS chunks to find pauses
const winSamples = Math.floor(sampleRate * 0.05);
let activeStart = null;
const segments = [];
for (let s = 0; s < totalSamples; s += winSamples) {
  let sumSq = 0;
  const count = Math.min(winSamples, totalSamples - s);
  for (let j = 0; j < count; j++) {
    const sample = buf.readInt16LE(dataOffset + (s + j) * 2) / 32768;
    sumSq += sample * sample;
  }
  const rms = Math.sqrt(sumSq / count);
  const t = s / sampleRate;
  if (rms > 0.015) {
    if (activeStart === null) activeStart = t;
  } else {
    if (activeStart !== null && t - activeStart > 0.15) {
      segments.push({ start: Number(activeStart.toFixed(2)), end: Number(t.toFixed(2)) });
      activeStart = null;
    } else if (activeStart !== null && t - activeStart <= 0.15) {
      // ignore tiny blip
    }
  }
}
if (activeStart !== null) {
  segments.push({ start: Number(activeStart.toFixed(2)), end: Number(duration.toFixed(2)) });
}
console.log('Detected speech bursts:', segments);
