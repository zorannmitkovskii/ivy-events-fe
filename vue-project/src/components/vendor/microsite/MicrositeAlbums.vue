<template>
  <section v-if="albums.length" class="ms-albums" data-testid="microsite-albums">
    <div class="section-inner">
      <article v-for="album in albums" :key="album.id">
        <h2>{{ album.title }}</h2>
        <div v-if="album.images.length" class="ms-album-grid">
          <img v-for="item in open.has(album.id) ? album.images : album.images.slice(0, FIRST)" :key="item.id" :src="item.url" :alt="item.alt || item.title || album.title" loading="lazy" />
        </div>
        <button v-if="album.images.length > FIRST && !open.has(album.id)" type="button" class="line-button" @click="open.add(album.id)">{{ t('micrositeAlbums.all', { count: album.images.length }) }}</button>
        <div v-if="album.links.length" class="ms-album-grid"><MicrositeVideo v-for="item in album.links" :key="item.id" :item="item" /></div>
      </article>
    </div>
  </section>
</template>

<script setup>
import { reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import MicrositeVideo from './MicrositeVideo.vue'

const FIRST = 6
defineProps({ albums: { type: Array, default: () => [] } })
const { t } = useI18n()
const open = reactive(new Set())
</script>
