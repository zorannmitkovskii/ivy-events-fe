<template>
  <BaseModal :open="open" :title="$t('editEntry.title')" @close="emit('close')">
    <div class="entry-modal">
      <!-- Type selector -->
      <label class="field-label" :for="ids.type">{{ $t('editEntry.type') }}</label>
      <select :id="ids.type" v-model="selectedType" class="field-select">
        <option v-for="(info, key) in ENTRY_TYPES" :key="key" :value="key">
          {{ info.label }}
        </option>
      </select>

      <!-- Design selector -->
      <p :id="ids.design" class="field-label">{{ $t('editEntry.design') }}</p>
      <template v-for="(group, gi) in designGroups" :key="gi">
        <p v-if="group.label" :id="ids.design + '-' + gi" class="group-label">{{ group.label }}</p>
        <!-- INV-503: the chosen design is pressed and ticked, not only outlined -->
        <div class="design-grid" role="group" :aria-labelledby="group.label ? ids.design + ' ' + ids.design + '-' + gi : ids.design">
          <button
            v-for="d in group.items"
            :key="d.key"
            type="button"
            class="design-card"
            :class="{ 'design-card--active': selectedDesign === d.key }"
            :aria-pressed="selectedDesign === d.key ? 'true' : 'false'"
            @click="selectedDesign = d.key"
          >
            <span v-if="selectedDesign === d.key" aria-hidden="true">✓ </span>{{ d.label }}
          </button>
        </div>
      </template>
    </div>

    <template v-if="!liveEdit" #footer>
      <ButtonMain variant="outline" type="button" @click="emit('close')">
        {{ $t('common.cancel') }}
      </ButtonMain>
      <ButtonMain variant="main" type="button" @click="onSave">
        {{ $t('common.save') }}
      </ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
import { ref, computed, watch, useId } from 'vue';
import BaseModal from '@/components/ui/BaseModal.vue';
import ButtonMain from '@/components/generic/ButtonMain.vue';

const entryUid = useId();
const ids = { type: `${entryUid}-type`, design: `${entryUid}-design` };

const ENTRY_TYPES = {
  envelop: {
    label: 'Envelope',
    designs: [
      { key: 'blue-red-seal', label: 'Blue / Red Seal' },
      { key: 'white-blue-seal', label: 'White / Blue Seal' },
      { key: 'white-gold-seal', label: 'White / Gold Seal' },
      { key: 'red-blue-seal', label: 'Red / Blue Seal' },
      { key: 'blue-blue-seal', label: 'Blue / Blue Seal' },
    ],
  },
  heart: {
    label: 'Heart',
    designs: [
      { key: 'bloom', label: 'Bloom' },
      { key: 'pulse', label: 'Pulse' },
    ],
  },
  gallery: {
    label: 'Gallery',
    designs: [
      { key: 'collage', label: 'Collage' },
      { key: 'polaroid', label: 'Polaroid' },
    ],
  },
  wax: {
    label: 'Wax Seal',
    designs: [
      { key: 'seal', label: 'Seal' },
      { key: 'melt', label: 'Melt' },
    ],
  },
  door: {
    label: 'Door & Curtain',
    designs: [
      { key: 'baroque-doors', label: 'Golden Baroque Doors' },
      { key: 'rustic-doors', label: 'Rustic Wooden Doors' },
      { key: 'white-doors', label: 'White Wooden Doors' },
      { key: 'french-doors', label: 'French Double Doors' },
      { key: 'red-curtain', label: 'Red Velvet Curtains' },
      { key: 'red-curtain-dark', label: 'Red Velvet Curtains (Dark)' },
    ],
  },
};

const props = defineProps({
  open: { type: Boolean, default: false },
  currentType: { type: String, default: 'envelop' },
  currentDesign: { type: String, default: 'classic' },
  liveEdit: { type: Boolean, default: false },
});

const emit = defineEmits(['close', 'save', 'change']);

const selectedType = ref(props.currentType);
const selectedDesign = ref(props.currentDesign);

const currentDesigns = computed(() => {
  return ENTRY_TYPES[selectedType.value]?.designs || [];
});

// Group designs by their `group` field (if present), else single group
const designGroups = computed(() => {
  const designs = currentDesigns.value;
  if (!designs.some((d) => d.group)) {
    return [{ label: '', items: designs }];
  }
  const groups = [];
  let current = null;
  for (const d of designs) {
    if (!current || current.label !== (d.group || '')) {
      current = { label: d.group || '', items: [] };
      groups.push(current);
    }
    current.items.push(d);
  }
  return groups;
});

// Reset design when type changes (pick first available) — not when the
// invitation's own type is shown again (INV-801: undo / redo from outside).
watch(selectedType, (newType, oldType) => {
  if (newType !== oldType && newType !== props.currentType) {
    const designs = ENTRY_TYPES[newType]?.designs;
    if (designs?.length) {
      selectedDesign.value = designs[0].key;
    }
  }
});

// Sync with props when modal opens
watch(() => props.open, (v) => {
  if (v) {
    selectedType.value = props.currentType;
    selectedDesign.value = props.currentDesign;
  }
}, { immediate: true });

// INV-801: the opening changed from outside while open (undo / redo).
watch(() => [props.currentType, props.currentDesign], ([type, design]) => {
  selectedType.value = type;
  selectedDesign.value = design;
});

// Emit change in live-edit mode — only a choice that differs from what the
// invitation has (an update from outside is not a new change).
watch([selectedType, selectedDesign], () => {
  if (props.liveEdit && (selectedType.value !== props.currentType || selectedDesign.value !== props.currentDesign)) {
    emit('change', { type: selectedType.value, design: selectedDesign.value });
  }
});

function onSave() {
  emit('save', { type: selectedType.value, design: selectedDesign.value });
}
</script>

<style scoped>
.entry-modal {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.field-label {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-2);
}

.field-select {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--line-2);
  border-radius: 8px;
  font-size: 14px;
  color: var(--ink);
  background: #fff;
  outline: none;
  transition: border-color 0.2s;
}

.field-select:focus {
  border-color: var(--brand-main, var(--ink-3));
}

.group-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-3);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin: 8px 0 4px;
}

.design-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.design-card {
  padding: 14px 12px;
  border: 2px solid var(--line);
  border-radius: 10px;
  background: #fff;
  font-size: 14px;
  font-weight: 500;
  color: var(--ink-2);
  cursor: pointer;
  text-align: center;
  transition: border-color 0.2s, background 0.2s;
}

.design-card:hover {
  border-color: var(--ink-4);
}

.design-card--active {
  border-color: var(--brand-main, var(--ink-2));
  background: var(--sunken);
  font-weight: 600;
}
</style>
