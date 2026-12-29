import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { promisify } from 'node:util';
import { HEIGHT, WIDTH } from './film.js';

const run = promisify(execFile);
const MAX_BYTES = 16 * 1024 * 1024;
// The closed invitation, the invitation twice, and the closing card.
const MOMENTS = [0, 6.5, 10, 13.5];
const SMALL = { width: 54, height: 96 };

/** Throws, with the reason, when the video is not one to hand over. */
export async function check(file, { sound }) {
  const { size } = await stat(file);
  if (size > MAX_BYTES) throw new Error(`The video has ${Math.round(size / 1024 / 1024)} MB`);
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]);
  const why = whatIsWrong(JSON.parse(stdout), { sound });
  if (why) throw new Error(why);

  const pictures = [];
  for (const at of MOMENTS) pictures.push(await picture(file, at));
  const blank = pictures.findIndex(isBlank);
  if (blank >= 0) throw new Error(`Blank picture at ${MOMENTS[blank]} s`);
  if (!differ(pictures[0], pictures[1])) throw new Error('The invitation did not open');
  if (!differ(pictures[2], pictures[3])) throw new Error('The closing card is not in the video');
}

/** What of ffprobe's answer is not as agreed (TD-20 §3.4); null = all is well. */
export function whatIsWrong({ streams = [], format = {} }, { sound }) {
  const video = streams.find((stream) => stream.codec_type === 'video');
  if (!video) return 'No picture in the video';
  if (video.width !== WIDTH || video.height !== HEIGHT) return `The video is ${video.width}x${video.height}`;
  if (video.codec_name !== 'h264' || video.pix_fmt !== 'yuv420p') return `The video is ${video.codec_name} ${video.pix_fmt}`;
  const seconds = Number(format.duration);
  if (!(seconds >= 13 && seconds <= 16)) return `The video is ${format.duration} s long`;
  if (sound !== streams.some((stream) => stream.codec_type === 'audio')) return sound ? 'The song is missing' : 'There is a sound nobody asked for';
  return null;
}

async function picture(file, at) {
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-ss', String(at), '-i', file, '-frames:v', '1',
    '-vf', `scale=${SMALL.width}:${SMALL.height}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { encoding: 'buffer' });
  if (stdout.length !== SMALL.width * SMALL.height) throw new Error(`No picture at ${at} s`);
  return stdout;
}

/** One colour from edge to edge. */
export function isBlank(pixels) {
  const sorted = Uint8Array.from(pixels).sort();
  // Not the very lightest and darkest: a few grains of noise are not a picture.
  return sorted[Math.floor(sorted.length * 0.995)] - sorted[Math.floor(sorted.length * 0.005)] < 10;
}

export function differ(one, other) {
  let sum = 0;
  for (let i = 0; i < one.length; i++) sum += Math.abs(one[i] - other[i]);
  return sum / one.length > 1.5;
}
