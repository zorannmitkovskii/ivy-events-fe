<template>
  <section id="try" class="section gallery-demo" aria-labelledby="gallery-demo-title" data-testid="gallery-demo">
    <div class="wrap">
      <h2 id="gallery-demo-title">{{ $t('qrGallery.demo.title') }}</h2>
      <p class="lead">{{ $t('qrGallery.demo.lead') }}</p>

      <slot />

      <div class="sides">
      <div ref="guest" class="card guest" :class="{ result: step === 'done' }">
        <h3 v-if="step !== 'choose'" ref="stepTitle" tabindex="-1" data-testid="gallery-demo-step">{{ $t(`qrGallery.demo.${step === 'preview' ? 'previewTitle' : 'done'}`) }}</h3>

        <p v-if="step === 'done'" class="count" data-testid="gallery-demo-count">{{ $t('qrGallery.demo.count', received.length) }}</p>
        <p class="note" role="status" aria-live="polite" data-testid="gallery-demo-said">{{ received.length ? $t('qrGallery.demo.added', received.length) : '' }}</p>

        <ul class="photos">
          <li v-for="photo in shown" :key="photo.at">
            <button
              v-if="step === 'choose'"
              type="button"
              :aria-pressed="chosen.includes(photo.at)"
              data-testid="gallery-demo-photo"
              @click="toggle(photo.at)"
            ><img :src="photo.src" :alt="$t(`qrGallery.demo.photos[${photo.at}]`)" width="400" height="400" loading="lazy" /></button>
            <img v-else :src="photo.src" :alt="$t(`qrGallery.demo.photos[${photo.at}]`)" width="400" height="400" />
          </li>
        </ul>

        <div class="row" :class="{ fresh }">
          <button v-if="step === 'choose'" type="button" class="btn btn-primary" :disabled="!chosen.length" data-testid="gallery-demo-preview" @click="go('preview')">{{ $t('qrGallery.demo.preview') }}</button>
          <template v-else-if="step === 'preview'">
            <button type="button" class="btn btn-primary" data-testid="gallery-demo-send" @click="go('done')">{{ $t('qrGallery.demo.send') }}</button>
            <button type="button" class="btn btn-ghost" @click="go('choose')">{{ $t('qrGallery.demo.back') }}</button>
          </template>
          <template v-else>
            <router-link class="btn btn-primary" :to="pickTo" data-testid="gallery-demo-pick">{{ $t('qrGallery.demo.pick') }}</router-link>
            <button type="button" class="btn btn-ghost" data-testid="gallery-demo-again" @click="restart">{{ $t('qrGallery.demo.again') }}</button>
          </template>
        </div>
      </div>

      <!-- The same photos where the host finds them. -->
      <div class="card host" data-testid="gallery-demo-host">
        <h3>{{ $t('qrGallery.demo.hostView') }}</h3>
        <ul v-if="received.length" class="photos">
          <li v-for="photo in received" :key="photo.at"><img :src="photo.src" :alt="$t(`qrGallery.demo.photos[${photo.at}]`)" width="400" height="400" /></li>
        </ul>
        <p v-else class="empty">{{ $t('qrGallery.demo.hostEmpty') }}</p>
      </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { holdPlace } from '@/composables/useLinkedSection'

/**
 * What a guest does after scanning the code, with three prepared photos.
 * Nothing is read from the visitor's phone and nothing is sent anywhere.
 */
defineProps({ pickTo: { type: Object, required: true } })

// The example photos of the wedding designs (config/designPresets).
const PHOTOS = ['1583939003579-730e3918a45a', '1606800052052-a08af7148866', '1522673607200-164d1b6ce486']
  .map((id, at) => ({ at, src: `https://images.unsplash.com/photo-${id}?w=400&h=400&fit=crop` }))

// Kept with this step of the browser's history: Back from the prices shows the same result.
const kept = window.history.state?.galleryDemo
const step = ref(kept?.step || 'choose')
const chosen = ref(kept?.chosen || [])
const guest = ref(null)
const stepTitle = ref(null)
const shown = computed(() => (step.value === 'choose' ? PHOTOS : PHOTOS.filter(({ at }) => chosen.value.includes(at))))
const received = computed(() => (step.value === 'done' ? shown.value : []))

function toggle(at) {
  chosen.value = chosen.value.includes(at) ? chosen.value.filter((each) => each !== at) : [...chosen.value, at]
}
/** Just changed: the second click of a double click must not press what took the button's place. */
const fresh = ref(false)
let timer = null
let release = () => {}
onBeforeUnmount(() => {
  clearTimeout(timer)
  release()
})

async function go(next) {
  step.value = next
  fresh.value = true
  clearTimeout(timer)
  timer = setTimeout(() => { fresh.value = false }, 500)
  window.history.replaceState({ ...window.history.state, galleryDemo: { step: next, chosen: [...chosen.value] } }, '')
  await nextTick()
  // The pressed button is gone: the keyboard goes on from the new step.
  stepTitle.value?.focus({ preventScroll: true })
  release()
  // Held: the browser moves the page itself when what is above or below changes its height.
  if (next === 'done') release = holdPlace(bringIntoSight, document.querySelectorAll('#main > *'))
}

/** The result with its buttons, clear of the header above and of whatever bar is fixed below; moved only when it is not. */
function bringIntoSight() {
  const box = (selector, root = document) => root.querySelector(selector)?.getBoundingClientRect()
  const buttons = guest.value && box('.row', guest.value)
  if (!buttons) return
  const top = (box('.header')?.bottom ?? 0) + 8
  const bottom = Math.min(window.innerHeight, ...[box('.cookie-consent'), box('.sticky-cta')].filter((bar) => bar?.height).map((bar) => bar.top)) - 8
  const start = guest.value.getBoundingClientRect().top
  if (start < top || buttons.bottom > bottom) window.scrollBy({ top: start - top, behavior: 'instant' })
}
function restart() {
  chosen.value = []
  go('choose')
}
</script>

<style scoped>
.gallery-demo {scroll-margin-top:72px}
.lead {margin-top:10px;max-width:60ch;color:var(--ink-2)}
.sides {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-top:24px}
.count {margin:0;font-size:18px;font-weight:600}
.guest {display:flex;flex-direction:column}
/* The answer and what to do next come first; the photos it is about are under them. */
.result .photos {order:1;margin-top:20px}
.empty {margin:0;color:var(--ink-2)}
.card {padding:24px;border:1px solid var(--line);border-radius:var(--radius);background:var(--card)}
h3 {margin:0 0 16px}
h3:focus {outline:none}
.photos {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0;padding:0;list-style:none}
.photos button {position:relative;display:block;width:100%;padding:0;border:3px solid transparent;border-radius:14px;background:none}
.photos button[aria-pressed='true'] {border-color:var(--ivy)}
.photos button[aria-pressed='true']::after {content:'✓' / '';position:absolute;top:6px;right:6px;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--ivy);color:var(--on-ivy);font-weight:600}
.photos button:focus-visible {outline:3px solid var(--moss);outline-offset:2px}
.photos img {display:block;width:100%;height:auto;aspect-ratio:1;border-radius:10px;object-fit:cover;background:var(--mist)}
.note {margin:4px 0 0}
.note:empty {margin:0}
.row {display:flex;flex-wrap:wrap;gap:12px;margin-top:20px}
.result .row {margin-top:16px}
.fresh {pointer-events:none}
@media (max-width:860px) {.sides {grid-template-columns:1fr}}
@media (max-width:480px) {.card {padding:16px}}
</style>
