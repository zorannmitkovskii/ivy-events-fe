<template>
  <figure class="ms-video">
    <iframe v-if="playing" :src="embed" :title="name" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
    <button v-else-if="embed" type="button" :aria-label="t('micrositeAlbums.play', { title: name })" @click="playing = true"><span aria-hidden="true">▶</span></button>
    <figcaption><a :href="item.url" target="_blank" rel="noopener">{{ name }} ↗</a></figcaption>
  </figure>
</template>

<script setup>
/** Nothing is asked of the video's site before the visitor presses play, and the link works when the player does not (VD-68). */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { videoEmbed } from '@/utils/videoEmbed.js'

const props = defineProps({ item: { type: Object, required: true } })
const { t } = useI18n()
const playing = ref(false)
const embed = computed(() => (props.item.kind === 'VIDEO' ? videoEmbed(props.item.url) : null))
const name = computed(() => props.item.title || t(`vendorPortal.mediaKind.${props.item.kind}`))
</script>
