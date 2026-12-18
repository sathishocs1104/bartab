import { execFileSync, spawn } from 'node:child_process';
import { existsSync, unlinkSync } from 'node:fs';
import WebSocket from 'ws';
import path from 'node:path';

const FPS = 30;
const DURATION = 20.0;
const TOTAL_FRAMES = Math.round(FPS * DURATION); // 600 frames
const HTML_PATH = path.resolve('brochures/bar-easy/video-brochure-20s-royal.html');
const SILENT_MP4 = path.resolve('brochures/bar-easy/SmartSip-Marketing-20s-Royal-silent.mp4');
const OUT_MP4 = path.resolve('brochures/bar-easy/SmartSip-Marketing-20s-Royal.mp4');

const chromeBin = existsSync('/usr/bin/google-chrome')
  ? '/usr/bin/google-chrome'
  : '/home/ocs-48/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome';

const chrome = spawn(
  chromeBin,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=9232',
    '--user-data-dir=/tmp/bar-brochure-video-royal',
    '--window-size=1920,1080',
    'about:blank',
  ],
  { stdio: 'ignore' }
);

let tabs;
for (let n = 0; n < 60; n++) {
  try {
    tabs = await (await fetch('http://127.0.0.1:9232/json')).json();
    break;
  } catch {
    await new Promise((r) => setTimeout(r, 200));
  }
}

const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.once('open', r));

let id = 0;
const pending = new Map();
ws.on('message', (raw) => {
  const x = JSON.parse(raw);
  if (x.id) {
    const p = pending.get(x.id);
    pending.delete(x.id);
    x.error ? p.reject(x.error) : p.resolve(x.result);
  }
});

const cdp = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params }));
  });

const ffmpeg = spawn(
  'ffmpeg',
  [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(FPS),
    '-i', '-',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '16',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    SILENT_MP4,
  ],
  { stdio: ['pipe', 'ignore', 'pipe'] }
);

let ffErr = '';
ffmpeg.stderr.on('data', (d) => { ffErr += d.toString(); });
const ffDone = new Promise((resolve, reject) => {
  ffmpeg.on('close', (code) => (code === 0 ? resolve() : reject(new Error('ffmpeg exited ' + code + ': ' + ffErr.slice(-500)))));
});

try {
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', {
    width: 1920,
    height: 1080,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: 'window.__HEADLESS_RENDER__ = true;',
  });
  await cdp('Page.navigate', { url: 'file://' + HTML_PATH });
  await new Promise((r) => setTimeout(r, 1200));
  await cdp('Runtime.evaluate', {
    expression: `Promise.all([document.fonts.ready, ...[...document.images].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; }))])`,
    awaitPromise: true,
  });

  for (let f = 0; f < TOTAL_FRAMES; f++) {
    const t = f / FPS;
    await cdp('Runtime.evaluate', { expression: `window.setTime(${t.toFixed(5)})` });
    const shot = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 96 });
    const buf = Buffer.from(shot.data, 'base64');
    if (!ffmpeg.stdin.write(buf)) {
      await new Promise((r) => ffmpeg.stdin.once('drain', r));
    }
    if ((f + 1) % 150 === 0 || f === TOTAL_FRAMES - 1) {
      console.log(`Rendered ${f + 1}/${TOTAL_FRAMES} frames (${((f + 1) / FPS).toFixed(1)}s)`);
    }
  }
  ffmpeg.stdin.end();
  await ffDone;
} finally {
  ws.close();
  chrome.kill();
}

execFileSync('python3', ['brochures/bar-easy/gen-audio-20s.py'], { stdio: 'inherit' });
execFileSync(
  'ffmpeg',
  [
    '-y',
    '-i', SILENT_MP4,
    '-i', '/tmp/smartsip_20s_audio.wav',
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-shortest',
    '-movflags', '+faststart',
    OUT_MP4,
  ],
  { stdio: 'inherit' }
);
try { unlinkSync(SILENT_MP4); } catch {}
console.log('Final Royal 20s marketing video written to', OUT_MP4);
