<template>
  <SitePage>
    <!-- The same frame as the other site pages (FAQ, About): a page hero, then
         the text in the site's container as one reading column. -->
    <section class="page-hero">
      <div class="wrap">
        <Breadcrumb :current="$t(`${doc}.title`)" />
        <h1>{{ $t(`${doc}.title`) }}</h1>
        <p class="lead">{{ $t(`${doc}.intro`) }}</p>
        <p class="updated">{{ $t(`${doc}.lastUpdated`) }}</p>
      </div>
    </section>

    <section class="section" style="padding-top: 0">
      <div class="wrap">
        <nav id="contents" class="contents" :aria-label="$t('legal.contents')">
          <div v-if="quickLinks.length" class="quick">
            <b>{{ $t('legal.quick') }}</b>
            <ul>
              <li v-for="key in quickLinks" :key="key">
                <router-link :to="{ hash: `#${key}` }">{{ $t(`legal.quickLinks.${key}`) }}</router-link>
              </li>
            </ul>
          </div>
          <details ref="contents" :open="startOpen">
            <summary>{{ $t('legal.jump') }}</summary>
            <ol>
              <li v-for="key in sections" :key="key">
                <router-link :to="{ hash: `#${key}` }">{{ $t(`${doc}.sections.${key}.title`) }}</router-link>
              </li>
            </ol>
          </details>
        </nav>

        <article class="prose legal" :data-testid="testid">
          <section v-for="key in sections" :key="key">
            <!-- A second address for a part of the section, e.g. #photos. -->
            <span v-for="alias in aliases[key] || []" :id="alias" :key="alias" class="alias"></span>
            <h2 :id="key">{{ $t(`${doc}.sections.${key}.title`) }}</h2>
            <p>{{ $t(`${doc}.sections.${key}.text`) }}</p>
            <slot :name="key" />
            <router-link class="back" :to="{ hash: '#contents' }" @click="openContents">{{ $t('legal.back') }}</router-link>
          </section>
        </article>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import SitePage from '@/layouts/SitePage.vue'
import Breadcrumb from '@/components/ui/Breadcrumb.vue'

/**
 * A legal text: when it last changed, a list of its sections, and the sections
 * in full. Every section has a fixed address (its key), so a link to it keeps
 * working when the numbering changes. The texts are `<doc>.sections.*`.
 */
defineProps({
  /** The locale branch: `privacy` or `terms`. */
  doc: { type: String, required: true },
  sections: { type: Array, required: true },
  /** Section keys or aliases with a plain label of their own (legal.quickLinks.*). */
  quickLinks: { type: Array, default: () => [] },
  /** { sectionKey: ['photos'] }: further addresses that lead to a section. */
  aliases: { type: Object, default: () => ({}) },
  testid: { type: String, required: true },
})

const NARROW = 720
const contents = ref(null)
const startOpen = window.innerWidth > NARROW

function openContents() {
  if (contents.value) contents.value.open = true
}

/*
 * The router scrolls to a linked section before the fonts are in; in a long
 * text the lines then break elsewhere and the heading ends up under the header.
 */
const route = useRoute()
onMounted(async () => {
  if (!route.hash) return
  await document.fonts?.ready
  document.getElementById(route.hash.slice(1))?.scrollIntoView?.({ block: 'start' })
})
</script>

<style scoped>
.updated {
  margin-top: 18px;
  font-size: 15px;
  color: var(--ink-3);
}

.contents {
  max-width: 68ch;
  margin-bottom: 40px;
  scroll-margin-top: 92px;
}

.contents ol,
.contents ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.contents ol {
  padding-bottom: 12px;
}

.contents ol a {
  display: flex;
  align-items: center;
  min-height: 44px;
}

.quick {
  margin-bottom: 20px;
}

.quick ul {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.quick a {
  display: inline-flex;
  align-items: center;
  min-height: 48px;
  padding: 0 16px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--card);
  color: var(--ink);
  text-decoration: none;
}

.quick a:hover {
  border-color: var(--ivy);
}

.contents a:focus-visible,
.contents summary:focus-visible,
.back:focus-visible {
  outline: 3px solid var(--moss);
  outline-offset: 2px;
}

.legal section {
  position: relative;
}

.legal section:first-child h2 {
  margin-top: 0;
}

.legal h2,
.alias {
  scroll-margin-top: 92px;
}

.alias {
  position: absolute;
  top: 44px;
}

.legal section:first-child .alias {
  top: 0;
}

.back {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-size: 15px;
  color: var(--ink-3);
}
</style>
