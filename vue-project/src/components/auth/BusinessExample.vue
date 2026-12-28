<template>
  <!-- What a business gets, drawn: a public profile or a list of client events.
       An illustration, and marked as an example. -->
  <div class="example" :class="role">
    <small>{{ $t('auth.signup.example') }}</small>
    <template v-if="role === 'vendor'">
      <div class="head">
        <span class="logo" aria-hidden="true">★</span>
        <div>
          <strong>{{ $t('auth.signup.vendor.exampleName') }}</strong>
          <span>{{ $t('auth.signup.vendor.exampleMeta') }}</span>
        </div>
      </div>
      <p>{{ $t('auth.signup.vendor.exampleText') }}</p>
      <span class="action">{{ $t('auth.signup.vendor.exampleCta') }}</span>
    </template>
    <template v-else>
      <strong>{{ $t('auth.signup.agency.exampleName') }}</strong>
      <ul>
        <li v-for="n in 3" :key="n">{{ $t(`auth.signup.agency.example${n}`) }}</li>
      </ul>
    </template>
  </div>
</template>

<script setup>
defineProps({
  /** `vendor` or `agency` */
  role: { type: String, required: true },
})
</script>

<style scoped>
/* A sheet of paper in both themes, like the invitation it stands in for. */
.example {
  display: grid;
  gap: 12px;
  width: 100%;
  max-width: 340px;
  padding: 20px;
  border: 1px solid #d5ddd3;
  border-radius: 14px;
  background: #fffcf4;
  color: #1e3d30;
  font-size: 15px;
  text-align: left;
}

.example small {
  font-size: 13px;
  color: #56645c;
}

.example strong {
  font-family: var(--display);
  font-size: 20px;
  font-weight: 400;
  line-height: 1.2;
}

.head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.head div {
  display: grid;
}

.logo {
  display: grid;
  flex: none;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: #e4ede2;
}

.example p,
.example ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.example li {
  padding: 10px 0;
  border-top: 1px solid #d5ddd3;
}

.action {
  justify-self: start;
  padding: 8px 16px;
  border-radius: 999px;
  background: #1e3d30;
  color: #fff;
  font-weight: 600;
}
</style>
