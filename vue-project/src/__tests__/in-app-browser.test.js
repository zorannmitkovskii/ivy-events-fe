import { describe, expect, it } from 'vitest'
import { inAppBrowser } from '@/utils/inAppBrowser'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const CHROME = 'Chrome/131.0.0.0 Mobile Safari/537.36'

describe('the browser inside an app (ST-04)', () => {
  it.each([
    [`Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 Version/4.0 ${CHROME} Instagram 361.0`, { app: 'Instagram', android: true }],
    [`${IPHONE} Mobile/22B83 [FBAN/FBIOS;FBAV/491.0]`, { app: 'Facebook', android: false }],
    [`${IPHONE} Mobile/22B83 musical_ly_37.0 BytedanceWebview`, { app: 'TikTok', android: false }],
    [`Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 ${CHROME}`, { app: '', android: true }],
    [`${IPHONE} Mobile/22B83`, { app: '', android: false }],
  ])('%s', (agent, found) => expect(inAppBrowser(agent, false)).toEqual(found))

  it.each([
    `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) ${CHROME}`,
    `${IPHONE} Version/18.1 Mobile/15E148 Safari/604.1`,
    `${IPHONE} CriOS/131.0 Mobile/15E148 Safari/604.1`,
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  ])('an ordinary browser: %s', (agent) => expect(inAppBrowser(agent, false)).toBeNull())

  it('our icon on an iPhone home screen is not another app', () => expect(inAppBrowser(`${IPHONE} Mobile/22B83`, true)).toBeNull())
})
