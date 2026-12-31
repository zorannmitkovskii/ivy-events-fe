import { describe, expect, it } from 'vitest'
import { api } from '@/services/api'

/** A service calling a request that `api` does not have fails only when somebody presses the button. */
const sources = import.meta.glob('../**/*.{js,vue}', { query: '?raw', import: 'default', eager: true })

describe('requests', () => {
  it('uses only the ones the shared helper has', () => {
    const missing = []
    for (const [path, source] of Object.entries(sources)) {
      if (path.includes('__tests__') || !/import (?:\w+, )?\{[^}]*\bapi\b(?! as)[^}]*\} from ['"][^'"]*services\/api['"]/.test(source)) continue
      for (const [, verb] of source.matchAll(/(?<![\w.])api\.(\w+)\(/g)) if (typeof api[verb] !== 'function') missing.push(`${path}: api.${verb}`)
    }
    expect(missing).toEqual([])
  })
})
