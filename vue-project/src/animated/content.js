/**
 * The event's content as an animated page reads it (`POKANA.data`), from what
 * the invitation already holds. Nothing is invented: a part without content is
 * left out of the page (`hiddenParts`), never filled with the page's examples.
 */
import { formatLocalDate } from '@/utils/localeDate';
import { dateLocaleOf, formatWeddingDate } from '@/utils/date.js';
import { zonedWallClockToEpoch, rsvpReplyByDate } from '@/utils/eventBasics';
import { buildMapUrl } from '@/utils/invitation';
import { enteredCompanyInfo } from '@/utils/companyInfo';
import { ageOf } from '@/utils/celebratedAge';
import { enteredSchoolInfo } from '@/utils/schoolInfo';

const DAY = /^\d{4}-\d{2}-\d{2}/;
// No end is entered anywhere, so a calendar entry lasts two hours (TD-07 §10).
const CALENDAR_HOURS = 2;

const capital = (s) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : '');
const initial = (name) => (Array.from((name || '').trim())[0] || '').toLocaleUpperCase();
/** A couple’s two, or one person’s: "Ана Петровска" is АП, while a title keeps its first letter. */
export const initialsOf = (one, other) => {
  const words = one.split(/\s+/).filter(Boolean);
  return (!other && words.length === 2 ? words : [one, other]).map(initial).filter(Boolean);
};

/** "14:30" from "14:30", "2:30 PM" or "14:30:00"; '' when it is not a time. */
export function clock(time) {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i.exec(String(time || '').trim());
  if (!m) return '';
  let h = Number(m[1]);
  const half = m[3]?.toUpperCase();
  if (half === 'PM' && h !== 12) h += 12;
  if (half === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

const stamp = (epoch) => new Date(epoch).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

function calendarTimes(date, time, timezone) {
  if (!DAY.test(date || '') || !time) return { s: '', e: '' };
  const start = zonedWallClockToEpoch(date.slice(0, 10), time, timezone);
  if (!Number.isFinite(start)) return { s: '', e: '' };
  return { s: stamp(start), e: stamp(start + CALENDAR_HOURS * 3600_000) };
}

/** Where a detail happens, in the words entered for it. */
const placeName = (loc) => [loc?.venueName || loc?.name, loc?.address || loc?.addressLine || loc?.city].filter(Boolean).join(', ');

/**
 * The day's programme: the ceremony and the celebration (event details, with
 * their places) together with the agenda, one entry per kind, by time. An
 * agenda entry of the same kind as a detail completes it. An event with
 * neither still says when and where it is.
 */
export function buildProgram({ config, details = [], agenda = [], t }) {
  const day = (config.weddingDateTime || '').slice(0, 10);
  const rows = details.map((d) => ({
    type: d.type, item: 'details', title: t('detailTypes.' + d.type), time: clock(d.time),
    date: DAY.test(d.eventDate || '') ? d.eventDate : day,
    where: placeName(d.location), map: buildMapUrl(d.location), text: d.description || '',
  }));
  for (const a of agenda) {
    const time = clock(a.time);
    const same = a.type && rows.find((r) => r.type === a.type && (!r.time || !time || r.time === time));
    if (same) {
      same.time ||= time;
      if (!same.where) same.where = a.description || '';
      else if (!same.text) same.text = a.description || '';
    } else {
      rows.push({ type: a.type, item: 'agenda', title: a.title, time, date: day, where: '', map: '', text: a.description || '' });
    }
  }
  if (!details.length && config.venue) {
    const party = rows.find((r) => r.type === 'RECEPTION');
    const where = [config.venue, config.location].filter(Boolean).join(', ');
    if (party) Object.assign(party, { where: party.where || where, map: config.locationMapUrl || '' });
    else {
      rows.push({
        type: '', item: 'info', title: t('invitation.reception'),
        time: agenda.length ? '' : clock((config.weddingDateTime || '').slice(11, 16)).replace('00:00', ''),
        date: day, where, map: config.locationMapUrl || '', text: '',
      });
    }
  }
  return rows
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '99').localeCompare(b.time || '99') || a.i - b.i)
    .map(({ i, type, date, ...r }) => ({ ...r, text: r.text === r.where ? '' : r.text, ...calendarTimes(date, r.time, config.eventTimezone) }));
}

/**
 * The event as guests may see it: a day or a place the couple has not entered
 * is left empty, where `config` would still hold the design's example.
 */
export function onlyEntered(config, { event, location } = {}) {
  if (!event) return config;
  return {
    ...config,
    weddingDateTime: event.startDate || event.date ? config.weddingDateTime : '',
    venue: location?.venueName ? config.venue : '',
    location: location ? config.location : '',
  };
}

