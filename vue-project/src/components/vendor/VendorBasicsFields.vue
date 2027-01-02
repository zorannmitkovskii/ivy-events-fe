<template>
  <div class="vendor-basics">
    <AuthInput v-model="basics.name" :label="t('vendorJoin.businessName')" autocomplete="organization" required
               :invalid="!!problems.name" :described-by="problems.name ? 'vendor-name-error' : ''">
      <template #icon>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 21h18" /><path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16" /><path d="M15 9h2a2 2 0 0 1 2 2v10" /><path d="M9 7h2M9 11h2M9 15h2" />
        </svg>
      </template>
    </AuthInput>

    <FieldError id="vendor-name-error" :text="problems.name && t(problems.name)" />

    <label class="select-field">
      <span>{{ t('vendorJoin.type') }}</span>
      <select v-model="basics.type" data-testid="vendor-type" aria-required="true" :aria-invalid="problems.type ? 'true' : null" :aria-describedby="problems.type ? 'vendor-type-error' : null">
        <option value="" disabled>{{ t('vendorJoin.choose') }}</option>
        <option v-for="type in sortedTypes" :key="type.code" :value="type.code">{{ type.label }}</option>
      </select>
    </label>
    <FieldError id="vendor-type-error" :text="problems.type && t(problems.type)" />

    <AuthInput v-model="basics.city" :label="t('vendorJoin.city')" autocomplete="address-level2" required
               :invalid="!!problems.city" :described-by="problems.city ? 'vendor-city-error' : ''">
      <template #icon>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" />
        </svg>
      </template>
    </AuthInput>
    <FieldError id="vendor-city-error" :text="problems.city && t(problems.city)" />
    <AuthInput v-model="basics.phone" :label="t('vendorJoin.phone')" type="tel" autocomplete="tel" required
               :invalid="badPhone" described-by="vendor-phone-help" @focusout="left = true">
      <template #icon>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" />
        </svg>
      </template>
    </AuthInput>
    <p id="vendor-phone-help" :class="{ bad: badPhone }" :role="badPhone ? 'alert' : undefined">
      {{ t(problems.phone || (badPhone ? 'vendorJoin.badPhone' : 'vendorJoin.phoneHelp')) }}
    </p>
    <p class="known" data-testid="vendor-basics-public">{{ t('vendorJoin.whatIsPublic') }}</p>
  </div>
</template>

<script setup>
/**
 * What a vendor says about the business before there is a profile. The same
 * four fields at signup and on "Become a vendor".
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AuthInput from '@/components/auth/AuthInput.vue'
import FieldError from '@/components/auth/FieldError.vue'
import { useVendorTypes } from '@/composables/usePublicCatalog'
import { isPhone, vendorBasicsProblems } from '@/services/vendorOnboarding.service'

/** { name, type, city, phone }, edited in place. */
const basics = defineModel({ type: Object, required: true })

/** Pressed on without everything filled in: every field says what it still needs. */
const props = defineProps({ checked: { type: Boolean, default: false } })
const problems = computed(() => (props.checked ? vendorBasicsProblems(basics.value) : {}))

const { t, locale } = useI18n()
/** Said under the field, once they have left it. */
const left = ref(false)
const badPhone = computed(() => Boolean(problems.value.phone) || (left.value && Boolean(basics.value.phone?.trim()) && !isPhone(basics.value.phone)))
const { codes, load } = useVendorTypes()
load()

const readable = (code) => code.toLowerCase().replace(/_/g, ' ')
const sortedTypes = computed(() => codes.value
  .map((code) => ({ code, label: t(`vendorType.${code}`, readable(code)) }))
  .sort((a, b) => (a.code === 'OTHER') - (b.code === 'OTHER') || a.label.localeCompare(b.label, locale.value)))
</script>

<style scoped>
.vendor-basics {
  display: grid;
  gap: inherit;
}

.select-field {
  display: grid;
  gap: 6px;
  font-family: var(--font-ui);
  font-size: 14.5px;
  font-weight: 600;
  color: var(--ink-2);
}

.select-field select {
  width: 100%;
  min-height: 50px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  padding: 0 14px;
  font-family: var(--font-ui);
  font-size: 16px;
  font-weight: 400;
  color: var(--ink-1, #1f2a24);
  background: var(--surface, #fff);
}
#vendor-phone-help, .known { margin: -6px 0 0; color: var(--ink-3, #5d6b63); font-size: 13px; }
#vendor-phone-help.bad { color: var(--rose-ink, #9b2c2c); }
.known { margin: 0; }
</style>
