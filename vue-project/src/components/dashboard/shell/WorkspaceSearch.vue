<template>
  <div ref="root" class="wsearch" :class="{ 'wsearch-out': out }">
    <!-- On a phone the header has no room for the field; the button brings it out under it. -->
    <button type="button" class="icon-btn wsearch-toggle" :aria-label="placeholder || t('workspaceSearch.label')" :aria-expanded="out ? 'true' : 'false'" @click="toggle">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <circle cx="11" cy="11" r="6" />
        <path d="m20 20-4.5-4.5" />
      </svg>
    </button>
    <!-- The design's `.search` pill, with a real field in it. -->
    <div class="search">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <circle cx="11" cy="11" r="6" />
        <path d="m20 20-4.5-4.5" />
      </svg>
      <input
        ref="field"
        v-model="query"
        class="wsearch-input"
        type="search"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-label="placeholder || t('workspaceSearch.label')"
        :aria-expanded="open ? 'true' : 'false'"
        :aria-controls="listId"
        :aria-activedescendant="activeId"
        :placeholder="placeholder || t('workspaceSearch.label')"
        @keydown="onKeydown"
        @focus="reopen"
      />
    </div>

    <div v-if="open" :id="listId" class="wsearch-panel" role="listbox" :aria-label="t('workspaceSearch.results')">
      <p v-if="loading && !hits.length" class="wsearch-note">{{ t('common.loading') }}</p>
      <p v-else-if="failed" class="wsearch-note" role="alert">
        {{ t('workspaceSearch.failed') }}
        <button type="button" class="wsearch-retry" @click="run(query.trim())">{{ t('workspaceSearch.retry') }}</button>
      </p>
      <p v-else-if="!hits.length" class="wsearch-note">{{ t('workspaceSearch.noResults') }}</p>

      <template v-for="group in groups" :key="group.kind">
        <div role="group" :aria-labelledby="`${listId}-${group.kind}`">
          <p :id="`${listId}-${group.kind}`" class="wsearch-kind">{{ group.kind === RECENT ? t('workspaceSearch.recent') : t(`workspaceSearch.kinds.${group.kind}`) }}</p>
          <div
            v-for="entry in group.entries"
            :id="optionId(entry.index)"
            :key="entry.hit.id"
            class="wsearch-option"
            :class="{ 'wsearch-active': entry.index === active }"
            role="option"
            :aria-selected="entry.index === active ? 'true' : 'false'"
            @mousedown.prevent="choose(entry.hit)"
            @mousemove="active = entry.index"
          >
            <span class="wsearch-title">{{ entry.hit.title }}</span>
            <small v-if="about(entry.hit, group.kind)" class="wsearch-sub">{{ about(entry.hit, group.kind) }}</small>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * The console top-bar search: a combobox over whatever the workspace searches.
 *
 * <p>It knows nothing about agencies or vendors. The layout hands it the call
 * to make and decides where a chosen hit leads, so one component serves both
 * consoles and the routing rules live next to the routes.
 *
 * <p>With nothing typed it offers what was opened before, when the layout has
 * that (`recent`), asked for anew each time.
 *
 * @param search q → Promise of hits `{kind, id, title, subtitle, eventId?}`
 * @emits select the chosen hit
 */
const props = defineProps({
  search: { type: Function, required: true },
  placeholder: { type: String, default: '' },
  /** () → Promise of hits opened before */
  recent: { type: Function, default: null },
})

const emit = defineEmits(['select'])

/** Matches the server: one letter matches every row, so it is not sent. */
const MIN_QUERY = 2
const DEBOUNCE_MS = 250
/** The order kinds are grouped in — what someone is most likely looking for first. */
const KIND_ORDER = ['EVENT', 'TASK', 'LEAD', 'MEMBER', 'INQUIRY', 'BOOKING', 'PACKAGE']

const RECENT = 'RECENT'

const { t } = useI18n()

const root = ref(null)
const field = ref(null)
const out = ref(false)
const failed = ref(false)
/** The list on screen is the recent one, not an answer to what is typed. */
const recalling = ref(false)
const query = ref('')
const hits = ref([])
const loading = ref(false)
const open = ref(false)
const active = ref(-1)
const listId = `wsearch-${Math.random().toString(36).slice(2, 9)}`

let timer = null
/** Only the latest request may fill the list; an older, slower one is dropped. */
let latest = 0

/** Hits grouped by kind, each carrying its position in the flat keyboard order. */
const groups = computed(() => {
  if (recalling.value) {
    return hits.value.length ? [{ kind: RECENT, entries: hits.value.map((hit, index) => ({ hit, index })) }] : []
  }
  let index = 0
  return KIND_ORDER
    .map((kind) => ({ kind, entries: hits.value.filter((hit) => hit.kind === kind) }))
    .filter((group) => group.entries.length)
    .map((group) => ({ kind: group.kind, entries: group.entries.map((hit) => ({ hit, index: index++ })) }))
})

const ordered = computed(() => groups.value.flatMap((group) => group.entries.map((entry) => entry.hit)))

const activeId = computed(() => (open.value && active.value >= 0 ? optionId(active.value) : undefined))

function optionId(index) {
  return `${listId}-opt-${index}`
}

