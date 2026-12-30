<template>
  <section id="demo" class="section guest-demo" aria-labelledby="guest-demo-title">
    <div class="wrap">
      <div class="section-head">
        <h2 id="guest-demo-title">{{ $t('home.demo.title') }}</h2>
        <p>{{ $t('home.demo.lead') }}</p>
        <p class="for" aria-live="polite" data-testid="demo-occasion"><b>{{ text('example') }}</b></p>
      </div>

      <div class="sides">
        <div class="side">
          <h3>{{ $t('home.demo.asGuest') }}</h3>
          <div class="phone">
            <div class="screen envelope" :class="{ open: opened }">
              <button v-if="!opened" type="button" class="seal-btn" data-testid="demo-seal" @click="open">
                <span class="flap"></span>
                <span class="seal" aria-hidden="true"><i>{{ text('seal')[0] }}<template v-if="text('seal')[1]"><small>&amp;</small>{{ text('seal')[1] }}</template></i></span>
                <span class="hint">{{ $t('home.guest.tapToOpen') }}</span>
              </button>

              <div v-else class="opened">
                <p class="kicker">{{ text('kicker') }}</p>
                <p ref="names" class="names" tabindex="-1">{{ text('name') }}<template v-if="text('and')"> <em>&amp;</em> {{ text('and') }}</template></p>
                <p class="when">{{ dateText }}<br />{{ text('place') }}</p>
                <p class="left"><b>{{ daysLeft }}</b> {{ $t('home.guest.invite.days') }}</p>

                <p class="ask">{{ $t('home.demo.question') }}</p>
                <div class="answers">
                  <button
                    v-for="choice in CHOICES"
                    :key="choice"
                    type="button"
                    :aria-pressed="answer === choice"
                    :data-testid="`demo-${choice}`"
                    @click="answer = choice"
                  >{{ $t(`home.demo.answers.${choice}`) }}</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div id="demo-organiser" class="side">
          <h3>{{ $t('home.demo.asOrganiser') }}</h3>
          <OrganiserTools :start="route?.query?.demo === 'seating' ? 'tables' : 'guests'">
            <p class="count" role="status" aria-live="polite" data-testid="demo-count">
              <b>{{ confirmed }}</b> {{ $t('home.demo.confirmed') }}
            </p>
            <div class="grow">
              <div class="r" :class="{ fresh: answer }" data-testid="demo-ana">
                <span class="av">А</span>
                <div>
                  <b>{{ $t('home.demo.ana') }}{{ answer === 'withGuest' ? ' +1' : '' }}</b>
                  <small>{{ answer ? $t('home.demo.justNow') : $t('home.demo.thatIsYou') }}</small>
                </div>
                <span class="chip" :class="answer ? (answer === 'no' ? 'no' : 'ok') : 'wait'">{{ $t(`guestStatus.${answer ? (answer === 'no' ? 'DECLINED' : 'CONFIRMED') : 'INVITED'}`) }}</span>
              </div>
              <div v-for="guest in GUESTS" :key="guest.key" class="r">
                <span class="av">{{ $t(`home.planner.guests.names.${guest.key}`)[0] }}</span>
                <div>
                  <b>{{ $t(`home.planner.guests.names.${guest.key}`) }}</b>
                  <small>{{ $t(`home.planner.guests.rows.${guest.key}`) }}</small>
                </div>
                <span class="chip" :class="guest.chip">{{ $t(`guestStatus.${guest.status}`) }}</span>
              </div>
            </div>
            <button v-if="opened" type="button" class="again" data-testid="demo-restart" @click="restart">{{ $t('home.demo.restart') }}</button>
          </OrganiserTools>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import OrganiserTools from '@/components/landingPage/OrganiserTools.vue'
import { formatWeddingDateFull } from '@/utils/date'

/**
 * Answer as a guest, see it as the organiser. Nothing is sent anywhere. One
 * guest with one answer: pressing again changes it, never adds another.
 */
const CHOICES = ['yes', 'withGuest', 'no']
const PEOPLE = { yes: 1, withGuest: 2, no: 0 }
const CONFIRMED_BEFORE = 12
const GUESTS = [
  { key: 'airport', status: 'CONFIRMED', chip: 'ok' },
  { key: 'withChild', status: 'INVITED', chip: 'wait' },
  { key: 'watchingOnline', status: 'DECLINED', chip: 'no' },
]

const props = defineProps({ occasion: { type: String, default: 'WEDDING' } })
/** `?demo=seating`, from the seating guide, opens the tables; the invitation can stay closed. */
const route = useRoute()
const { t, locale } = useI18n()
const text = (key) => t(`home.examples.${props.occasion}.demo.${key}`)
const opened = ref(false)
const answer = ref('')
const names = ref(null)
const confirmed = computed(() => CONFIRMED_BEFORE + (PEOPLE[answer.value] || 0))

/** The date and the days left are one value: a Saturday about three months away. */
const DAY_MS = 86400000
const today = new Date(new Date().setHours(12, 0, 0, 0))
const eventDay = new Date(today)
eventDay.setDate(today.getDate() + 90)
eventDay.setDate(eventDay.getDate() + ((6 - eventDay.getDay() + 7) % 7))
const daysLeft = Math.round((eventDay - today) / DAY_MS)
const dateText = computed(() => `${formatWeddingDateFull(eventDay, locale.value)}, 18:00`)

async function open() {
  opened.value = true
  await nextTick()
  names.value?.focus({ preventScroll: true })
}
function restart() {
  opened.value = false
  answer.value = ''
}
watch(() => props.occasion, restart)
</script>

<style scoped>
.guest-demo {scroll-margin-top:72px}
.sides {display:grid;grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:clamp(28px,5vw,72px);align-items:start}
h3 {font-family:var(--ui);font-size:18px;font-weight:600;letter-spacing:0;margin-bottom:16px}

.side {min-width:0;scroll-margin-top:84px}
.phone {width:min(300px,100%);margin-inline:auto}
.names:focus {outline:none}
.ivy-site .screen.envelope .opened {justify-content:flex-start;padding:52px 20px 20px;overflow-y:auto}
.ivy-site .screen.envelope .opened .names {font-size:32px;margin:12px 0 8px}
.ivy-site .screen.envelope .opened .kicker,
.ivy-site .screen.envelope .opened .when {font-size:13px}
.left {margin-top:10px;font-size:13px;color:#4b5a52}
.left b {font-family:var(--display);font-weight:400;font-size:26px;color:#1e3d30}
.ask {margin-top:14px;font-weight:600;font-size:16px}
.answers {position:relative;width:100%;display:grid;gap:8px;margin-top:10px}
.answers button {min-height:44px;padding:6px 10px;border:1.5px solid #c9d3c7;border-radius:12px;background:#fff;color:#1e3d30;font-size:15px;font-weight:600}
.answers button[aria-pressed='true'] {background:#1e3d30;border-color:#1e3d30;color:#fff}
.count {margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid var(--line);font-size:16px;color:var(--ink-2)}
.count b {margin-right:4px;font-family:var(--display);font-weight:500;font-size:40px;line-height:1;color:var(--ink)}
.r.fresh {background:var(--mist-2)}
.again {margin-top:14px;min-height:44px;padding:0;border:0;background:none;font-size:15px;font-weight:600;color:var(--ivy);text-decoration:underline;text-underline-offset:3px}

@media (max-width:760px) {
  .sides {grid-template-columns:minmax(0,1fr)}
  .ivy-site .grow .r {gap:10px;padding-inline:2px}
}
</style>
