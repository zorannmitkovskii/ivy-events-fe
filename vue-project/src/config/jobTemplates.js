const H = 60
const D = 24 * H

/**
 * Lists of work that come with Ivy (VD-53): `[line, anchor, minutes, proof]`; the words are `jobTasks.ready.<list>.<line>`.
 * A line keeps its name, so the same list put on a job twice adds nothing.
 */
const READY = {
  PHOTO: [['equipment', 'START', -D, 'NONE'], ['plan', 'START', -3 * D, 'NONE'], ['shoot', 'START', 0, 'NONE'], ['backup', 'END', 12 * H, 'NOTE'], ['select', 'END', 7 * D, 'NONE'], ['edit', 'END', 30 * D, 'NONE']],
  VENUE: [['capacity', 'START', -7 * D, 'NOTE'], ['menu', 'START', -5 * D, 'NONE'], ['setup', 'START', -4 * H, 'NONE'], ['check', 'START', -H, 'NONE'], ['handover', 'END', H, 'NOTE']],
  GENERAL: [['confirm', 'START', -3 * D, 'NONE'], ['prepare', 'START', -D, 'NONE'], ['arrive', 'START', -H, 'NONE'], ['clear', 'END', 2 * H, 'NONE']],
}
const BY_TYPE = { PHOTOGRAPHY: 'PHOTO', VIDEOGRAPHY: 'PHOTO', VENUE: 'VENUE', RESTAURANT: 'VENUE' }

export const readyFor = (type) => BY_TYPE[type] ?? 'GENERAL'
export const READY_LISTS = Object.keys(READY)
export const readyLines = (list, t) => READY[list].map(([line, anchor, minutes, proof]) => ({ line, title: t(`jobTasks.ready.${list}.${line}`), anchor, minutes, proof, resourceId: null }))
