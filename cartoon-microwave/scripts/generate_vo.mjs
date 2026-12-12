import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) {
    throw new Error(`.env tidak ditemukan di ${envPath}`);
  }
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function createWavBuffer(pcmBuffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20);  // AudioFormat = 1 (PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

async function main() {
  loadEnv(path.join(rootDir, '.env'));
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'TEMPEL_DISINI') {
    throw new Error('GEMINI_API_KEY belum diisi di .env');
  }

  const lines = [
    'Ilmuwan jenius ini melongo karena supnya meledak di dalam microwave, padahal piringnya tetap dingin.',
    'Ia pun mengecilkan tubuh dan menyelinap masuk untuk mencari biang keroknya.',
    'Begitu tombol ditekan, tabung magnetron langsung menembakkan gelombang energi tak kasat mata yang menembus piring kaca begitu saja.',
    'Tapi saat menghantam molekul air di dalam sup, semuanya mendadak panik dan berputar miliaran kali per detik hingga mendidih tanpa api.',
    'Stop! Kalau mau tahu kelanjutannya, jangan lupa subscribe, like, dan share video ini ke teman-teman kamu dulu. Oke, lanjut!',
    'Sayangnya, gelombang itu keburu kehabisan tenaga sebelum mencapai pusat makanan.',
    'Akhirnya uap panas meledakkan tutup mangkuk tepat ke wajah si ilmuwan, sementara bagian tengah supnya masih beku seperti es batu.'
  ];

  const promptText =
    'Read the following Indonesian narration in an energetic, fast-paced, expressive storytelling style with comedic timing and a brief dramatic pause before the final punchline:\n\n' +
    lines.join('\n');

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent';
  const payload = {
    contents: [{ parts: [{ text: promptText }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: 'Puck'
          }
        }
      }
    }
  };

  console.log('Memanggil Gemini TTS (gemini-2.5-flash-preview-tts, voice: Puck)...');
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini TTS error ${res.status}: ${errText}`);
  }

  const data = await res.json();
  const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  if (!part?.inlineData?.data) {
    throw new Error(`Response tidak berisi inlineData audio: ${JSON.stringify(data).slice(0, 500)}`);
  }

  const mimeType = part.inlineData.mimeType || 'audio/L16;codec=pcm;rate=24000';
  const rawBuf = Buffer.from(part.inlineData.data, 'base64');
  console.log(`Audio diterima (${mimeType}, ${rawBuf.length} bytes).`);

  const audioDir = path.join(rootDir, 'audio');
  fs.mkdirSync(audioDir, { recursive: true });
  fs.writeFileSync(path.join(audioDir, 'script_lines.json'), JSON.stringify(lines, null, 2));

  let outBuf = rawBuf;
  if (!mimeType.includes('wav') && !mimeType.includes('mpeg') && !mimeType.includes('mp3')) {
    const rateMatch = mimeType.match(/rate=(\d+)/i);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    outBuf = createWavBuffer(rawBuf, sampleRate, 1, 16);
  }

  const outPath = path.join(audioDir, 'vo_raw.wav');
  fs.writeFileSync(outPath, outBuf);
  console.log(`Tersimpan ke ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
