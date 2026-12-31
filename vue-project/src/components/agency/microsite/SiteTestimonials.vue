<template>
  <section v-if="said.length" id="am-testimonials" class="am-testimonials">
    <div class="am-inner">
      <h2>{{ t('agencySite.testimonials.title') }}</h2>
      <div class="am-quotes">
        <figure v-for="one in said" :key="one.id">
          <blockquote>{{ one.quote }}</blockquote>
          <figcaption>{{ [one.author, one.about].filter(Boolean).join(' · ') }}</figcaption>
        </figure>
      </div>
    </div>
  </section>
</template>

<script setup>
/** What clients said, once they allowed it to be shown. */
import { computed } from 'vue'
import { useSiteText } from './useSiteText'

const props = defineProps({ site: { type: Object, required: true } })
const { t } = useSiteText()
const said = computed(() => props.site.testimonials || [])
</script>
