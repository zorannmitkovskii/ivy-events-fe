import { describe, expect, it } from 'vitest'
import { isLate, wholeColumn } from '@/utils/taskState'

describe('a late task (AG-62)', () => {
  const now = new Date('2027-01-10T10:00:00')
  it('is an open one whose time has passed', () => {
    expect(isLate({ dueDate: '2027-01-09T12:00:00', status: 'PENDING' }, now)).toBe(true)
    expect(isLate({ dueDate: '2027-01-11T12:00:00', status: 'PENDING' }, now)).toBe(false)
  })
  it('is never a closed one, nor one to catch up on', () => {
    expect(isLate({ dueDate: '2027-01-09T12:00:00', status: 'DONE' }, now)).toBe(false)
    expect(isLate({ dueDate: '2027-01-09T12:00:00', status: 'CANCELED' }, now)).toBe(false)
    expect(isLate({ dueDate: '2027-01-09T12:00:00', status: 'PENDING', catchUp: true }, now)).toBe(false)
  })
})

describe('a drop while a filter hides cards', () => {
  const column = [{ id: 'a', sortOrder: 1 }, { id: 'hidden', sortOrder: 2 }, { id: 'b', sortOrder: 3 }]
  it('leaves the hidden ones where they are', () => {
    expect(wholeColumn(column, ['b', 'a'])).toEqual(['b', 'hidden', 'a'])
  })
  it('takes in a card from another column', () => {
    expect(wholeColumn(column, ['a', 'new', 'b'])).toEqual(['a', 'hidden', 'new', 'b'])
  })
})
