/**
 * Draws what a messenger shows for a shared page (public/share, 1200 x 630):
 * every design from its thumbnail with the example names, and the table card
 * with the code for the gallery's page in each language.
 *
 * <p>Run by hand when a thumbnail is added or changed; the pictures and
 * src/config/sharePictures.version.js are committed. A test says when a design
 * has no picture or the version is not of these pictures.
 *
 * Usage:  node scripts/share-pictures.mjs [design …]     (without a name: all)
 */
import { chromium } from '@playwright/test'
import QRCode from 'qrcode'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { versionOf } from './share-version.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const from = resolve(root, 'public/thumbnails')
const to = resolve(root, 'public/share')
const LANGUAGES = ['mk', 'en', 'sq']

const dataUrl = async (file, type) => `data:${type};base64,${(await readFile(file)).toString('base64')}`

/** The whole card in the middle, on itself out of focus: a square crop still shows it. */
const designPage = (picture) => `<style>*{margin:0}body{position:relative;width:1200px;height:630px;overflow:hidden;display:grid;place-items:center}
  .far{position:absolute;inset:-60px;width:1320px;height:750px;object-fit:cover;filter:blur(28px) brightness(.86)}
  .card{position:relative;height:590px;border-radius:10px;box-shadow:0 18px 50px rgba(0,0,0,.42)}</style>
  <img class="far" src="${picture}"><img class="card" src="${picture}">`

const cardPage = ({ cardTitle, cardLine }, code, logo) => `<style>*{margin:0;box-sizing:border-box}
  body{width:1200px;height:630px;display:grid;place-items:center;background:#e6eee8;color:#1e3d30;font-family:'Segoe UI',Arial,sans-serif}
  .card{width:440px;height:570px;padding:34px 36px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;border-radius:18px;background:#fff;text-align:center;box-shadow:0 18px 50px rgba(20,32,25,.22)}
  b{font:400 36px/1.15 Georgia,serif}.code{width:270px}p{font-size:20px;line-height:1.4}.logo{height:44px}</style>
  <div class="card"><b>${cardTitle}</b><img class="code" src="${code}"><p>${cardLine}</p><img class="logo" src="${logo}"></div>`

const only = process.argv.slice(2)
await mkdir(to, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })

async function draw(name, html) {
  await page.setContent(html, { waitUntil: 'load' })
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())))
  await page.screenshot({ path: resolve(to, `${name}.jpg`), type: 'jpeg', quality: 80 })
}

const designs = (await readdir(from)).filter((file) => file.endsWith('.webp')).map((file) => file.slice(0, -5))
for (const design of designs.filter((id) => !only.length || only.includes(id))) {
  await draw(design, designPage(await dataUrl(resolve(from, `${design}.webp`), 'image/webp')))
}
if (!only.length || only.includes('qr-gallery')) {
  const logo = await dataUrl(resolve(root, 'public/logo.svg'), 'image/svg+xml')
  for (const lang of LANGUAGES) {
    const { qrGallery } = JSON.parse(await readFile(resolve(root, `src/i18n/locales/${lang}.json`), 'utf8'))
    // The same code as on the page: it opens the example there.
    const code = await QRCode.toDataURL(`https://ivyevents.mk/${lang}/qr-galerija#try`, { width: 540, margin: 1, color: { dark: '#1e3d30' } })
    await draw(`qr-gallery-${lang}`, cardPage(qrGallery, code, logo))
  }
}
await browser.close()

const version = await versionOf(to)
await writeFile(resolve(root, 'src/config/sharePictures.version.js'), `/** Written by scripts/share-pictures.mjs: of the pictures in public/share. */\nexport const SHARE_VERSION = '${version}'\n`)
console.log(`[share] ${only.length || designs.length} picture(s), version ${version}`)
