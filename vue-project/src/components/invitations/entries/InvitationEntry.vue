<template>
  <!-- Drawn only while it shows: the overlay covers the invitation otherwise, and
       shown again (editor to guest preview) it starts closed. -->
  <component
    :is="view.component"
    v-if="visible"
    :key="type"
    ref="innerRef"
    v-bind="{ ...$attrs, ...view.props }"
    :lang="lang"
    :content="content"
    :dear="dear"
    :colours="colours"
    :is-edit-mode="isEditMode"
    @tap="emit('tap')"
    @enter="emit('enter')"
    @fading="emit('fading')"
  >
    <template #edit-button>
      <div @click.stop>
        <SectionEditButton :visible="isEditMode" :label="editLabel" variant="dark" @click="emit('edit')" />
      </div>
    </template>
  </component>
</template>

<script setup>
/** The opening of an invitation built from components (config/entryCatalog.js). */
import { computed, defineAsyncComponent, ref } from 'vue';
import SectionEditButton from '@/components/invitations/shared/SectionEditButton.vue';
import { ENTRY_INTROS, normalizeEntry } from '@/config/entryCatalog.js';
import IntroEntry from './IntroEntry.vue';

defineOptions({ inheritAttrs: false });

const TypographyEntry = defineAsyncComponent(() => import('./TypographyEntry.vue'));
const CollageEntry = defineAsyncComponent(() => import('./gallery/CollageEntry.vue'));

const props = defineProps({
  type: { type: String, required: true },
  visible: { type: Boolean, default: true },
  lang: { type: String, default: 'mk' },
  content: { type: Object, required: true },
  dear: { type: String, default: '' },
  colours: { type: Object, required: true },
  photos: { type: Array, default: () => [] },
  tapLabel: { type: String, default: '' },
  isEditMode: { type: Boolean, default: false },
  editLabel: { type: String, default: '' },
});
const emit = defineEmits(['tap', 'enter', 'fading', 'edit']);

const innerRef = ref(null);

const view = computed(() => {
  const { type } = normalizeEntry({ type: props.type });
  if (type === 'gallery') return { component: CollageEntry, props: { photos: props.photos, tapLabel: props.tapLabel } };
  if (type === 'typography') return { component: TypographyEntry, props: { tapLabel: props.tapLabel } };
  return { component: IntroEntry, props: { intro: ENTRY_INTROS[type] || ENTRY_INTROS.envelope, title: props.tapLabel } };
});

defineExpose({ enterSite: () => innerRef.value?.enterSite() });
</script>
