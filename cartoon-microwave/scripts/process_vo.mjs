import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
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

function getFfmpegPath() {
  const out = execFileSync('python', ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], {
    encoding: 'utf8'
  });
  return out.trim();
}

function parseWav(wavPath) {
  const buf = fs.readFileSync(wavPath);
  let offset = 12;
  let sampleRate = 48000;
  let channels = 1;
  let bitsPerSample = 16;
  let dataStart = 44;
  let dataSize = buf.length - 44;

  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(offset + 10);
      sampleRate = buf.readUInt32LE(offset + 12);
      bitsPerSample = buf.readUInt16LE(offset + 22);
    } else if (id === 'data') {
      dataStart = offset + 8;
      dataSize = size;
      break;
    }
    offset += 8 + size + (size % 2);
  }

  const bytesPerSample = (bitsPerSample / 8) * channels;
  const totalSamples = Math.floor(dataSize / bytesPerSample);
  const samples = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const pos = dataStart + i * bytesPerSample + c * (bitsPerSample / 8);
      sum += buf.readInt16LE(pos) / 32768;
    }
    samples[i] = sum / channels;
  }
  return { sampleRate, samples, duration: totalSamples / sampleRate };
}

function computeRmsEnvelope(samples, sampleRate, fps = 30) {
  const frameCount = Math.ceil((samples.length / sampleRate) * fps);
  const raw = [];
  for (let f = 0; f < frameCount; f++) {
    const start = Math.floor((f / fps) * sampleRate);
    const end = Math.min(samples.length, Math.floor(((f + 1) / fps) * sampleRate));
    let sumSq = 0;
    const count = Math.max(1, end - start);
    for (let i = start; i < end; i++) {
      sumSq += samples[i] * samples[i];
    }
    raw.push(Math.sqrt(sumSq / count));
  }
  const peak = Math.max(0.001, ...raw);
  return raw.map((v) => Number(Math.min(1, v / (peak * 0.72)).toFixed(4)));
}

function detectSpeechIntervals(samples, sampleRate) {
  const stepSec = 0.01;
  const winSamples = Math.floor(sampleRate * stepSec);
  const rms100 = [];
  for (let s = 0; s < samples.length; s += winSamples) {
    let sumSq = 0;
    const n = Math.min(winSamples, samples.length - s);
    for (let j = 0; j < n; j++) sumSq += samples[s + j] * samples[s + j];
    rms100.push(Math.sqrt(sumSq / n));
  }

  // Merge pauses shorter than 140ms so intra-word consonants don't split
  const minSilenceFrames = 14;
  const threshold = 0.018;
  const active = rms100.map((v) => v > threshold);

  let silenceRun = 0;
  for (let i = 0; i < active.length; i++) {
    if (!active[i]) {
      silenceRun++;
    } else {
      if (silenceRun > 0 && silenceRun < minSilenceFrames) {
        for (let k = i - silenceRun; k < i; k++) active[k] = true;
      }
      silenceRun = 0;
    }
  }

  const intervals = [];
  let startIdx = null;
  for (let i = 0; i < active.length; i++) {
    if (active[i] && startIdx === null) startIdx = i;
    if (!active[i] && startIdx !== null) {
      if (i - startIdx >= 8) {
        intervals.push({ start: startIdx * stepSec, end: i * stepSec });
      }
      startIdx = null;
    }
  }
  if (startIdx !== null) {
    intervals.push({ start: startIdx * stepSec, end: active.length * stepSec });
  }
  return { intervals, rms100, stepSec };
}

function countSyllables(word) {
  const clean = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean) return 1;
  const vowels = clean.match(/[aeiou]+/g);
  const base = vowels ? vowels.length : 1;
  // Slight pause weight for punctuation
  const punctBonus = /[.,!?]$/.test(word) ? 0.55 : 0;
  return Math.max(1, base) + punctBonus;
}

