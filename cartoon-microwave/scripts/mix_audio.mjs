import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function getFfmpegPath() {
  return execFileSync('python', ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], {
    encoding: 'utf8'
  }).trim();
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function writeWav(filePath, floatSamples, sampleRate = 48000) {
  const numSamples = floatSamples.length;
  const buf = Buffer.alloc(44 + numSamples * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + numSamples * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

function addWhoosh(buf, sr, startSec, durSec = 0.24, gain = 0.22, seed = 1) {
  const rng = mulberry32(seed);
  const start = Math.floor(startSec * sr);
  const len = Math.floor(durSec * sr);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const u = i / len;
    const env = Math.sin(u * Math.PI);
    const cutoff = 0.04 + Math.sin(u * Math.PI) * 0.25;
    const noise = rng() * 2 - 1;
    lp = lp + cutoff * (noise - lp);
    buf[idx] += lp * env * gain;
  }
}

function addPop(buf, sr, startSec, f0 = 320, f1 = 760, durSec = 0.09, gain = 0.24) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(durSec * sr);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const u = i / len;
    const f = f0 + (f1 - f0) * u;
    phase += (2 * Math.PI * f) / sr;
    const env = Math.sin(u * Math.PI) * (1 - u * 0.4);
    buf[idx] += Math.sin(phase) * env * gain;
  }
}

function addBeep(buf, sr, startSec, freq = 1320, durSec = 0.14, gain = 0.22) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(durSec * sr);
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const u = i / len;
    const env = Math.min(1, u * 15) * Math.exp(-u * 4.5);
    const s = Math.sin(2 * Math.PI * freq * (i / sr)) + 0.35 * Math.sin(2 * Math.PI * freq * 1.5 * (i / sr));
    buf[idx] += s * env * gain;
  }
}

function addSciFiHum(buf, sr, startSec, durSec = 3.2, gain = 0.14) {
  const start = Math.floor(startSec * sr);
  const len = Math.floor(durSec * sr);
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const u = i / len;
    const t = i / sr;
    const env = Math.min(1, u * 6) * Math.min(1, (1 - u) * 6);
    const mod = 0.5 + 0.5 * Math.sin(2 * Math.PI * 6.5 * t);
    const s = Math.sin(2 * Math.PI * 190 * t) * 0.6 + Math.sin(2 * Math.PI * 380 * t) * 0.3 * mod;
    buf[idx] += s * env * gain;
  }
}

function addExplosion(buf, sr, startSec, durSec = 1.15, gain = 0.55) {
  const rng = mulberry32(999);
  const start = Math.floor(startSec * sr);
  const len = Math.floor(durSec * sr);
  let phase = 0;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= buf.length) continue;
    const u = i / len;
    const freq = 115 * Math.exp(-u * 4.2) + 28;
    phase += (2 * Math.PI * freq) / sr;
    const sub = Math.sin(phase) * Math.exp(-u * 3.8);
    const noise = rng() * 2 - 1;
    lp = lp + 0.14 * (noise - lp);
    const crack = lp * Math.exp(-u * 4.8);
    buf[idx] += (sub * 0.8 + crack * 0.9) * gain;
  }
}