/** @returns the page's `data` */
export function buildContent({ config, details, agenda, stories = [], rsvpDeadline = '', lang = 'mk', t }) {
  const locale = dateLocaleOf(lang);
  const wall = config.weddingDateTime || '';
  const dated = DAY.test(wall);
  const date = dated ? new Date(`${wall.slice(0, 10)}T12:00:00`) : null;
  const part = (options) => (date ? formatLocalDate(date, locale, options) : '');
  const [year = '', month = '', day = ''] = dated ? wall.slice(0, 10).split('-') : [];
  const bride = (config.brideName || '').trim();
  const groom = (config.groomName || '').trim();
  const by = rsvpReplyByDate(rsvpDeadline, wall);
  const epoch = dated ? zonedWallClockToEpoch(wall.slice(0, 10), wall.slice(11, 16) || '00:00', config.eventTimezone) : NaN;
  return {
    bride, groom,
    // What a child's birthday is headed with; without an age the page draws none.
    name: bride,
    age: String(ageOf(config.celebratedAge)),
    // What a company's event is headed with.
    title: [bride, groom].filter(Boolean).join(' & '),
    ...enteredCompanyInfo(config.companyInfo),
    // A prom's school, class and generation.
    ...enteredSchoolInfo(config.schoolInfo),
    timeText: clock(wall.slice(11, 16)).replace('00:00', ''),
    time: clock(wall.slice(11, 16)).replace('00:00', ''),
    initials: initialsOf(bride, groom),
    dateISO: Number.isFinite(epoch) ? new Date(epoch).toISOString() : '',
    weekday: capital(part({ weekday: 'long' })),
    day: day.replace(/^0/, ''),
    month: part({ month: 'long' }),
    monthShort: part({ month: 'short' }).replace('.', '').toLocaleUpperCase(),
    year,
    dateText: dated ? `${capital(part({ weekday: 'long' }))} · ${formatWeddingDate(date, lang)}` : '',
    dateNum: dated ? `${day} · ${month} · ${year}` : '',
    place: config.location || config.venue || '',
    venue: config.venue || '',
    rsvpBy: by ? formatWeddingDate(new Date(`${by}T12:00:00`), lang) : '',
    program: buildProgram({ config, details, agenda, t }),
    story: stories.map((s) => ({ yr: String(s.date || '').slice(0, DAY.test(s.date || '') ? 4 : 20), title: s.title || '', text: s.description || s.text || '' }))
      .filter((s) => s.title || s.text),
    details: [],
  };
}

/** The same without its date: for an opening shown before the date is scratched off. */
export function withoutDate(content) {
  return { ...content, dateISO: '', weekday: '', day: '', month: '', monthShort: '', year: '', dateText: '', dateNum: '', rsvpBy: '', program: [] };
}

/** The parts of the page left out: switched off, or with nothing in them. */
export function hiddenParts(data, { photos = [], rsvp = true } = {}) {
  return [
    !data.dateISO && 'count', !data.story.length && 'story', !data.program.length && 'program',
    !data.speakers?.length && 'speakers', !photos.length && 'gallery', !data.details.length && 'info', !rsvp && 'rsvp',
  ].filter(Boolean);
}

const GREETING = {
  mk: { dear: 'Драги', and: 'и', guests: 'Драги гости' },
  sq: { dear: 'Të dashur', one: 'I/E dashur', and: 'dhe', guests: 'Të dashur mysafirë' },
  en: { dear: 'Dear', and: 'and', guests: 'Dear guests' },
};
/** A company's event: guests are addressed formally, by their full names. */
const FORMAL_GREETING = {
  mk: { dear: 'Почитувани', one: 'Почитуван/а', and: 'и', guests: 'Почитувани' },
  sq: { dear: 'Të nderuar', one: 'I/E nderuar', and: 'dhe', guests: 'Të nderuar' },
  en: GREETING.en,
};
/** A child's birthday, when nobody is named on the link. */
const FRIENDS = { mk: 'Драги другарчиња', sq: 'Të dashur miq', en: 'Dear friends' };
/** A grown-up's birthday, when nobody is named on the link. */
const ADULT_FRIENDS = { ...FRIENDS, mk: 'Драги пријатели' };

/**
 * Who the invitation is addressed to: the people on the guest's own link by
 * their first names (TD-07 §7.4), else "Dear guests".
 * @param {{ formal?: boolean }} [options] a company's event
 * @param {boolean|'adults'} [options.friends] a birthday: a child's, or a grown-up's ('adults')
 */
export function greetingFor(people = [], lang = 'mk', { formal = false, friends = false } = {}) {
  const words = formal ? FORMAL_GREETING : GREETING;
  const w = words[lang] || words.en;
  const names = people.map((p) => (p.name || '').trim()).map((n) => (formal ? n : n.split(/\s+/)[0])).filter(Boolean);
  const friendly = friends === 'adults' ? ADULT_FRIENDS : FRIENDS;
  if (!names.length) return `${friends ? friendly[lang] || friendly.en : w.guests},`;
  if (names.length === 1) return `${w.one || w.dear} ${names[0]},`;
  if (names.length > 4) return `${w.dear} ${names.slice(0, 3).join(', ')}…`;
  return `${w.dear} ${names.slice(0, -1).join(', ')} ${w.and} ${names.at(-1)},`;
}
