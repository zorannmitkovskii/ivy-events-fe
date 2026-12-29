import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { installClock, stepAll } from './clock.js';
import { isAllowedHost } from './config.js';

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
// The screen of a phone, drawn at the video's size.
const PHONE = { width: 405, height: 720 };
const FRAME_MS = 1000 / FPS;
const READY_MS = 120_000;
const SETTLE_MS = 45_000;
const QUIET_MS = 1200;
const LETTERS_AND_PICTURES = new Set(['document', 'script', 'stylesheet', 'font', 'image']);

export function invitationUrl(site, { lang, design, eventId }) {
  const query = new URLSearchParams({ eventId, video: '1' });
  return `${site}/${encodeURIComponent(lang)}/invitations/${encodeURIComponent(design)}?${query}`;
}

/**
 * Films one invitation into `folder`/video.mp4.
 *
 * The page plays itself (vue-project: useInvitationVideo.js) on a clock that
 * moves only between two pictures.
 *
 * @param signal stops the work: the browser and ffmpeg are closed
 */
export async function film(job, { site, hosts, folder, signal, onProgress = () => {} }) {
  const file = path.join(folder, 'video.mp4');
  const song = job.music ? await downloadSong(site, job.music, folder, signal) : null;
  const browser = await chromium.launch({
    // The server has no graphics card: WebGL openings are drawn by the processor, and
    // only they; the rest of the page drawn that way too took three times as long.
    args: ['--hide-scrollbars', '--mute-audio', '--enable-unsafe-swiftshader', '--disable-gpu-compositing', '--disable-gpu-rasterization'],
  });
  const stop = () => { browser.close().catch(() => {}); };
  signal?.addEventListener('abort', stop, { once: true });
  try {
    const { page, troubles } = await open(browser, job, { site, hosts });
    signal?.throwIfAborted();
    onProgress();
    await waitUntilDrawn(page, signal);
    // A photo that is gone for good must not stop every try.
    if (troubles.length && job.attempt < 2) throw new Error(`Not everything was loaded: ${troubles.slice(0, 3).join('; ')}`);
    await record(page, { file, song, signal, onProgress });
    return file;
  } catch (e) {
    throw signal?.aborted ? signal.reason : e;
  } finally {
    signal?.removeEventListener('abort', stop);
    await browser.close().catch(() => {});
  }
}

