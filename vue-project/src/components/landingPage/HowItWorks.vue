<template>
  <section class="steps how" id="how" aria-labelledby="steps-title">
    <div class="wrap">
      <h2 id="steps-title">{{ $t('home.howItWorks.title') }}</h2>
      <ol>
        <li v-for="step in ['chooseDesign', 'addDetails', 'shareLink']" :key="step">
          <h3>{{ $t(`home.howItWorks.steps.${step}.title`) }}</h3>
          <p>{{ $t(`home.howItWorks.steps.${step}.description`) }}</p>
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.how {padding:clamp(48px,6vw,72px) 0;scroll-margin-top:72px}
h2 {font-size:clamp(28px,3vw,38px)}
ol {list-style:none;counter-reset:step;margin:28px 0 0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px}
li {position:relative;padding-left:52px}
li::before {counter-increment:step;content:counter(step);position:absolute;left:0;top:0;width:36px;height:36px;display:grid;place-items:center;border:1.5px solid var(--ivy);border-radius:50%;font-weight:600;color:var(--ivy)}
h3 {font-family:var(--ui);font-size:18px;font-weight:600;letter-spacing:0;padding-top:6px}
p {margin-top:6px;font-size:16px;color:var(--ink-2)}
@media (max-width:760px) {
  ol {grid-template-columns:1fr;gap:20px;margin-top:22px}
}
</style>
