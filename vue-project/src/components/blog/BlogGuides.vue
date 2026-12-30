<template>
  <section class="section guides" :aria-label="$t('blog.guidesTitle')" data-testid="blog-guides">
    <div class="wrap grid">
      <router-link v-for="guide in GUIDES" :key="guide.key" :to="`/${lang}/${guide.path}`" class="guide card-link" :data-track="`blog-guide-${guide.key}`">
        <img :src="`/guides/${lang}/${guide.key}.webp`" :alt="$t(`blog.guides.${guide.key}.alt`)" v-bind="GUIDE_IMAGE" />
        <h2>{{ $t(`blog.guides.${guide.key}.question`) }}</h2>
        <p>{{ $t(`blog.guides.${guide.key}.answer`) }}</p>
        <span class="open">{{ $t('blog.guidesOpen') }} →</span>
      </router-link>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { GUIDE_IMAGE, GUIDES } from '@/config/guides'

const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
</script>

<style scoped>
.guides {padding-top:0}
.grid {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}
.guide {display:flex;flex-direction:column;color:var(--ink)}
.guide img {width:100%;height:auto;border:1px solid var(--line);border-radius:14px;background:var(--mist-2)}
.guide h2 {margin:16px 0 8px;font-size:22px;line-height:1.25}
.guide p {margin:0 0 12px;font-size:16px;color:var(--ink-2)}
.open {margin-top:auto;min-height:44px;display:flex;align-items:center;font-weight:600;color:var(--ivy)}
.guide:hover h2 {text-decoration:underline;text-underline-offset:3px}
.guide:focus-visible {outline:3px solid var(--ivy);outline-offset:4px;border-radius:14px}
@media (max-width:900px) {.grid {grid-template-columns:minmax(0,1fr);gap:32px}}
</style>
