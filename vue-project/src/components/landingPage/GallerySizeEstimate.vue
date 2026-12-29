<template>
  <section v-if="galleries.length" class="section estimate" aria-labelledby="size-title" data-testid="gallery-size">
    <div class="wrap">
      <h2 id="size-title">{{ $t('qrGallery.size.title') }}</h2>
      <p class="lead">{{ $t('qrGallery.size.lead') }}</p>
      <div class="fields">
        <label v-for="field in FIELDS" :key="field">
          {{ $t(`qrGallery.size.${field}`) }}
          <input v-model.number="given[field]" type="number" min="0" inputmode="decimal" :data-testid="`size-${field}`" />
        </label>
      </div>
      <div class="answer" role="status" data-testid="size-answer">
        <b>{{ $t('qrGallery.size.result', { total }) }}</b>
        <span v-if="megabytes > 0">
          {{ enough
            ? $t('qrGallery.size.fits', { plan: packageName(enough, locale), storage: storageOf(enough) })
            : $t('qrGallery.size.tooMuch', { storage: storageOf(galleries[galleries.length - 1]) }) }}
        </span>
      </div>
      <p class="formula">{{ $t('qrGallery.size.formula') }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { packageName } from '@/composables/usePackagePrices'
import { galleryFor, galleryLimits, photoMegabytes } from '@/utils/packagePrice'

/** Which of the galleries on sale holds what the host expects; the numbers stay on this page. */
const props = defineProps({ galleries: { type: Array, required: true } })
const { t, locale } = useI18n()

const FIELDS = ['guests', 'photos', 'mb', 'video']
const given = reactive({ guests: 100, photos: 6, mb: 5, video: 0 })

const megabytes = computed(() => photoMegabytes(given))
const total = computed(() => new Intl.NumberFormat(locale.value === 'en' ? 'en-US' : 'de-DE', { maximumFractionDigits: 1 }).format(megabytes.value / 1024))
const enough = computed(() => galleryFor(props.galleries, megabytes.value))
const storageOf = (pkg) => t(`packages.gallery.rows.${galleryLimits(pkg).storage}`)
</script>

<style scoped>
.estimate {padding-top:0}
.lead {margin-top:10px;color:var(--ink-2)}
.fields {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;align-items:end;margin-top:24px}
label {display:grid;gap:8px;font-size:16px;font-weight:600}
input {width:100%;min-height:48px;padding:0 14px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:inherit;font-size:16px;font-weight:400}
input:focus-visible {outline:3px solid var(--moss);outline-offset:2px}
.answer {display:flex;flex-wrap:wrap;gap:4px 8px;margin-top:20px;font-size:18px}
.formula {margin-top:8px;font-size:15px;color:var(--ink-2)}
@media (max-width:760px) {.fields {grid-template-columns:1fr 1fr}}
</style>
