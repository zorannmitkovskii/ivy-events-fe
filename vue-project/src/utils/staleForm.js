/**
 * A form somebody else saved over meanwhile (VST-01): what this person typed and the
 * newer version does not have.
 *
 * @param base   what the form was filled from
 * @param mine   the form as it stands
 * @param theirs what is saved now
 * @returns the keys, in the form's own order
 */
export function typedHere(base, mine, theirs) {
  const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '')
  return Object.keys(mine).filter((key) => !same(mine[key], base?.[key]) && !same(mine[key], theirs?.[key]))
}
