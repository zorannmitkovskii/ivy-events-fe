<template>
  <section id="try" class="section gallery-demo" aria-labelledby="gallery-demo-title" data-testid="gallery-demo">
    <div class="wrap">
      <h2 id="gallery-demo-title">{{ $t('qrGallery.demo.title') }}</h2>
      <p class="lead">{{ $t('qrGallery.demo.lead') }}</p>

      <div class="card">
        <h3 v-if="step !== 'choose'" ref="stepTitle" tabindex="-1" data-testid="gallery-demo-step">{{ $t(`qrGallery.demo.${step === 'preview' ? 'previewTitle' : 'done'}`) }}</h3>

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

        <p v-if="step === 'done'" class="note" role="status">{{ $t('qrGallery.demo.note') }}</p>

        <div class="row">
          <button v-if="step === 'choose'" type="button" class="btn btn-primary" :disabled="!chosen.length" data-testid="gallery-demo-preview" @click="go('preview')">{{ $t('qrGallery.demo.preview') }}</button>
          <template v-else-if="step === 'preview'">
            <button type="button" class="btn btn-primary" data-testid="gallery-demo-send" @click="go('done')">{{ $t('qrGallery.demo.send') }}</button>
            <button type="button" class="btn btn-ghost" @click="go('choose')">{{ $t('qrGallery.demo.back') }}</button>
          </template>
          <template v-else>
            <router-link class="btn btn-primary" :to="pickTo">{{ $t('qrGallery.demo.pick') }}</router-link>
            <button type="button" class="btn btn-ghost" data-testid="gallery-demo-again" @click="restart">{{ $t('qrGallery.demo.again') }}</button>
          </template>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'

/**
 * What a guest does after scanning the code, with three prepared photos.
 * Nothing is read from the visitor's phone and nothing is sent anywhere.
 */
defineProps({ pickTo: { type: Object, required: true } })

// The example photos of the wedding designs (config/designPresets).
const PHOTOS = ['1583939003579-730e3918a45a', '1606800052052-a08af7148866', '1522673607200-164d1b6ce486']
  .map((id, at) => ({ at, src: `https://images.unsplash.com/photo-${id}?w=400&h=400&fit=crop` }))

const step = ref('choose')
const chosen = ref([])
const stepTitle = ref(null)
const shown = computed(() => (step.value === 'choose' ? PHOTOS : PHOTOS.filter(({ at }) => chosen.value.includes(at))))

function toggle(at) {
  chosen.value = chosen.value.includes(at) ? chosen.value.filter((each) => each !== at) : [...chosen.value, at]
}
async function go(next) {
  step.value = next
  await nextTick()
  // The pressed button is gone: the keyboard goes on from the new step.
  stepTitle.value?.focus({ preventScroll: true })
}
function restart() {
  chosen.value = []
  go('choose')
}
</script>

<style scoped>
.gallery-demo {scroll-margin-top:72px}
.lead {margin-top:10px;max-width:60ch;color:var(--ink-2)}
.card {max-width:640px;margin-top:24px;padding:24px;border:1px solid var(--line);border-radius:var(--radius);background:var(--card)}
h3 {margin:0 0 16px}
h3:focus {outline:none}
.photos {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0;padding:0;list-style:none}
.photos button {position:relative;display:block;width:100%;padding:0;border:3px solid transparent;border-radius:14px;background:none}
.photos button[aria-pressed='true'] {border-color:var(--ivy)}
.photos button[aria-pressed='true']::after {content:'✓' / '';position:absolute;top:6px;right:6px;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--ivy);color:var(--on-ivy);font-weight:600}
.photos button:focus-visible {outline:3px solid var(--moss);outline-offset:2px}
.photos img {display:block;width:100%;height:auto;aspect-ratio:1;border-radius:10px;object-fit:cover;background:var(--mist)}
.note {margin:16px 0 0;font-weight:600}
.row {display:flex;flex-wrap:wrap;gap:12px;margin-top:20px}
@media (max-width:480px) {.card {padding:16px}}
</style>
