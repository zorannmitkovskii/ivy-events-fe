<template>
  <section v-if="albums.length" id="am-albums" class="am-albums">
    <div class="am-inner">
      <h2>{{ t('agencySite.albums.title') }}</h2>
      <div v-if="categories.length > 1" class="am-album-filter" role="group" :aria-label="t('agencySite.albums.filter')">
        <button v-for="key in ['', ...categories]" :key="key" type="button" :aria-pressed="picked === key" @click="picked = key">
          {{ key ? t(`agencySite.albums.categories.${key}`) : t('agencySite.albums.all') }}
        </button>
      </div>
      <article v-for="album in shown" :key="album.id" class="am-album">
        <h3>{{ album.title }}</h3>
        <p v-if="projectMeta(album)" class="am-album-meta">{{ projectMeta(album) }}</p>
        <p v-if="album.description">{{ album.description }}</p>
        <div class="am-album-photos">
          <figure v-for="photo in album.media" :key="photo.id">
            <img :src="photo.url" :alt="photo.alt || photo.caption || album.title" loading="lazy" />
            <figcaption v-if="photo.caption">{{ photo.caption }}</figcaption>
          </figure>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup>
/** The whole portfolio, photo by photo; the layouts above show only its first few. */
import { computed, ref } from 'vue'
import { useSiteText } from './useSiteText'
import { projectMeta } from './siteView'

const props = defineProps({ site: { type: Object, required: true } })

const { t } = useSiteText()
const picked = ref('')

const albums = computed(() => (props.site.projects || []).filter((project) => project.media?.length))
const categoryOf = (album) => album.category || 'OTHER'
const categories = computed(() => [...new Set(albums.value.map(categoryOf))])
const shown = computed(() => {
  const chosen = categories.value.includes(picked.value) ? picked.value : ''
  return chosen ? albums.value.filter((album) => categoryOf(album) === chosen) : albums.value
})
</script>
