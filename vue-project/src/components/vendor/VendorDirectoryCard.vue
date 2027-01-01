<template>
  <div class="dir-card" :class="{ paid: featured }">
    <router-link class="card" :class="{ tall: vendor.coverKey }" :to="to">
      <img v-if="vendor.coverKey" class="cover" :src="publicImageUrl(vendor.coverKey)" alt="" loading="lazy" />
      <img v-if="vendor.logoKey" class="logo" :src="publicImageUrl(vendor.logoKey)" :alt="vendor.name" />
      <div v-else class="logo logo-placeholder" aria-hidden="true">
        {{ vendor.name.charAt(0) }}
      </div>

      <div class="card-body">
        <component :is="featured ? 'h3' : 'h2'" class="name">{{ vendor.name }}</component>
        <p v-if="vendor.founder" class="founder" data-testid="founder-badge">★ {{ t('vendorPlan.founder') }}</p>
        <p class="meta">
          {{ t(`vendorType.${vendor.type}`, readable(vendor.type)) }}
          <template v-if="vendor.city"> · {{ vendor.city }}</template>
        </p>
        <p v-if="vendor.day" class="day" :class="vendor.day.toLowerCase()" data-testid="card-day">{{ t(`directory.day.${vendor.day}`) }}</p>
        <p v-if="regions" class="meta" data-testid="card-regions">{{ t('directory.alsoWorksIn', { places: regions }) }}</p>
        <p v-if="vendor.service" class="service" data-testid="card-service">
          {{ vendor.service.name }} · <strong>{{ servicePrice(vendor.service, t, locale) }}</strong>
        </p>
        <p v-if="vendor.description" class="blurb">{{ vendor.description }}</p>
        <!-- No rating shown when there is none. A zero renders as one star,
             which is a worse lie than saying nothing. -->
        <p v-if="vendor.rating" class="rating">★ {{ vendor.rating.toFixed(1) }}</p>
      </div>
    </router-link>
    <!-- Outside the link: a button may not live inside one. -->
    <span v-if="featured" class="badge-line" @mouseenter="open = true" @mouseleave="open = false">
      <button type="button" class="badge" data-testid="featured-badge" :aria-describedby="tipId"
              @click="open = true" @focus="open = true" @blur="open = false" @keydown.esc="open = false">
        {{ t('directory.featuredBadge') }}
      </button>
      <span v-show="open" :id="tipId" class="tip" role="tooltip">{{ t('directory.featuredPaid') }}</span>
    </span>
  </div>
</template>

<script setup>
/** One vendor in the directory. A featured one also says that its place is paid for (TD-13 §5). */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { publicImageUrl } from '@/utils/publicImage'
import { servicePrice } from '@/utils/servicePrice'

const props = defineProps({
  vendor: { type: Object, required: true },
  featured: { type: Boolean, default: false },
  /** The event this search is for, so the request finds its way back to it (VD-14). */
  eventId: { type: String, default: '' },
  /** The day that was searched for, so the request starts with it and asks again. */
  date: { type: String, default: '' },
})

const { t, locale } = useI18n()
const open = ref(false)
const tipId = computed(() => `featured-${props.vendor.id}`)

/** The canonical path: category and slug, so the URL says what the vendor
 *  does and the directory's own facets are crawlable. */
const to = computed(() => {
  const category = (props.vendor.type || 'OTHER').toLowerCase().replace(/_/g, '-')
  return { path: `/${locale.value}/vendors/${category}/${props.vendor.slug}`, query: { ...(props.eventId && { event: props.eventId }), ...(props.date && { date: props.date }) } }
})

/** Where else they work; a long list is cut, the profile has it whole. */
const regions = computed(() => {
  const places = (props.vendor.serviceArea || '').split(',').map((one) => one.trim())
    .filter((one) => one && one !== props.vendor.city)
  return places.length > 4 ? `${places.slice(0, 4).join(', ')} +${places.length - 4}` : places.join(', ')
})

function readable(type) {
  return (type || '').toLowerCase().replace(/_/g, ' ')
}
</script>

<style scoped>
.dir-card { position: relative; height: 100%; }
.card { display: flex; gap: 14px; height: 100%; padding: 14px; border-radius: 12px; box-sizing: border-box;
  background: var(--surface); border: 1px solid var(--line); text-decoration: none; color: inherit; }
.tall { flex-wrap: wrap; align-content: flex-start; }
.cover { width: 100%; aspect-ratio: 16 / 9; border-radius: 10px; object-fit: cover; }
.tall .card-body { flex: 1 1 0; }
.service { margin: 8px 0 0; font-size: 14px; overflow-wrap: anywhere; }
.card:hover { border-color: var(--ink-4); }
.paid .card { padding-top: 50px; border-color: #d9b65c; }

.logo { width: 64px; height: 64px; border-radius: 10px; object-fit: cover; flex-shrink: 0; }
.logo-placeholder {
  display: flex; align-items: center; justify-content: center;
  background: var(--sunken); font-size: 24px; color: var(--ink-4);
}

.card-body { min-width: 0; }
.name { margin: 0; font-size: 16px; overflow-wrap: anywhere; }
.meta { margin: 3px 0 0; font-size: 12.5px; color: var(--ink-3); }
.day { display: inline-block; margin: 6px 0 0; padding: 2px 10px; border: 1px solid var(--line-2); border-radius: 999px; color: var(--ink-2); font-size: 12.5px; font-weight: 600; }
.day.free { border-color: var(--ivy); color: var(--ivy); }
.day.busy { color: var(--rose-ink); }
.blurb { margin: 8px 0 0; font-size: 13.5px; color: var(--ink-2); }
.rating { margin: 8px 0 0; font-size: 13px; color: var(--brand-gold); }
.founder {
  display: inline-block; margin: 4px 0 0; padding: 2px 8px; border-radius: 999px;
  background: #f5ecd7; color: #7a5a12; font-size: 12px; font-weight: 600;
}

.badge-line { position: absolute; top: 10px; left: 14px; display: flex; align-items: center; gap: 8px; }
.badge { min-height: 30px; padding: 0 12px; border: 1px solid #d9b65c; border-radius: 999px; background: #f5ecd7;
  color: #6b4e0c; font-size: 12.5px; font-weight: 600; cursor: help; }
.tip { padding: 4px 10px; border-radius: 8px; background: var(--ink, #1c2b24); color: var(--surface, #fff); font-size: 12.5px; }
</style>
