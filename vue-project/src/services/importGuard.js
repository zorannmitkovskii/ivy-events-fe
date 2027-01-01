import { decodeJwtPayload } from '@/services/jwt'

/**
 * A file is shown before it is written, and in between another tab may sign in
 * for another agency (AST-01). The preview belongs to who read it.
 */
const NOTE = 'import_interrupted'

/** Who is signed in, and for which agency. */
export function importOwner() {
  try {
    const claims = decodeJwtPayload(localStorage.getItem('access_token'))
    return `${claims?.sub ?? ''}|${claims?.orgId ?? ''}`
  } catch {
    return '|'
  }
}

let owner = null

/** A preview is on the screen; null when it is not any more. */
export function holdPreview(who) {
  owner = who
}

/** The page is about to start over for another account: whoever was importing is told why, once. */
export function interruptImport() {
  if (owner === null) return
  owner = null
  try { sessionStorage.setItem(NOTE, '1') } catch { /* no storage: only the words are lost */ }
}

/** @returns whether an import was cut off just now */
export function wasImportInterrupted() {
  try {
    const was = sessionStorage.getItem(NOTE) === '1'
    sessionStorage.removeItem(NOTE)
    return was
  } catch {
    return false
  }
}
