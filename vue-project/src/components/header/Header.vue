<template>
  <header ref="bar" class="header" :class="{ scrolled }">
    <div class="wrap">
      <router-link :to="`/${lang}`" class="brand" :aria-label="$t('header.logo')">
        <span class="ivy-logo" role="img" :aria-label="$t('header.logo')"></span>
      </router-link>

      <nav class="nav" :aria-label="$t('header.menu.primary')">
        <HeaderMenu id="menu-invitations" :label="$t('header.menu.invitations')">
          <router-link v-for="link in invitationLinks" :key="link.key" :to="link.to">{{ link.text }}</router-link>
        </HeaderMenu>
        <router-link :to="howTo">{{ $t('header.menu.how') }}</router-link>
        <router-link :to="`/${lang}/packages`">{{ $t('header.menu.pricing') }}</router-link>
        <router-link v-if="has.vendors" :to="`/${lang}/vendors`">{{ $t('header.menu.vendors') }}</router-link>
        <HeaderMenu id="menu-help" :label="$t('header.menu.help')">
          <router-link v-for="link in helpLinks" :key="link.key" :to="link.to">{{ link.text }}</router-link>
        </HeaderMenu>
      </nav>

      <div class="header-actions">
        <HeaderMenu
          id="menu-language"
          class="language"
          :label="lang.toUpperCase()"
          :aria-label="`${$t('header.menu.language')}: ${LANGUAGES[lang] || lang}`"
          trigger-class="lang-button"
          end
        >
          <button v-for="(name, code) in LANGUAGES" :key="code" type="button" :lang="code" :aria-pressed="lang === code" @click="switchLang(code)">{{ name }}</button>
        </HeaderMenu>

        <template v-if="loggedIn">
          <router-link class="btn btn-primary btn-sm" :to="dashboardTo">
            {{ fullName || $t('header.actions.myDashboard') }}
          </router-link>
        </template>
        <template v-else>
          <router-link class="login" :to="{ name: 'login', params: { lang } }">
            {{ $t('header.actions.signIn') }}
          </router-link>
          <router-link class="btn btn-primary btn-sm" :to="createTo" @click="scrollToLinked(createTo)">
            {{ $t('header.actions.createInvitation') }}
          </router-link>
        </template>

        <button
          class="burger"
          type="button"
          :aria-label="isMenuOpen ? $t('header.menu.closeMenu') : $t('header.menu.openMenu')"
          :aria-expanded="isMenuOpen ? 'true' : 'false'"
          aria-controls="mnav"
          @click="isMenuOpen = !isMenuOpen"
        ><span></span></button>
      </div>
    </div>

    <!--
      One panel, and it is removed from the document when closed rather than
      hidden with `display:none` on a parent. `.mobile-nav` is only shown by
      `.open`, but a closed panel that is still in the tree is still tabbable
      on desktop, which is exactly the defect `home-quality.spec.js` pins.
    -->
    <nav v-if="isMenuOpen" id="mnav" class="mobile-nav open" :aria-label="$t('header.menu.primary')">
      <div class="wrap">
        <p class="group">{{ $t('header.menu.invitations') }}</p>
        <router-link v-for="link in invitationLinks" :key="link.key" :to="link.to" @click="closeMenu">{{ link.text }}</router-link>
        <p class="group">{{ $t('header.menu.more') }}</p>
        <router-link :to="howTo" @click="closeMenu">{{ $t('header.menu.how') }}</router-link>
        <router-link :to="`/${lang}/packages`" @click="closeMenu">{{ $t('header.menu.pricing') }}</router-link>
        <router-link v-if="has.vendors" :to="`/${lang}/vendors`" @click="closeMenu">{{ $t('header.menu.vendors') }}</router-link>
        <router-link v-for="link in helpLinks" :key="link.key" :to="link.to" @click="closeMenu">{{ link.text }}</router-link>

        <div class="langs" role="group" :aria-label="$t('header.menu.language')">
          <button v-for="(name, code) in LANGUAGES" :key="code" type="button" :lang="code" :aria-label="name" :aria-pressed="lang === code" @click="switchLang(code)">{{ code.toUpperCase() }}</button>
        </div>

        <div class="cta-row">
          <template v-if="loggedIn">
            <router-link class="btn btn-primary" :to="dashboardTo" @click="closeMenu">
              {{ fullName || $t('header.actions.myDashboard') }}
            </router-link>
          </template>
          <template v-else>
            <router-link class="btn btn-ghost" :to="{ name: 'login', params: { lang } }" @click="closeMenu">
              {{ $t('header.actions.signIn') }}
            </router-link>
            <router-link class="btn btn-primary" :to="createTo" @click="closeMenu(); scrollToLinked(createTo)">
              {{ $t('header.actions.createInvitation') }}
            </router-link>
          </template>
        </div>
      </div>
    </nav>
  </header>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import HeaderMenu from '@/components/header/HeaderMenu.vue'
