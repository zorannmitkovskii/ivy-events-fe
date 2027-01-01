<template>
  <section v-if="galleries.length" class="section estimate" aria-labelledby="size-title" data-testid="gallery-size">
    <div class="wrap">
      <h2 id="size-title">{{ $t('qrGallery.size.title') }}</h2>
      <p class="lead">{{ $t('qrGallery.size.lead') }}</p>
      <div class="fields">
        <div v-for="field in FIELDS" :key="field" class="field">
          <label :for="`size-${field}`">{{ $t(`qrGallery.size.${field}`) }}</label>
          <input
            :id="`size-${field}`"
            v-model.number="given[field]"
            type="number"
            min="0"
            :step="WHOLE.includes(field) ? 1 : 'any'"
            :inputmode="WHOLE.includes(field) ? 'numeric' : 'decimal'"
            :aria-invalid="errors[field] ? 'true' : undefined"
            :aria-describedby="errors[field] ? `size-${field}-error` : undefined"
            :data-testid="`size-${field}`"
          />
          <p v-if="errors[field]" :id="`size-${field}-error`" class="error" role="alert">{{ $t(`qrGallery.size.errors.${errors[field]}`) }}</p>
        </div>
      </div>
      <!-- The region stays, so a screen reader hears each new result. -->
      <div role="status"><div v-if="valid" class="answer" data-testid="size-answer">
        <b>{{ near ? $t('qrGallery.size.resultMb', { total: number(megabytes) }) : $t('qrGallery.size.result', { total }) }}</b>
        <span v-if="near" data-testid="size-near">{{ nearText }}</span>
        <span v-if="megabytes > 0">
          {{ enough
            ? $t('qrGallery.size.fits', { plan: packageName(enough, locale), storage: storageOf(enough) })
            : $t('qrGallery.size.tooMuch', { storage: storageOf(galleries[galleries.length - 1]) }) }}
        </span>
      </div></div>
      <!-- The same start as the gallery's own price card: it is remembered, nothing is bought. -->
      <template v-if="valid && megabytes > 0">
        <router-link v-if="enough" class="btn btn-primary next" :to="startTo(enough, 'GALLERY')" data-testid="size-choose" @click="choosePackage(enough, 'GALLERY')">
          {{ $t('qrGallery.size.choose', { plan: packageName(enough, locale), price: priceText(enough, locale) }) }}
        </router-link>
        <router-link v-else class="btn btn-ghost next" :to="{ name: 'contact', params: { lang: $route.params.lang || 'mk' } }" data-testid="size-write">{{ $t('qrGallery.size.write') }}</router-link>
      </template>
      <p class="formula">{{ $t('qrGallery.size.formula') }}</p>

      <div v-if="examples.length" id="examples" class="examples" data-testid="gallery-examples">
        <h3>{{ $t('qrGallery.examples.title') }}</h3>
        <p>{{ $t('qrGallery.examples.lead') }}</p>
        <ul><li v-for="text in examples" :key="text">{{ text }}</li></ul>
        <p>{{ $t('qrGallery.whoSees') }}</p>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { packageName, priceText } from '@/composables/usePackagePrices'
import { useChosenStart } from '@/composables/useChosenStart'
import { useLinkedSection } from '@/composables/useLinkedSection'
import { filled, galleryExamples, galleryFor, galleryLimits, nearestLimit, photoMegabytes, sizeError } from '@/utils/packagePrice'

/** Which of the galleries on sale holds what the host expects; the numbers stay on this page. */
const props = defineProps({ galleries: { type: Array, required: true }, weddings: { type: Array, default: () => [] } })
const { t, tm, locale } = useI18n()
const { startTo, choosePackage } = useChosenStart()

const FIELDS = ['guests', 'photos', 'mb', 'video']
/** Counted, not measured. */
const WHOLE = ['guests', 'photos']
const given = reactive({ guests: 100, photos: 6, mb: 5, video: 0 })

const errors = computed(() => Object.fromEntries(FIELDS.map((field) => [field, sizeError(field, given[field])])))
const valid = computed(() => !Object.values(errors.value).some(Boolean))
const number = (value, digits = 2) => new Intl.NumberFormat(locale.value === 'en' ? 'en-US' : 'de-DE', { maximumFractionDigits: digits }).format(value)

const megabytes = computed(() => photoMegabytes(given))
const total = computed(() => number(megabytes.value / 1024, 1))
const enough = computed(() => galleryFor(props.galleries, megabytes.value))
/** Right at a gallery's size the sum is in MB: "3 GB" would not say why the larger one is needed. */
const near = computed(() => nearestLimit(props.galleries, megabytes.value))
const nearText = computed(() => {
  const { pkg, over } = near.value
  const key = over > 0 ? 'over' : over < 0 ? 'left' : 'full'
  return t(`qrGallery.size.${key}`, { plan: packageName(pkg, locale.value), mb: number(Math.abs(over)) })
})
const examples = computed(() => galleryExamples(props.weddings, props.galleries, locale.value).map((values) => filled(tm('qrGallery.examples.row'), values)))
useLinkedSection('examples', () => examples.value.length > 0)

const storageOf = (pkg) => t(`packages.gallery.rows.${galleryLimits(pkg).storage}`)
</script>

<style scoped>
.estimate {padding-top:0}
.examples {margin-top:32px;scroll-margin-top:92px}
.examples p,
.examples ul {margin-top:8px;color:var(--ink-2)}
.examples li + li {margin-top:8px}
.lead {margin-top:10px;color:var(--ink-2)}
.fields {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-top:24px}
/* The inputs stay level when a name takes two lines; an error goes under its own. */
.field {display:grid;grid-row:span 3;grid-template-rows:subgrid;row-gap:8px}
label {align-self:end;font-size:16px;font-weight:600}
.error {margin:0;font-size:15px;color:var(--error)}
input[aria-invalid] {border-color:var(--error)}
input {width:100%;min-height:48px;padding:0 14px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:inherit;font-size:16px;font-weight:400}
input:focus-visible {outline:3px solid var(--moss);outline-offset:2px}
.answer {display:flex;flex-wrap:wrap;gap:4px 8px;margin-top:20px;font-size:18px}
.next {margin-top:16px}
.formula {margin-top:8px;font-size:15px;color:var(--ink-2)}
@media (max-width:760px) {.fields {grid-template-columns:1fr 1fr}}
</style>
