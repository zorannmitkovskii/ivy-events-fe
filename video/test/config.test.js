import assert from 'node:assert/strict';
import test from 'node:test';
import { isAllowedHost, isWorkingHour, readConfig } from '../src/config.js';

const ENV = { IVY_API: 'http://ivy-events-be:8081/', IVY_SITE: 'https://ivyevents.mk/', IVY_VIDEO_INTERNAL_KEY: ' k ' };

test('reads the settings and says which are missing', () => {
  const config = readConfig(ENV);
  assert.equal(config.api, 'http://ivy-events-be:8081');
  assert.equal(config.site, 'https://ivyevents.mk');
  assert.equal(config.key, 'k');
  assert.deepEqual(config.hours, { from: 7, to: 24 });
  assert.throws(() => readConfig({ IVY_API: 'x', IVY_VIDEO_INTERNAL_KEY: ' ' }), /IVY_SITE, IVY_VIDEO_INTERNAL_KEY/);
  assert.throws(() => readConfig({ ...ENV, IVY_VIDEO_HOURS: '24-7' }), /IVY_VIDEO_HOURS/);
});

test('lets the page read only from where the invitation lives', () => {
  const { hosts } = readConfig(ENV);
  for (const host of ['ivyevents.mk', 'api.ivyevents.mk', 'fonts.gstatic.com', 'ivy.s3.eu-central-1.amazonaws.com']) {
    assert.ok(isAllowedHost(host, hosts), host);
  }
  for (const host of ['evil.ivyevents.mk', 'ivyevents.mk.evil.com', 'amazonaws.com.evil.com', 'notamazonaws.com',
    'www.googletagmanager.com', 'ivy-events-be:8081', '169.254.169.254', 'localhost']) {
    assert.ok(!isAllowedHost(host, hosts), host);
  }
});

test('works from seven to midnight in Skopje, in winter and in summer', () => {
  const hours = { from: 7, to: 24 };
  assert.ok(!isWorkingHour(new Date('2027-01-10T05:59:00Z'), hours));
  assert.ok(isWorkingHour(new Date('2027-01-10T06:00:00Z'), hours));
  assert.ok(isWorkingHour(new Date('2027-01-10T22:59:00Z'), hours));
  assert.ok(!isWorkingHour(new Date('2027-01-10T23:00:00Z'), hours));
  assert.ok(isWorkingHour(new Date('2027-07-10T05:00:00Z'), hours));
  assert.ok(!isWorkingHour(new Date('2027-07-10T04:59:00Z'), hours));
});
