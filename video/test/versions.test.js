import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');

test('the image has the browser of the installed playwright', async () => {
  const wanted = JSON.parse(await read('package.json')).dependencies['playwright-core'];
  assert.match(wanted, /^\d+\.\d+\.\d+$/);
  assert.match(await read('Dockerfile'), new RegExp(`^FROM mcr\\.microsoft\\.com/playwright:v${wanted}-noble$`, 'm'));
});
