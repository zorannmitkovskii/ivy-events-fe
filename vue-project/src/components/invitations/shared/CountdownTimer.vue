<template>
  <div class="countdown-timer" :style="wrapperVars">
    <p v-if="label && phase === 'upcoming'" class="countdown-label">{{ label }}</p>
    <!-- Once it starts, zeros read as broken; say what is happening instead:
         on the day itself it is today, after that it is over. -->
    <p v-if="phase === 'today'" class="countdown-passed" data-testid="countdown-today">{{ t('invitation.countdownToday') }}</p>
    <p v-else-if="phase === 'passed'" class="countdown-passed" data-testid="countdown-passed">{{ t('invitation.countdownPassed') }}</p>
    <div v-else class="countdown-units">
      <template v-for="(unit, idx) in displayUnits" :key="unit.label">
        <span v-if="idx > 0 && separator" class="countdown-sep">{{ separator }}</span>
        <div class="countdown-unit">
          <span class="countdown-value" :style="{ color: getColor(idx) }">{{ unit.value }}</span>
          <span class="countdown-unit-label">{{ unit.label }}</span>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const props = defineProps({
  targetDate: { type: String, required: true },
  label: { type: String, default: '' },
  showSeconds: { type: Boolean, default: false },
  colors: { type: Array, default: () => ['#333'] },
  headingFont: { type: String, default: 'inherit' },
  bodyFont: { type: String, default: 'inherit' },
  separator: { type: String, default: '' },
  separatorColor: { type: String, default: '#ccc' },
  labelColor: { type: String, default: '#777' },
  unitLabelColor: { type: String, default: '#999' },
  daysLabel: { type: String, default: '' },
  hoursLabel: { type: String, default: '' },
  minutesLabel: { type: String, default: '' },
  secondsLabel: { type: String, default: '' },
});

const countdown = reactive({ days: 0, hours: 0, mins: 0, secs: 0 });
// 'upcoming' (or no usable date), 'today' (started less than a day ago), 'passed'.
const phase = ref('upcoming');
const DAY_MS = 86400000;
let timer = null;

function update() {
  // No date, or one that does not parse, is not "over": keep the zeros rather
  // than claim it. (new Date(null) is 1970, so a missing one is checked first.)
  const target = props.targetDate ? new Date(props.targetDate) : null;
  const remaining = target ? target - new Date() : NaN;
  if (Number.isNaN(remaining) || remaining > 0) phase.value = 'upcoming';
  else if (remaining > -DAY_MS) phase.value = 'today';
  else phase.value = 'passed';
  const diff = Math.max(0, remaining || 0);
  countdown.days = Math.floor(diff / 86400000);
  countdown.hours = Math.floor((diff / 3600000) % 24);
  countdown.mins = Math.floor((diff / 60000) % 60);
  countdown.secs = Math.floor((diff / 1000) % 60);
}

const displayUnits = computed(() => {
  const units = [
    { value: countdown.days, label: props.daysLabel || t('invitation.days') },
    { value: countdown.hours, label: props.hoursLabel || t('invitation.hours') },
    { value: countdown.mins, label: props.minutesLabel || t('invitation.minutes') },
  ];
  if (props.showSeconds) {
    units.push({ value: countdown.secs, label: props.secondsLabel || t('invitation.seconds') });
  }
  return units;
});

function getColor(idx) {
  return props.colors[idx % props.colors.length];
}

const wrapperVars = computed(() => ({
  '--ct-heading-font': props.headingFont,
  '--ct-body-font': props.bodyFont,
  '--ct-sep-color': props.separatorColor,
  '--ct-label-color': props.labelColor,
  '--ct-unit-label-color': props.unitLabelColor,
}));

watch(() => props.targetDate, () => update(), { immediate: false });

onMounted(() => {
  update();
  timer = setInterval(update, props.showSeconds ? 1000 : 60000);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.countdown-timer {
  text-align: center;
}

.countdown-label {
  font-family: var(--ct-body-font);
  font-size: 18px;
  color: var(--ct-label-color);
  margin: 0 0 24px;
}

.countdown-units {
  display: flex;
  justify-content: center;
  align-items: flex-start;
  flex-wrap: wrap;
  /* Without a gap the letter-spaced labels ran into one word (ДЕНОВИЧАСОВИ…). */
  gap: 24px;
}

.countdown-passed {
  font-family: var(--ct-heading-font);
  font-size: 28px;
  color: var(--ct-label-color);
  margin: 0;
}

.countdown-unit {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 64px;
}

.countdown-value {
  font-family: var(--ct-heading-font);
  font-size: 48px;
  font-weight: 500;
  line-height: 1;
}

.countdown-unit-label {
  font-family: var(--ct-body-font);
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: var(--ct-unit-label-color);
  margin-top: 8px;
}

.countdown-sep {
  font-family: var(--ct-heading-font);
  font-size: 36px;
  font-weight: 300;
  color: var(--ct-sep-color);
  padding-top: 4px;
}

@container (max-width: 480px) {
  .countdown-value {
    font-size: 36px;
  }

  .countdown-sep {
    font-size: 28px;
  }

  .countdown-units {
    gap: 16px;
  }
}
</style>
