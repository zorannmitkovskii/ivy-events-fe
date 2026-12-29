import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { Refused, siteIsQuick, videoApi } from '../src/api.js';

let server;
let url;
let asked;
let answers;
before(async () => {
  server = createServer((request, response) => {
    const parts = [];
    request.on('data', (part) => parts.push(part));
    request.on('end', () => {
      asked.push({ path: request.url, method: request.method, headers: request.headers, body: Buffer.concat(parts) });
      const { status, json, wait = 0 } = answers.shift() || { status: 204 };
      setTimeout(() => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(json ? JSON.stringify(json) : undefined);
      }, wait);
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { asked = []; answers = []; });

const api = () => videoApi({ api: url, key: 'secret' }, { retryMs: 1 });
const JOB = { id: 'v1', attempt: 2 };

test('asks with the key, and nothing waiting is null', async () => {
  assert.equal(await api().next(), null);
  assert.equal(asked[0].path, '/internal/video/next');
  assert.equal(asked[0].headers['x-ivy-video-key'], 'secret');
  // The backend refuses whatever looks as if it came through nginx.
  assert.ok(!Object.keys(asked[0].headers).some((name) => /forwarded|real-ip/.test(name)));
  answers = [{ status: 200, json: { id: 'v1' } }];
  assert.deepEqual(await api().next(), { id: 'v1' });
});

test('hands the file over as it is, and again while the backend restarts', async () => {
  answers = [{ status: 502 }, { status: 503 }, { status: 204 }];
  await api().done(JOB, Buffer.from([1, 2, 3]));
  assert.equal(asked.length, 3);
  assert.equal(asked[2].path, '/internal/video/v1/done?attempt=2');
  assert.equal(asked[2].headers['content-type'], 'video/mp4');
  assert.deepEqual([...asked[2].body], [1, 2, 3]);
});

test('a refusal is not repeated', async () => {
  answers = [{ status: 409 }];
  await assert.rejects(api().done(JOB, Buffer.from([1])), Refused);
  assert.equal(asked.length, 1);
  answers = [{ status: 401 }];
  await assert.rejects(api().next(), /not the same/);
});

test('says why a video failed, not at any length', async () => {
  await api().failed(JOB, 'x'.repeat(5000));
  assert.equal(asked[0].path, '/internal/video/v1/failed?attempt=2');
  assert.equal(JSON.parse(asked[0].body).reason.length, 2000);
});

test('the site is quick only when it answers well and in time', async () => {
  answers = [{ status: 200 }, { status: 500 }, { status: 200, wait: 300 }];
  assert.equal(await siteIsQuick(url), true);
  assert.equal(await siteIsQuick(url), false);
  assert.equal(await siteIsQuick(url, { limitMs: 100 }), false);
  assert.equal(await siteIsQuick('http://127.0.0.1:1'), false);
});
