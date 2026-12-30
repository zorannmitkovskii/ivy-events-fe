<template>
  <SitePage :sticky-cta="false">
    <section class="page-hero">
      <div class="wrap">
        <h1>{{ $t('forAgencies.title') }}</h1>
        <p class="lead">{{ $t('forAgencies.lead') }}</p>
        <!-- An approval that has not reached this sign-in yet is opened from here. -->
        <AgencyApplicationBanner class="banner" />
        <div class="row">
          <router-link v-if="staff" class="btn btn-primary" :to="`/${lang}/agency/dashboard`" data-testid="agency-open">{{ $t('forAgencies.open') }}</router-link>
          <template v-else>
            <!-- Somebody signed in cannot register again: they ask with the account they have. -->
            <router-link v-if="!signedIn" class="btn btn-primary" :to="{ name: 'signup', params: { lang }, query: { type: 'agency' } }" data-testid="agency-ask" data-track="agency-access">{{ $t('forAgencies.ask') }}</router-link>
            <router-link class="btn" :class="signedIn ? 'btn-primary' : 'btn-ghost'" :to="{ name: 'contact', params: { lang }, query: { topic: 'partnership' } }" data-testid="agency-terms" data-track="agency-terms">{{ $t('forAgencies.terms') }}</router-link>
          </template>
        </div>
        <p class="note">{{ $t('forAgencies.termsNote') }}</p>
      </div>
    </section>

    <section class="section flush" aria-labelledby="agency-example">
      <div class="wrap">
        <h2 id="agency-example">{{ $t('forAgencies.exampleTitle') }}</h2>
        <figure>
          <picture>
            <source media="(max-width: 700px)" :srcset="`/guides/${lang}/agency-phone.webp`" width="720" height="1100" />
            <img :src="`/guides/${lang}/agency.webp`" :alt="$t('forAgencies.exampleAlt')" width="1360" height="850" loading="lazy" />
          </picture>
          <figcaption>{{ $t('forAgencies.exampleNote') }}</figcaption>
        </figure>
      </div>
    </section>

    <section class="section flush" aria-labelledby="agency-gets">
      <div class="wrap">
        <h2 id="agency-gets">{{ $t('forAgencies.getsTitle') }}</h2>
        <ul class="gets">
          <li v-for="item in tm('forAgencies.gets')" :key="item.title"><h3>{{ item.title }}</h3><p>{{ item.text }}</p></li>
        </ul>
        <h2>{{ $t('auth.signup.nextSteps') }}</h2>
        <ol class="next"><li v-for="n in 3" :key="n">{{ $t(`auth.signup.agency.step${n}`) }}</li></ol>
      </div>
    </section>
  </SitePage>
</template>

<script setup>
/** The way into the agency workspace (R30-08). Only what works today is named; terms are agreed, not listed. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import SitePage from '@/layouts/SitePage.vue'
import AgencyApplicationBanner from '@/components/agency/AgencyApplicationBanner.vue'
import { worksInAnAgency } from '@/router/landing'
import { isAuthenticated } from '@/services/auth.service'

const { tm } = useI18n()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const signedIn = isAuthenticated()
const staff = signedIn && worksInAnAgency()
</script>

<style scoped>
.banner {margin-top:24px}
.row {margin-top:28px}
.note {margin-top:16px;font-size:16px;color:var(--ink-2)}
.flush {padding-top:0}
h2 {margin-bottom:20px;font-size:28px}
figure {margin:0}
figure img {display:block;width:100%;height:auto;border:1px solid var(--line);border-radius:14px}
figcaption {margin-top:12px;font-size:15px;color:var(--ink-2)}
.gets {display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px 32px;margin:0 0 48px;padding:0;list-style:none}
.gets h3 {margin-bottom:6px;font-size:19px}
.gets p, .next li {font-size:17px;color:var(--ink-2)}
.next {display:grid;gap:10px;max-width:68ch;margin:0;padding-left:22px}
</style>
