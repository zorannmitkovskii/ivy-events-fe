<template>
  <!-- #demo: links to the old recordings section land on the live examples. -->
  <section class="section examples" id="demo" aria-labelledby="examples-title">
    <div class="wrap">
      <div class="head">
        <div>
          <h2 id="examples-title">{{ $t('eventCategories.section.title') }}</h2>
          <p>{{ $t('home.examples.lead') }}</p>
        </div>
        <router-link class="btn btn-ghost btn-sm" :to="{ name: 'designs', params: { lang } }">{{ $t('eventCategories.allDesigns') }}</router-link>
      </div>

      <ul>
        <li v-for="item in HOME_EXAMPLES" :key="item.category">
          <router-link class="occasion card-link" :to="`/${lang}/invitations/${item.design}`" :data-track="`home-example-${item.category.toLowerCase()}`">
            <img :src="`/thumbnails/${item.design}.webp`" alt="" width="560" height="840" loading="lazy" />
            <span class="text">
              <b>{{ $t(categoryLabelKey(item.category)) }}</b>
              <span>{{ $t('eventCategories.openExample') }}</span>
            </span>
          </router-link>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { HOME_EXAMPLES } from '@/config/homeExamples'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'

const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
</script>

<style scoped>
.head {display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-bottom:28px}
.head p {margin-top:12px;font-size:18px;color:var(--ink-2);max-width:52ch}
.head .btn {flex:none}
ul {list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:16px}
.occasion {display:flex;flex-direction:column;height:100%;border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;background:var(--card);transition:transform .25s,box-shadow .25s}
.occasion:hover {transform:translateY(-4px);box-shadow:var(--shadow)}
.occasion img {width:100%;height:auto;aspect-ratio:4/5;object-fit:cover;object-position:top}
.text {display:block;padding:14px 16px 16px}
.text b {display:block;font-weight:600;font-size:17px;line-height:1.25}
.text span {display:block;margin-top:4px;font-size:15px;color:var(--ink-2)}

@media (max-width:1020px) {
  ul {grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media (max-width:760px) {
  .head {flex-direction:column;align-items:flex-start;gap:14px;margin-bottom:20px}
  .head p {font-size:17px}
  ul {grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  li:last-child:nth-child(odd) {grid-column:1/-1}
  li:last-child:nth-child(odd) img {aspect-ratio:16/10}
  .text {padding:12px}
  .text b {font-size:16px}
}
@media (prefers-reduced-motion:reduce) {
  .occasion {transition:none}
}
</style>