async function open(browser, job, { site, hosts }) {
  const context = await browser.newContext({
    viewport: PHONE,
    deviceScaleFactor: WIDTH / PHONE.width,
    hasTouch: true,
    reducedMotion: 'no-preference',
    colorScheme: 'light',
    serviceWorkers: 'block',
    timezoneId: 'Europe/Skopje',
  });
  const troubles = [];
  await context.route('**/*', (route) => {
    const request = route.request();
    const { host, pathname } = new URL(request.url());
    // Only reading, and only from where the invitation lives.
    if (isAllowedHost(host, hosts) && ['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.continue();
    console.log(`[video] not let through: ${request.method()} ${host}${pathname}`);
    return route.abort();
  });
  const trouble = (request, why) => {
    const { host, pathname } = new URL(request.url());
    if (LETTERS_AND_PICTURES.has(request.resourceType()) && isAllowedHost(host, hosts)) troubles.push(`${host}${pathname} ${why}`);
  };
  context.on('requestfailed', (request) => trouble(request, request.failure()?.errorText));
  context.on('response', (response) => { if (response.status() >= 400) trouble(response.request(), response.status()); });

  await context.addInitScript((address) => { window.__ivyRecorder = { address }; }, job.address || '');
  await context.addInitScript(installClock);
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log(`[video] error on the page: ${e.message}`));
  await page.goto(invitationUrl(site, job), { waitUntil: 'load', timeout: READY_MS });
  return { page, troubles };
}

/** Lets the page's clock run until the closed invitation is drawn, with its letters and pictures. */
async function waitUntilDrawn(page, signal) {
  let open = 0;
  let quietSince = Date.now();
  const more = () => { open++; };
  const less = () => { open = Math.max(0, open - 1); quietSince = Date.now(); };
  page.on('request', more);
  page.on('requestfinished', less);
  page.on('requestfailed', less);

  const until = async (limit, what, isTrue) => {
    const deadline = Date.now() + limit;
    while (!(await isTrue())) {
      signal?.throwIfAborted();
      if (Date.now() > deadline) throw new Error(what);
      await page.evaluate(stepAll, FRAME_MS);
      await sleep(25);
    }
  };
  await until(READY_MS, 'The invitation did not open', () => page.evaluate(() => !!window.__ivyVideo?.ready));
  quietSince = Date.now();
  await until(SETTLE_MS, 'The invitation did not finish loading', async () =>
    open === 0 && Date.now() - quietSince > QUIET_MS && page.evaluate(() => {
      const drawn = (view) => {
        const { document } = view;
        return document.fonts.status === 'loaded'
          && [...document.images].every((image) => image.complete || image.loading === 'lazy')
          && Array.from({ length: view.frames.length }, (_, i) => view.frames[i]).every(drawn);
      };
      return drawn(window);
    }));
}

async function record(page, { file, song, signal, onProgress }) {
  const { length } = await page.evaluate(() => {
    window.__ivyVideo.start();
    return { length: window.__ivyVideo.length };
  });
  const seconds = length / 1000;
  const camera = await page.context().newCDPSession(page);
  const encoder = spawn('ffmpeg', encoderArgs({ file, song, seconds }), { stdio: ['pipe', 'ignore', 'pipe'] });
  let said = '';
  encoder.stderr.on('data', (text) => { said = (said + text).slice(-2000); });
  encoder.stdin.on('error', () => {}); // told by its exit code
  const finished = once(encoder, 'close');
  try {
    for (let i = 0; i < Math.round(seconds * FPS); i++) {
      signal?.throwIfAborted();
      if (encoder.exitCode !== null) throw new Error(`ffmpeg stopped: ${said}`);
      await page.evaluate(stepAll, FRAME_MS);
      const { data } = await camera.send('Page.captureScreenshot', { format: 'jpeg', quality: 93 });
      if (!encoder.stdin.write(Buffer.from(data, 'base64'))) {
        await Promise.race([once(encoder.stdin, 'drain'), finished]);
      }
      onProgress();
    }
    if (!(await page.getByTestId('video-end').isVisible())) throw new Error('The closing card is not there');
    encoder.stdin.end();
    const [code] = await finished;
    if (code !== 0) throw new Error(`ffmpeg ended with ${code}: ${said}`);
  } finally {
    if (encoder.exitCode === null) encoder.kill('SIGKILL');
  }
}

/** H.264 that every phone plays, small enough for Viber and Instagram. */
export function encoderArgs({ file, song, seconds }) {
  return [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    ...(song ? ['-i', song] : []),
    '-map', '0:v', ...(song ? ['-map', '1:a'] : []),
    '-vf', `scale=${WIDTH}:${HEIGHT}:flags=lanczos:in_range=full:out_range=tv,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'high', '-level', '4.1',
    '-crf', '20', '-maxrate', '8M', '-bufsize', '12M', '-r', String(FPS), '-threads', '2',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    ...(song ? ['-af', `afade=t=in:d=0.6,afade=t=out:st=${seconds - 1.8}:d=1.8`, '-c:a', 'aac', '-b:a', '160k', '-ar', '44100'] : []),
    '-t', String(seconds), '-movflags', '+faststart', file,
  ];
}

async function downloadSong(site, music, folder, signal) {
  if (!/^[a-z0-9-]+$/.test(music)) throw new Error('Not a song');
  const limit = AbortSignal.timeout(30_000);
  const response = await fetch(`${site}/music/${music}.mp3`, { signal: signal ? AbortSignal.any([signal, limit]) : limit });
  if (!response.ok || !/audio|octet/.test(response.headers.get('content-type') || '')) throw new Error(`The song ${music} is not there`);
  const file = path.join(folder, 'song.mp3');
  await writeFile(file, Buffer.from(await response.arrayBuffer()));
  return file;
}
