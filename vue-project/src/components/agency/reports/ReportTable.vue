<template>
  <section class="card report-table">
    <h3>{{ title }}</h3>
    <div class="scroll" tabindex="0" role="region" :aria-label="title">
      <table class="tbl">
        <thead><tr><th scope="col">{{ first }}</th><th v-for="one in columns" :key="one.key" scope="col" class="num">{{ one.label }}</th><th></th></tr></thead>
        <tbody>
          <template v-for="line in lines" :key="line.key">
            <tr :class="{ total: line.total }">
              <th scope="row">{{ line.name }}<small v-for="note in line.notes" :key="note">{{ note }}</small></th>
              <td v-for="one in columns" :key="one.key" class="num">{{ line.cells[one.key] ?? '—' }}</td>
              <td class="more">
                <button v-if="line.items.length" type="button" class="btn btn-ghost btn-sm" :aria-expanded="open === line.key" @click="open = open === line.key ? null : line.key">
                  {{ t(open === line.key ? 'agencyFigures.hide' : 'agencyFigures.show') }}<span class="sr-only"> {{ line.name }}</span>
                </button>
              </td>
            </tr>
            <tr v-if="open === line.key" class="items">
              <td :colspan="columns.length + 2">
                <ul>
                  <li v-for="item in line.items" :key="item.key">
                    <RouterLink v-if="item.to" :to="item.to">{{ item.text }}</RouterLink><b v-else>{{ item.text }}</b>
                    <small>{{ item.note }}</small>
                  </li>
                </ul>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup>
/** Lines of a report, each opening the very items it was counted from (AG-119). */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

/** `lines`: {key, name, notes?, total?, cells: {column: text}, items: [{key, text, note, to?}]}; a missing cell is a dash, not a zero. */
defineProps({
  title: { type: String, required: true },
  first: { type: String, required: true },
  columns: { type: Array, required: true },
  lines: { type: Array, required: true },
})
const { t } = useI18n()
const open = ref(null)
</script>

<style scoped>
.report-table {
  margin-bottom: 18px;
}

.scroll {
  overflow-x: auto;
}

.num {
  text-align: right;
  white-space: nowrap;
}

tbody th {
  color: var(--ink);
  font-size: 14px;
}

tbody th small,
.items small {
  display: block;
  color: var(--ink-3);
  font-size: 12.5px;
  font-weight: 400;
}

.total th,
.total td {
  background: var(--mist-2);
  font-weight: 700;
}

.more {
  text-align: right;
}

.items ul {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
