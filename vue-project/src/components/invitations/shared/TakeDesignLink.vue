<template>
  <router-link v-slot="{ href, navigate }" custom :to="to">
    <a v-bind="$attrs" :href="href" @click="onClick($event, navigate)"><slot /></a>
  </router-link>
  <DraftInTheWayDialog
    v-if="found"
    :draft="found.draft"
    :same-event="found.sameEvent"
    :design="design"
    @cancel="found = null"
    @resume="resume"
    @take="take"
  />
</template>

<script setup>
import { computed, defineAsyncComponent, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { draftInTheWay, resumeDraftRoute, takeDesign, takeDesignRoute } from '@/utils/takeDesign'

/**
 * "Edit this invitation" (FD-06a §3): opens the editor with a design as a new
 * invitation. Somebody with another invitation begun on this device is asked
 * first, so nothing of theirs is replaced by a click on an example.
 */
defineOptions({ inheritAttrs: false })

const DraftInTheWayDialog = defineAsyncComponent(() => import('@/components/invitations/shared/DraftInTheWayDialog.vue'))

const props = defineProps({ design: { type: String, required: true } })

const route = useRoute()
const router = useRouter()

const to = computed(() => takeDesignRoute(props.design, route.params.lang))
const found = shallowRef(null)

function onClick(event, navigate) {
  found.value = draftInTheWay(props.design)
  if (found.value) {
    event.preventDefault()
    return
  }
  takeDesign(props.design)
  navigate(event)
}

function resume() {
  const { draft } = found.value
  found.value = null
  router.push(resumeDraftRoute(draft, route.params.lang))
}

function take() {
  const { sameEvent } = found.value
  found.value = null
  takeDesign(props.design, { replace: !sameEvent })
  router.push(to.value)
}
</script>
