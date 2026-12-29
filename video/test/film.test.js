import assert from 'node:assert/strict';
import test from 'node:test';
import { differ, isBlank, whatIsWrong } from '../src/check.js';
import { encoderArgs, invitationUrl } from '../src/film.js';

const VIDEO = { codec_type: 'video', codec_name: 'h264', pix_fmt: 'yuv420p', width: 1080, height: 1920 };
const SONG = { codec_type: 'audio', codec_name: 'aac' };
const FORMAT = { duration: '14.000000' };

test('opens the public invitation only, whatever is in the job', () => {
  assert.equal(invitationUrl('https://ivyevents.mk', { lang: 'sq', design: 'satin-bow', eventId: 'e1' }),
    'https://ivyevents.mk/sq/invitations/satin-bow?eventId=e1&video=1');
  assert.equal(invitationUrl('https://ivyevents.mk', { lang: '..', design: '../../x?y=', eventId: 'a&g=1' }),
    'https://ivyevents.mk/../invitations/..%2F..%2Fx%3Fy%3D?eventId=a%26g%3D1&video=1');
});

test('knows a video that is not as agreed', () => {
  assert.equal(whatIsWrong({ streams: [VIDEO, SONG], format: FORMAT }, { sound: true }), null);
  assert.equal(whatIsWrong({ streams: [VIDEO], format: FORMAT }, { sound: false }), null);
  assert.match(whatIsWrong({ streams: [VIDEO], format: FORMAT }, { sound: true }), /song/);
  assert.match(whatIsWrong({ streams: [VIDEO, SONG], format: FORMAT }, { sound: false }), /nobody asked/);
  assert.match(whatIsWrong({ streams: [{ ...VIDEO, width: 1920 }], format: FORMAT }, { sound: false }), /1920x1920/);
  assert.match(whatIsWrong({ streams: [{ ...VIDEO, pix_fmt: 'yuvj420p' }], format: FORMAT }, { sound: false }), /yuvj420p/);
  assert.match(whatIsWrong({ streams: [VIDEO], format: { duration: '9.1' } }, { sound: false }), /9.1 s/);
  assert.match(whatIsWrong({}, { sound: false }), /No picture/);
});

test('tells a blank picture from a pale one', () => {
  const paper = new Uint8Array(5184).fill(250);
  assert.ok(isBlank(paper));
  const noise = paper.map((v, i) => v - (i % 3));
  assert.ok(isBlank(noise));
  const written = paper.map((v, i) => (i % 50 === 0 ? 90 : v));
  assert.ok(!isBlank(written));
  assert.ok(differ(paper, written));
  assert.ok(!differ(paper, noise));
});

test('without a song the video has no sound at all', () => {
  const silent = encoderArgs({ file: 'v.mp4', song: null, seconds: 14 });
  assert.ok(!silent.includes('-c:a') && !silent.includes('1:a'));
  const loud = encoderArgs({ file: 'v.mp4', song: 's.mp3', seconds: 14 });
  assert.ok(loud.includes('aac') && loud.includes('afade=t=in:d=0.6,afade=t=out:st=12.2:d=1.8'));
});