function generateBgm(totalSamples, sr, rms30fps) {
  const out = new Float32Array(totalSamples);
  // Playful 120 BPM pizzicato/marimba science loop (4 chords: C, G, Am, F)
  const stepSec = 0.25; // 8th note at 120 BPM
  const chords = [
    [261.63, 329.63, 392.0, 523.25], // C
    [196.0, 293.66, 392.0, 493.88],  // G
    [220.0, 261.63, 329.63, 440.0],  // Am
    [174.61, 261.63, 349.23, 440.0]  // F
  ];
  const pattern = [0, 2, 1, 3, 0, 2, 3, 1];
  const totalSteps = Math.ceil((totalSamples / sr) / stepSec);

  for (let st = 0; st < totalSteps; st++) {
    const chord = chords[Math.floor(st / 8) % chords.length];
    const noteFreq = chord[pattern[st % pattern.length]];
    const bassFreq = chord[0] * 0.5;
    const start = Math.floor(st * stepSec * sr);
    const noteLen = Math.floor(0.22 * sr);

    for (let i = 0; i < noteLen; i++) {
      const idx = start + i;
      if (idx >= totalSamples) break;
      const t = i / sr;
      const env = Math.min(1, t / 0.008) * Math.exp(-t * 14);
      const pluck =
        Math.sin(2 * Math.PI * noteFreq * t) * 0.65 +
        Math.sin(2 * Math.PI * noteFreq * 2 * t) * 0.2;
      const bass = st % 2 === 0 ? Math.sin(2 * Math.PI * bassFreq * t) * Math.exp(-t * 8) * 0.45 : 0;
      out[idx] += (pluck * env + bass) * 0.09; // ~ -21 dB base level
    }
  }

  // Smooth ducking based on VO RMS envelope
  let duck = 1.0;
  for (let i = 0; i < totalSamples; i++) {
    const frame = Math.min(rms30fps.length - 1, Math.floor((i / sr) * 30));
    const voActive = (rms30fps[frame] || 0) > 0.07;
    const targetDuck = voActive ? 0.42 : 0.85; // ~ -7.5 dB extra duck during speech
    duck += (targetDuck - duck) * 0.002;
    out[i] *= duck;
  }
  return out;
}

function main() {
  const ffmpeg = getFfmpegPath();
  const timeline = JSON.parse(fs.readFileSync(path.join(rootDir, 'timeline.json'), 'utf8'));
  const shotsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'shots.json'), 'utf8'));
  const sr = 48000;
  const totalSamples = Math.ceil(timeline.duration * sr);

  // 1. Build SFX track
  const sfx = new Float32Array(totalSamples);
  shotsData.shots.forEach((s, idx) => {
    if (s.transition === 'whip_pan' || s.transition === 'fly_through' || s.transition === 'zoom_through') {
      addWhoosh(sfx, sr, s.start, 0.24, 0.22, idx + 10);
    }
  });
  // Key action SFX
  addPop(sfx, sr, 0.12, 300, 720, 0.11, 0.26); // Hook kaget
  addPop(sfx, sr, 4.15, 380, 820, 0.09, 0.2);  // Shrink remote
  addPop(sfx, sr, 5.7, 900, 260, 0.25, 0.22);  // Shrink down
  addBeep(sfx, sr, 9.85, 1480, 0.16, 0.25);    // Giant finger START button
  addSciFiHum(sfx, sr, 11.2, 3.8, 0.14);       // Magnetron waves
  // Boiling bubble pops in soup
  for (let t = 15.6; t < 21.8; t += 0.38) {
    addPop(sfx, sr, t, 260 + ((t * 100) % 240), 650 + ((t * 150) % 300), 0.07, 0.14);
  }
  addBeep(sfx, sr, 22.33, 1046.5, 0.18, 0.24); // CTA STOP! chime
  addExplosion(sfx, sr, 31.85, 1.15, 0.55);    // Lid explosion boom!
  addPop(sfx, sr, 34.45, 280, 620, 0.12, 0.22); // Punchline ice cube reveal

  const sfxWav = path.join(rootDir, 'audio', 'sfx.wav');
  writeWav(sfxWav, sfx, sr);

  // 2. Build ducked BGM track
  const bgm = generateBgm(totalSamples, sr, timeline.rms30fps);
  const bgmWav = path.join(rootDir, 'audio', 'bgm.wav');
  writeWav(bgmWav, bgm, sr);

  // 3. Mix VO + SFX + BGM and normalize safely
  const voWav = path.join(rootDir, 'audio', 'vo_processed.wav');
  const finalMix = path.join(rootDir, 'audio', 'final_mix.wav');
  execFileSync(
    ffmpeg,
    [
      '-y',
      '-i',
      voWav,
      '-i',
      sfxWav,
      '-i',
      bgmWav,
      '-filter_complex',
      '[0:a]volume=1.0[vo];[1:a]volume=0.85[sf];[2:a]volume=0.95[bg];[vo][sf][bg]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.95[out]',
      '-map',
      '[out]',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-c:a',
      'pcm_s16le',
      finalMix
    ],
    { stdio: 'pipe' }
  );
  console.log(`Audio mix selesai: ${finalMix}`);
}

main();
