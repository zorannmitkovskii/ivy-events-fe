/**
 * What a corporate invitation says besides the event's title: the company, the
 * kind of event, a tagline and the speakers. The same shape and limits as the
 * server's CompanyInfo.
 */
export const COMPANY_LIMITS = Object.freeze({ company: 120, kind: 120, tagline: 200, name: 120, role: 160, text: 300 });
export const SPEAKERS_MAX = 12;

const line = (value, max) => String(value ?? '').slice(0, max);

export const emptySpeaker = () => ({ name: '', role: '', text: '' });

/** Every field present, whatever was stored; as typed (spaces and empty speakers stay). */
export function companyInfoOf(info) {
  return {
    company: line(info?.company, COMPANY_LIMITS.company),
    kind: line(info?.kind, COMPANY_LIMITS.kind),
    tagline: line(info?.tagline, COMPANY_LIMITS.tagline),
    speakers: (Array.isArray(info?.speakers) ? info.speakers : []).slice(0, SPEAKERS_MAX).map((s) => ({
      name: line(s?.name, COMPANY_LIMITS.name),
      role: line(s?.role, COMPANY_LIMITS.role),
      text: line(s?.text, COMPANY_LIMITS.text),
    })),
  };
}

/** What guests see and what is saved: trimmed, without the empty speakers. */
export function enteredCompanyInfo(info) {
  const { company, kind, tagline, speakers } = companyInfoOf(info);
  return {
    company: company.trim(),
    kind: kind.trim(),
    tagline: tagline.trim(),
    speakers: speakers
      .map((s) => ({ name: s.name.trim(), role: s.role.trim(), text: s.text.trim() }))
      .filter((s) => s.name || s.role || s.text),
  };
}

export function hasCompanyInfo(info) {
  const { company, kind, tagline, speakers } = enteredCompanyInfo(info);
  return !!(company || kind || tagline || speakers.length);
}