/** The second line: where a client stands in words, and the kind where kinds are mixed. */
function about(hit, group) {
  return [
    group === RECENT && t(`workspaceSearch.one.${hit.kind}`),
    hit.subtitle,
    hit.kind === 'LEAD' && hit.status && t(`crm.stage${hit.status}`),
  ].filter(Boolean).join(' · ')
}

async function run(q) {
  const ticket = ++latest
  loading.value = true
  failed.value = false
  try {
    const found = await props.search(q)
    if (ticket !== latest) return
    recalling.value = false
    hits.value = Array.isArray(found) ? found : []
  } catch {
    if (ticket === latest) {
      recalling.value = false
      hits.value = []
      failed.value = true
    }
  } finally {
    if (ticket === latest) {
      loading.value = false
      active.value = hits.value.length ? 0 : -1
    }
  }
}

/** Opened only when there is something in it; the memory is a help, not an answer. */
async function recall() {
  if (!props.recent) return
  const ticket = ++latest
  const found = await props.recent().catch(() => [])
  if (ticket !== latest || !found.length) return
  hits.value = found
  recalling.value = true
  active.value = -1
  open.value = true
}

watch(query, (value) => {
  clearTimeout(timer)
  // What is on screen answers the previous letters: Enter waits for the new answer.
  active.value = -1
  failed.value = false
  const q = value.trim()
  if (q.length < MIN_QUERY) {
    latest++
    hits.value = []
    loading.value = false
    open.value = false
    if (!q && document.activeElement === field.value) recall()
    return
  }
  latest++
  loading.value = true
  if (recalling.value) hits.value = []
  recalling.value = false
  open.value = true
  timer = setTimeout(() => run(q), DEBOUNCE_MS)
})

function reopen() {
  if (query.value.trim().length >= MIN_QUERY) {
    if (!open.value && !hits.value.length) run(query.value.trim())
    open.value = true
  }
  else if (!query.value.trim() && !open.value) recall()
}

async function toggle() {
  out.value = !out.value
  if (!out.value) return close()
  await nextTick()
  field.value?.focus()
}

function close() {
  latest++
  loading.value = false
  open.value = false
  active.value = -1
}

function choose(hit) {
  emit('select', hit)
  field.value?.blur()
  query.value = ''
  out.value = false
  close()
}

function move(step) {
  const count = ordered.value.length
  if (!count) return
  active.value = active.value < 0 ? (step > 0 ? 0 : count - 1) : (active.value + step + count) % count
}

function onKeydown(event) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (!open.value) reopen()
    move(1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
  } else if (event.key === 'Enter') {
    const hit = ordered.value[active.value]
    if (open.value && hit) {
      event.preventDefault()
      choose(hit)
    }
  } else if (event.key === 'Escape') {
    if (open.value) close()
    else {
      query.value = ''
      out.value = false
    }
  }
}

function onClickOutside(event) {
  if (!root.value || root.value.contains(event.target)) return
  close()
  out.value = false
}

onMounted(() => document.addEventListener('click', onClickOutside))

onBeforeUnmount(() => {
  document.removeEventListener('click', onClickOutside)
  clearTimeout(timer)
})
</script>

<style scoped>
/* `.search` is the design's pill in `ivy/dash.css`; everything else is local
   and prefixed, because `.search`, `.empty` and friends are global there. */
.wsearch {
  position: relative;
}

.wsearch-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  background: transparent;
  color: var(--ink);
  font: inherit;
  outline: none;
}

.wsearch-input::placeholder {
  color: var(--ink-3);
}

/* The pill around it is the field; the site-wide input frame would draw a second one. */
.wsearch .search input.wsearch-input[type='search'][role='combobox'],
.wsearch .search input.wsearch-input[type='search'][role='combobox']:focus {
  border: 0;
  padding: 0;
  background: none;
  box-shadow: none;
}

.wsearch-input::-webkit-search-cancel-button {
  display: none;
}

.wsearch .search:focus-within {
  border-color: var(--ivy);
}

.wsearch-panel {
  position: absolute;
  z-index: 40;
  top: calc(100% + 8px);
  left: 0;
  width: max(100%, 340px);
  max-height: 420px;
  overflow-y: auto;
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  box-shadow: var(--shadow);
}

.wsearch-note {
  margin: 0;
  padding: 20px 12px;
  text-align: center;
  font-size: 14px;
  color: var(--ink-3);
}

.wsearch-retry {
  min-height: 44px;
  padding: 0 8px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.wsearch-toggle {
  display: none;
}

@media (max-width: 860px) {
  .wsearch {
    position: static;
  }

  .wsearch-toggle {
    display: grid;
  }

  .wsearch.wsearch-out .search {
    position: absolute;
    z-index: 41;
    top: calc(100% + 8px);
    right: 12px;
    left: 12px;
    display: flex;
    height: 48px;
  }

  .wsearch-input {
    font-size: 16px;
  }

  .wsearch-panel {
    top: calc(100% + 64px);
    right: 12px;
    left: 12px;
    width: auto;
    max-height: calc(100dvh - 150px);
  }
}

.wsearch-kind {
  margin: 8px 10px 4px;
  font-size: 11.5px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-3);
}

.wsearch-option {
  display: grid;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 10px;
  cursor: pointer;
}

.wsearch-option.wsearch-active {
  background: var(--mist);
}

.wsearch-title {
  font-size: 14.5px;
  color: var(--ink);
}

.wsearch-sub {
  font-size: 12.5px;
  color: var(--ink-3);
}
</style>
