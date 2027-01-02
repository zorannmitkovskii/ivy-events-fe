import { landingTags } from '@/utils/visitSource'

/**
 * The browser inside an app, where a post or an ad opens (ST-04). Google refuses to sign anybody in
 * there ("disallowed_useragent"), so the way on is the phone's own browser, or the e-mail form.
 */
const APPS = [[/Instagram/, 'Instagram'], [/FBAN|FBAV|FB_IAB/, 'Facebook'], [/musical_ly|BytedanceWebview|TikTok/i, 'TikTok'], [/Viber/i, 'Viber']]

/** @returns {{ app: string, android: boolean }|null} `app` is '' when only the kind of browser is known */
export function inAppBrowser(agent = navigator.userAgent, standalone = navigator.standalone) {
  const android = /Android/.test(agent)
  const app = APPS.find(([mark]) => mark.test(agent))?.[1]
  if (app) return { app, android }
  if (android && /; wv\)/.test(agent)) return { app: '', android }
  // On an iPhone every browser says Safari; a page of an app does not, nor does our own icon on the home screen.
  if (/iPhone|iPad|iPod/.test(agent) && /AppleWebKit/.test(agent) && !/Safari\//.test(agent) && !standalone) return { app: '', android: false }
  return null
}

/** This page for another browser: the package, where it goes on and the campaign, never who the visitor is. */
export function addressForBrowser(href = window.location.href) {
  const url = new URL(href)
  url.searchParams.delete('email')
  for (const [tag, value] of Object.entries(landingTags())) if (!url.searchParams.has(tag)) url.searchParams.set(tag, value)
  return url.href
}

/** Opens `address` in the browser the phone uses; only Android has such a link. */
export function androidBrowserLink(address) {
  const url = new URL(address)
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.slice(0, -1)};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`
}
