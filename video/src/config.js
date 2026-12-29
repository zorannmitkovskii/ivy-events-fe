/** The settings, from the environment. A missing one stops the service at once, by name. */
export function readConfig(env = process.env) {
  const missing = ['IVY_API', 'IVY_SITE', 'IVY_VIDEO_INTERNAL_KEY'].filter((name) => !env[name]?.trim());
  if (missing.length) throw new Error(`Not set: ${missing.join(', ')}`);

  const site = new URL(env.IVY_SITE.trim());
  const [from, to] = (env.IVY_VIDEO_HOURS?.trim() || '7-24').split('-').map(Number);
  if (!(from >= 0 && to <= 24 && from < to)) throw new Error('IVY_VIDEO_HOURS must be like 7-24');
  return {
    api: env.IVY_API.trim().replace(/\/+$/, ''),
    key: env.IVY_VIDEO_INTERNAL_KEY.trim(),
    site: site.origin,
    hours: { from, to },
    // What the invitation's page reads from; everything else is not let through.
    hosts: [site.host, env.IVY_SITE_API?.trim() || `api.${site.host}`,
      'fonts.googleapis.com', 'fonts.gstatic.com', '.amazonaws.com'],
  };
}

/** A host of the list; one written ".example.com" stands for everything under it. */
export function isAllowedHost(host, hosts) {
  return hosts.some((allowed) => (allowed.startsWith('.') ? host.endsWith(allowed) : host === allowed));
}

/** Videos are made while people are up, Skopje time: at night the server does its own work. */
export function isWorkingHour(date, { from, to }) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Skopje' }).format(date));
  return hour >= from && hour < to;
}
