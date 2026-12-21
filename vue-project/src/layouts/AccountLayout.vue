<template>
  <component :is="frame" />
</template>

<script setup>
import { hasRole } from '@/services/auth.service'
import DashboardLayout from '@/layouts/DashboardLayout.vue'
import AgencyLayout from '@/layouts/AgencyLayout.vue'
import VendorDashboardLayout from '@/layouts/VendorDashboardLayout.vue'
import AdminDashboardLayout from '@/layouts/AdminDashboardLayout.vue'

/**
 * One account page, inside whichever dashboard the person came from: the
 * sidebar around it is the one they already know.
 */
function frameFor() {
  if (hasRole('ADMIN')) return AdminDashboardLayout
  if (hasRole('AGENCY') || hasRole('AGENCY_MEMBER')) return AgencyLayout
  if (hasRole('VENDOR') || hasRole('VENDOR_MEMBER')) return VendorDashboardLayout
  return DashboardLayout
}

const frame = frameFor()
</script>
