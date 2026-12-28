import { useI18n } from 'vue-i18n'

/** A design's name in the language on screen, or null for an id that names no design. */
export function useDesignName() {
  const { t, te } = useI18n()
  return (id) => {
    if (!/^[a-z0-9-]+$/i.test(String(id || ''))) return null
    const key = `onboarding.invitations.card.names.${id}`
    return te(key) ? t(key) : null
  }
}