async function analyzeWithGemini(wavPath, scriptLines) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const audioBase64 = fs.readFileSync(wavPath).toString('base64');
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
  const prompt = `Listen carefully to this Indonesian voice-over audio.
First, check if ANY English prompt text was accidentally spoken, or if it speaks ONLY the Indonesian script.
Second, align each of the following lines with its exact start and end timestamps (in seconds, float) in this audio file.

Lines:
${scriptLines.map((l, i) => `${i + 1}. ${l}`).join('\n')}

Return strict JSON only (no markdown fences):
{
  "english_prefix_spoken": boolean,
  "transcript_summary": "first 10 words actually heard",
  "lines": [
    { "index": 1, "start": 0.0, "end": 4.5 }
  ]
}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { inlineData: { mimeType: 'audio/wav', data: audioBase64 } },
            { text: prompt }
          ]
        }
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0
      }
    })
  });

  if (!res.ok) {
    console.warn(`Gemini align warning (${res.status}): ${await res.text()}`);
    return null;
  }
  const data = await res.json();
  const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!txt) return null;
  return JSON.parse(txt);
}

function snapToBurst(t, intervals, mode) {
  if (!intervals.length) return t;
  let best = t;
  let bestDist = 0.45;
  for (const iv of intervals) {
    const candidate = mode === 'start' ? iv.start : iv.end;
    const dist = Math.abs(candidate - t);
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}

async function main() {
  loadEnv(path.join(rootDir, '.env'));
  const ffmpeg = getFfmpegPath();
  const audioDir = path.join(rootDir, 'audio');
  const rawWav = path.join(audioDir, 'vo_raw.wav');
  const processedWav = path.join(audioDir, 'vo_processed.wav');
  const scriptLines = JSON.parse(fs.readFileSync(path.join(audioDir, 'script_lines.json'), 'utf8'));

  // Step 1: Trim silence + atempo=1.15 + loudnorm -14 LUFS + 48kHz mono PCM
  const filterChain = [
    'silenceremove=start_periods=1:start_silence=0.04:start_threshold=-42dB:stop_periods=-1:stop_silence=0.18:stop_threshold=-40dB',
    'atempo=1.15',
    'loudnorm=I=-14:TP=-1.5:LRA=11',
    'aresample=48000'
  ].join(',');

  console.log('Memproses audio dengan FFmpeg (silenceremove + atempo=1.15 + loudnorm -14 LUFS)...');
  execFileSync(
    ffmpeg,
    ['-y', '-i', rawWav, '-af', filterChain, '-ac', '1', '-c:a', 'pcm_s16le', processedWav],
    { stdio: 'pipe' }
  );

  const { sampleRate, samples, duration } = parseWav(processedWav);
  console.log(`Audio terproses: durasi=${duration.toFixed(2)}s, sampleRate=${sampleRate}Hz`);

  const rms30fps = computeRmsEnvelope(samples, sampleRate, 30);
  const { intervals } = detectSpeechIntervals(samples, sampleRate);
  console.log(`Terdeteksi ${intervals.length} segmen ucapan.`);

  // Step 2: Align lines using Gemini 2.5 Flash audio + acoustic burst snapping
  let geminiAlign = null;
  try {
    geminiAlign = await analyzeWithGemini(processedWav, scriptLines);
    console.log('Verifikasi audio Gemini:', {
      english_prefix_spoken: geminiAlign?.english_prefix_spoken,
      transcript_summary: geminiAlign?.transcript_summary,
      linesCount: geminiAlign?.lines?.length
    });
  } catch (err) {
    console.warn('Gagal verifikasi Gemini:', err.message);
  }

  // Build line ranges
  const lineRanges = [];
  if (geminiAlign?.lines?.length === scriptLines.length) {
    for (let i = 0; i < scriptLines.length; i++) {
      const g = geminiAlign.lines[i];
      let start = snapToBurst(Number(g.start), intervals, 'start');
      let end = snapToBurst(Number(g.end), intervals, 'end');
      if (i > 0 && start < lineRanges[i - 1].end) {
        start = lineRanges[i - 1].end + 0.04;
      }
      if (end <= start) end = start + 1.0;
      lineRanges.push({ index: i, text: scriptLines[i], start, end });
    }
    // Clamp last line end to actual speech end
    if (intervals.length) {
      lineRanges[0].start = Math.min(lineRanges[0].start, intervals[0].start);
      lineRanges[lineRanges.length - 1].end = Math.min(
        duration,
        Math.max(lineRanges[lineRanges.length - 1].end, intervals[intervals.length - 1].end)
      );
    }
  } else {
    // Fallback proportional syllable allocation across full speech span
    const speechStart = intervals[0]?.start ?? 0.05;
    const speechEnd = intervals[intervals.length - 1]?.end ?? duration - 0.05;
    const lineWeights = scriptLines.map((l) =>
      l.split(/\s+/).reduce((acc, w) => acc + countSyllables(w), 0)
    );
    const totalW = lineWeights.reduce((a, b) => a + b, 0);
    let cur = speechStart;
    for (let i = 0; i < scriptLines.length; i++) {
      const span = ((speechEnd - speechStart) * lineWeights[i]) / totalW;
      lineRanges.push({ index: i, text: scriptLines[i], start: cur, end: cur + span });
      cur += span;
    }
  }

  // Distribute words within each line proportionally by syllable weight, snapped to active intervals where possible
  const words = [];
  for (const lr of lineRanges) {
    const tokens = lr.text.split(/\s+/).filter(Boolean);
    const weights = tokens.map(countSyllables);
    const totalW = weights.reduce((a, b) => a + b, 0);
    let cursor = lr.start;
    const span = lr.end - lr.start;

    for (let j = 0; j < tokens.length; j++) {
      const wDur = (span * weights[j]) / totalW;
      const wStart = Number(cursor.toFixed(3));
      const wEnd = Number((cursor + wDur).toFixed(3));
      words.push({
        word: tokens[j],
        lineIndex: lr.index,
        start: wStart,
        end: wEnd
      });
      cursor += wDur;
    }
  }

  const timeline = {
    fps: 30,
    duration: Number(duration.toFixed(3)),
    totalFrames: Math.ceil(duration * 30),
    lines: lineRanges.map((l) => ({
      index: l.index,
      text: l.text,
      start: Number(l.start.toFixed(3)),
      end: Number(l.end.toFixed(3))
    })),
    words,
    rms30fps
  };

  const timelinePath = path.join(rootDir, 'timeline.json');
  fs.writeFileSync(timelinePath, JSON.stringify(timeline, null, 2));
  console.log(`Timeline tersimpan ke ${timelinePath} (${words.length} kata, ${timeline.totalFrames} frame @ 30fps).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
