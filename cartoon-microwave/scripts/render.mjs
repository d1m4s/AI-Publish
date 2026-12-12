import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { getCharacterPng, getCaptionPng, buildCaptionChunks } from './sprites.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function getFfmpegPath() {
  return execFileSync('python', ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], {
    encoding: 'utf8'
  }).trim();
}

function findChromePath() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chrome/Edge executable not found');
}

function startStaticServer(captions) {
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.css': 'text/css; charset=utf-8'
  };

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, 'http://127.0.0.1');
    const pathname = reqUrl.pathname;

    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (pathname === '/captions.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(captions));
      return;
    }
    if (pathname === '/sprite') {
      const spec = JSON.parse(reqUrl.searchParams.get('spec') || '{}');
      const png = getCharacterPng(spec);
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(png);
      return;
    }
    if (pathname === '/caption') {
      const text = reqUrl.searchParams.get('text') || '';
      const png = getCaptionPng(text);
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(png);
      return;
    }

    const rel = pathname === '/' ? '/renderer/scene.html' : pathname;
    const filePath = path.resolve(rootDir, '.' + rel);
    if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function launchBrowser() {
  const executablePath = findChromePath();
  const baseArgs = ['--no-sandbox', '--disable-setuid-sandbox', '--enable-webgl', '--ignore-gpu-blocklist'];
  try {
    return await puppeteer.launch({
      executablePath,
      headless: 'new',
      args: [...baseArgs, '--use-gl=angle']
    });
  } catch {
    return await puppeteer.launch({
      executablePath,
      headless: 'new',
      args: [...baseArgs, '--use-gl=angle', '--use-angle=swiftshader']
    });
  }
}

async function main() {
  const modeArg = process.argv.find((a) => a.startsWith('--mode=')) || '--mode=storyboard';
  const mode = modeArg.split('=')[1];

  const timeline = JSON.parse(fs.readFileSync(path.join(rootDir, 'timeline.json'), 'utf8'));
  const shotsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'shots.json'), 'utf8'));
  const captions = buildCaptionChunks(timeline.words);
  const ffmpeg = getFfmpegPath();

  const { server, port } = await startStaticServer(captions);
  const browser = await launchBrowser();

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error('[Browser]', msg.text());
    });
    page.on('pageerror', (err) => console.error('[PageError]', err.message));

    await page.goto(`http://127.0.0.1:${port}/renderer/scene.html`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => window.__sceneReady === true || window.__sceneError, { timeout: 60000 });
    const sceneErr = await page.evaluate(() => window.__sceneError);
    if (sceneErr) throw new Error(`Scene preload error: ${sceneErr}`);

    if (mode === 'storyboard') {
      const sbDir = path.join(rootDir, 'renders', 'storyboard_frames');
      fs.mkdirSync(sbDir, { recursive: true });

      const framePaths = [];
      for (let i = 0; i < shotsData.shots.length; i++) {
        const s = shotsData.shots[i];
        // Pick representative moment inside each shot (e.g. 55% in, or 35% for explosion)
        const ratio = s.props?.explosion ? 0.35 : 0.55;
        const t = s.start + (s.end - s.start) * ratio;
        const frameIdx = Math.min(timeline.totalFrames - 1, Math.round(t * shotsData.fps));
        const dataUrl = await page.evaluate((idx) => {
          window.renderFrame(idx);
          return document.getElementById('outputCanvas').toDataURL('image/png');
        }, frameIdx);
        const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
        const p = path.join(sbDir, `shot_${String(i + 1).padStart(2, '0')}.png`);
        fs.writeFileSync(p, Buffer.from(b64, 'base64'));
        framePaths.push(p);
        console.log(`Rendered shot ${i + 1}/${shotsData.shots.length} (frame ${frameIdx}, t=${t.toFixed(2)}s)`);
      }

      // Combine 14 shots into 1 clean 5x3 grid storyboard.png using FFmpeg tile filter
      const sbOut = path.join(rootDir, 'storyboard.png');
      const inputPattern = path.join(sbDir, 'shot_%02d.png');
      execFileSync(
        ffmpeg,
        [
          '-y',
          '-i',
          inputPattern,
          '-vf',
          'scale=360:640,drawbox=x=0:y=0:w=iw:h=ih:color=white@0.35:t=2,tile=5x3:padding=12:margin=12:color=#0f172a',
          sbOut
        ],
        { stdio: 'pipe' }
      );
      console.log(`Storyboard gabungan tersimpan ke ${sbOut}`);
    } else if (mode === 'video') {
      const total = timeline.totalFrames;
      const finalOut = path.join(rootDir, 'final_video.mp4');
      const audioMix = path.join(rootDir, 'audio', 'final_mix.wav');

      const ffProc = spawn(
        ffmpeg,
        [
          '-y',
          '-f',
          'image2pipe',
          '-vcodec',
          'png',
          '-r',
          '30',
          '-i',
          '-',
          '-i',
          audioMix,
          '-map',
          '0:v:0',
          '-map',
          '1:a:0',
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-preset',
          'medium',
          '-crf',
          '17',
          '-c:a',
          'aac',
          '-b:a',
          '192k',
          '-movflags',
          '+faststart',
          '-shortest',
          finalOut
        ],
        { stdio: ['pipe', 'inherit', 'pipe'] }
      );

      let ffErr = '';
      ffProc.stderr.on('data', (d) => {
        ffErr += d.toString();
      });

      for (let f = 0; f < total; f++) {
        const dataUrl = await page.evaluate((idx) => {
          window.renderFrame(idx);
          return document.getElementById('outputCanvas').toDataURL('image/png');
        }, f);
        const buf = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
        const ok = ffProc.stdin.write(buf);
        if (!ok) {
          await new Promise((r) => ffProc.stdin.once('drain', r));
        }
        if ((f + 1) % 75 === 0 || f === total - 1) {
          console.log(`Render frame ${f + 1}/${total} (${Math.round(((f + 1) / total) * 100)}%)`);
        }
      }
      ffProc.stdin.end();
      await new Promise((resolve, reject) => {
        ffProc.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`FFmpeg exited ${code}: ${ffErr.slice(-500)}`));
        });
      });
      console.log(`Video final tersimpan ke ${finalOut}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
