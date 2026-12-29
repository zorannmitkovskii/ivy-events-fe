import { mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { videoApi, siteIsQuick } from './api.js';
import { check } from './check.js';
import { isWorkingHour, readConfig } from './config.js';
import { film } from './film.js';

/*
 * Asks the backend for a video, makes it, hands it over, asks again. One at a
 * time, and with a new browser each time: nothing of one couple's invitation
 * is left for the next one's.
 */
const ASK_MS = 15_000;
const REST_MS = 60_000;
// Less than the backend waits before it gives the video to somebody else (15 min).
const DEADLINE_MS = 12 * 60_000;
// Its age tells docker that the service is alive (Dockerfile, HEALTHCHECK).
const ALIVE = path.join(os.tmpdir(), 'ivy-video-alive');

const config = readConfig();
const api = videoApi(config);
const stopping = new AbortController();
for (const name of ['SIGTERM', 'SIGINT']) {
  process.on(name, () => stopping.abort(new Error('The renderer was stopped')));
}
const log = (text) => console.log(`${new Date().toISOString()} [video] ${text}`);
const pause = (ms) => sleep(ms, undefined, { signal: stopping.signal }).catch(() => {});

await writeFile(ALIVE, '');
const alive = () => { utimes(ALIVE, new Date(), new Date()).catch(() => {}); };

log(`started: ${config.site}, ${config.hours.from}-${config.hours.to} h, backend ${config.api}`);
let saidWhy = '';
while (!stopping.signal.aborted) {
  alive();
  const why = await whyNotNow();
  if (why !== saidWhy) log(why || 'asking for videos');
  saidWhy = why;
  if (why) {
    await pause(REST_MS);
    continue;
  }
  let job = null;
  try {
    job = await api.next();
  } catch (e) {
    log(`the backend could not be asked: ${e.message}`);
    await pause(REST_MS);
    continue;
  }
  if (job) await make(job);
  else await pause(ASK_MS);
}
log('stopped');

async function whyNotNow() {
  if (!isWorkingHour(new Date(), config.hours)) return 'resting until the morning';
  // Asked twice: the first answer after a rest is slower on our side too.
  const quick = await siteIsQuick(config.site) || await siteIsQuick(config.site);
  return quick ? '' : 'the site is slow or does not answer; waiting';
}

async function make(job) {
  const began = Date.now();
  const folder = await mkdtemp(path.join(os.tmpdir(), 'ivy-video-'));
  const signal = AbortSignal.any([stopping.signal, AbortSignal.timeout(DEADLINE_MS)]);
  log(`${job.id}: ${job.design}, ${job.lang}, try ${job.attempt}`);
  try {
    const file = await film(job, { ...config, folder, signal, onProgress: alive });
    await check(file, { sound: !!job.music });
    const mp4 = await readFile(file);
    await api.done(job, mp4);
    log(`${job.id}: done in ${Math.round((Date.now() - began) / 1000)} s, ${Math.round(mp4.length / 1024)} KB`);
  } catch (e) {
    log(`${job.id}: ${e.message}`);
    // Lost too, if the backend is away: it gives the video out again by itself.
    await api.failed(job, e.message).catch((again) => log(`${job.id}: not even that could be said: ${again.message}`));
  } finally {
    await rm(folder, { recursive: true, force: true }).catch(() => {});
  }
}
