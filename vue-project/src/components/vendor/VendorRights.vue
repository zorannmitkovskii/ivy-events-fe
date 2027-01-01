<template>
  <section class="card" data-testid="vendor-rights">
    <h3>{{ t('vendorRights.title') }}</h3>
    <p class="lede">{{ t('vendorRights.same') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <ul v-if="rights.length" class="lines">
      <li v-for="one in rights" :key="one.what" class="line">
        <span>{{ t(`vendorRights.what.${one.what}`) }}</span>
        <span class="amount">{{ standing(one) }}<small v-if="over(one)">{{ t('vendorRights.over') }}</small></span>
      </li>
    </ul>
    <p class="note">{{ t('vendorRights.apart') }}</p>
  </section>
</template>

<script setup>
/** What the vendor has on Ivy and how much of it is used; paying changes none of it (VD-73). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { unwrapPlan, vendorPlanService } from '@/services/vendorPlan.service'
import { getErrorMessage } from '@/services/apiError'

const { t } = useI18n()
const rights = ref([])
const error = ref('')

onMounted(async () => {
  try {
    rights.value = unwrapPlan(await vendorPlanService.rights()) ?? []
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
})

const over = (one) => one.limit != null && one.used != null && one.used > one.limit
function standing({ used, limit }) {
  const now = used ?? t('vendorRights.unknown')
  return limit == null ? t('vendorRights.free', { used: now }) : t('vendorRights.of', { used: now, limit })
}
</script>

<style scoped src="../agency/agency-panels.css"></style>
<style scoped>
.lines { list-style: none; margin: 12px 0; padding: 0; }
.line { border-top: 1px solid var(--line); display: flex; flex-wrap: wrap; gap: 4px 12px; justify-content: space-between; padding: 9px 0; }
.amount { font-variant-numeric: tabular-nums; }
.amount small { color: var(--muted); display: block; }
.lede, .note { color: var(--muted); font-size: 13.5px; margin: 4px 0 0; }
</style>
