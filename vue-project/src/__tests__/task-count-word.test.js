import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import i18n from '@/i18n'
import TasksPanel from '@/components/dashboard/tables/TasksPanel.vue'

const tasks = (n) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, title: `T${i}`, status: 'PENDING', priority: 'MEDIUM', type: 'TASK' }))
const footer = (n, lang) => {
  i18n.global.locale.value = lang
  const w = mount(TasksPanel, { props: { tasks: tasks(n) }, global: { plugins: [i18n], stubs: { TaskRow: true, TasksTableRow: true } } })
  return w.find('.stat').text()
}

describe('the count under the task list', () => {
  it.each([
    ['mk', 1, '1 задача'], ['mk', 60, '60 задачи'],
    ['sq', 1, '1 detyrë'], ['sq', 60, '60 detyra'],
    ['en', 1, '1 task'], ['en', 60, '60 tasks'],
  ])('%s %i', (lang, n, text) => {
    expect(footer(n, lang)).toBe(text)
  })
})