import { isAuthenticated, getFullName } from '@/services/auth.service'
import { scrollToLinked, useCreateInvitationLink } from '@/composables/useCreateInvitationLink'
import { usePublicContent } from '@/composables/usePublicContent'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { CATEGORY_PAGES, categorySlug } from '@/utils/designSeo'

const LANGUAGES = { mk: 'Македонски', en: 'English', sq: 'Shqip' }

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const lang = computed(() => route.params.lang || 'mk')
const createTo = useCreateInvitationLink()
const loggedIn = computed(() => isAuthenticated())
const fullName = computed(() => getFullName())

const { has, load } = usePublicContent()

const invitationLinks = computed(() => [
  ...CATEGORY_PAGES.map((category) => ({
    key: category, to: `/${lang.value}/designs/${categorySlug(category)}`, text: t(categoryLabelKey(category)),
  })),
  { key: 'all', to: `/${lang.value}/designs`, text: t('eventCategories.allDesigns') },
])
const helpLinks = computed(() => [
  { key: 'faq', to: `/${lang.value}/faq`, text: t('header.menu.faq') },
  { key: 'contact', to: `/${lang.value}/contact`, text: t('header.menu.contact') },
  { key: 'about', to: `/${lang.value}/about`, text: t('header.menu.about') },
  ...(has.blog[lang.value] ? [{ key: 'blog', to: `/${lang.value}/blog`, text: t('header.menu.blog') }] : []),
])
const howTo = computed(() => ({ path: `/${lang.value}`, hash: '#how' }))
const dashboardTo = computed(() => ({ name: 'dashboard.overview', params: { lang: lang.value } }))

const isMenuOpen = ref(false)
function closeMenu() {
  isMenuOpen.value = false
}

function switchLang(newLang) {
  if (newLang === lang.value) return
  router.push({ ...route, params: { ...route.params, lang: newLang } })
  closeMenu()
}

function onKeydown(e) {
  if (e.key === 'Escape') closeMenu()
}

/** A shadow only once the page has moved under the header. */
const scrolled = ref(false)
function onScroll() {
  scrolled.value = window.scrollY > 8
}

/** Its real height, for what must stop under it (QA-FAQ). The open menu is not counted: it closes on the way. */
const bar = ref(null)
let barSize = null
function measure() {
  if (bar.value && !isMenuOpen.value) document.documentElement.style.setProperty('--header-height', `${bar.value.offsetHeight}px`)
}

watch(() => route.fullPath, closeMenu)
watch(lang, load)

onMounted(() => {
  load(lang.value)
  onScroll()
  measure()
  if (typeof ResizeObserver === 'function') {
    barSize = new ResizeObserver(measure)
    barSize.observe(bar.value)
  }
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => {
  barSize?.disconnect()
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', onScroll)
})
</script>

<style scoped>
/* Layout and colour come from `.header` in `ivy/site.css`; here only what the
   mockup had no need for. */

/* The mark is the real one: `public/logo.svg` as a mask painted with
   `currentColor`, so one file sits on every ground. */
.brand .ivy-logo {
  --logo-h: 26px;
  color: var(--ink);
}

.header.scrolled {box-shadow:0 6px 24px rgba(20,32,25,.08)}

.nav {align-items:center}
.header .nav > a {display:inline-flex;align-items:center;min-height:44px;padding-block:0}
.header .nav > a:not(.btn):not(.brand):not(.card-link):hover {text-decoration:none}
/* "How it works" is a place on the home page, not a page: never the current one. */
.header .nav > a[href$='#how']:not(:hover) {color:var(--ink-2)}
.header .nav > a[href$='#how']::after {display:none}

.language :deep(.lang-button) {
  /* As tall as the "Make an invitation" button beside it (.btn-sm). */
  min-height:44px;
  padding:0 14px;
  border:1px solid var(--line);
  border-radius:999px;
  background:var(--card);
  font-size:15px;
  font-weight:600;
}

.langs {display:inline-flex;margin-top:16px;padding:3px;border:1px solid var(--line);border-radius:999px;background:var(--card)}
.langs button {min-width:52px;min-height:44px;border:0;border-radius:999px;background:none;font-size:15px;font-weight:600;color:var(--ink-2)}
.langs button[aria-pressed='true'] {background:var(--ivy);color:var(--on-ivy)}
.group {padding:18px 0 4px;font-size:14px;font-weight:600;color:var(--ink-3)}

@media (max-width:1020px) {
  .language {display:none}
  .ivy-site .header > .wrap {height:64px}
  .ivy-site .header .mobile-nav .wrap {display:block;height:auto;padding-bottom:8px}
  /* The whole list is reachable on a short phone. */
  .mobile-nav {max-height:calc(100dvh - 64px);overflow-y:auto}
  .ivy-site .mobile-nav a:not(.btn) {padding:13px 0;border-radius:0}
}
</style>
