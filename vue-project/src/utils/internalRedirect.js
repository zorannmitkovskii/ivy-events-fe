/**
 * The address inside the site a sign-in should end on, as a query to carry on:
 * `{ redirect: '/mk/…' }`, or `{}` when there is none or it points elsewhere.
 */
export function internalRedirect(query) {
  const redirect = query?.redirect
  return typeof redirect === 'string' && /^\/(?![/\\])/.test(redirect) ? { redirect } : {}
}
