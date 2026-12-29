/**
 * The invitation opened to be filmed (TD-20): `?eventId=…&video=1`, by our own
 * renderer (fe/video). It opens itself, shows nothing that is not the
 * invitation's own, counts nothing and remembers nothing.
 */
export function isVideoVisit(route) {
  const query = route?.query || {};
  return query.video === '1' && !!query.eventId && query.edit !== 'true';
}
