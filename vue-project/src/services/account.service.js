import { api } from '@/services/api'

const unwrap = (response) => response?.data ?? response ?? null

/** The signed-in person's own account (TD-04). The server reads who that is from the token. */
export const accountService = {
  get() {
    return api.get('/account').then(unwrap)
  },

  update({ firstName, lastName, language }) {
    return api.put('/account', { firstName, lastName, language }).then(unwrap)
  },

  /** What deleting would take, and whether it is allowed. Deletes nothing. */
  deletionPreview() {
    return api.get('/account/deletion').then(unwrap)
  },

  delete(email) {
    return api.post('/account/deletion', { email })
  },
}
