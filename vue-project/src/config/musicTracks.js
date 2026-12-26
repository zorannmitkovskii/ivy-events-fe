/**
 * The songs an invitation can play (TD-07 §8). Files in public/music; where
 * each comes from and its licence: public/music/LICENSES.md.
 *
 * `credit`: the licence asks for the author to be named where it plays.
 * `kind`: i18n `music.kinds.<kind>`.
 */
const KEVIN = {
  author: 'Kevin MacLeod',
  site: 'incompetech.com',
  siteUrl: 'https://incompetech.com',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
};

export const MUSIC_TRACKS = [
  { id: 'canon-in-d', name: 'Canon in D (Pachelbel)', kind: 'strings' },
  { id: 'air', name: 'Air (Bach)', kind: 'strings' },
  { id: 'romance-anonimo', name: 'Romance Anónimo', kind: 'guitar' },
  { id: 'gymnopedie-1', name: 'Gymnopédie No. 1 (Satie)', kind: 'calmPiano', credit: KEVIN },
  { id: 'prelude-in-c', name: 'Prelude in C (Bach)', kind: 'calmPiano', credit: KEVIN },
  { id: 'there-is-romance', name: 'There is Romance', kind: 'romanticPiano', credit: KEVIN },
  { id: 'evening', name: 'Evening', kind: 'guitarCello', credit: KEVIN },
  { id: 'jesu-joy', name: "Jesu, Joy of Man's Desiring (Bach)", kind: 'ceremonial', credit: KEVIN },
  { id: 'heartwarming', name: 'Heartwarming', kind: 'cheerfulPiano', credit: KEVIN },
];

export function trackById(id) {
  return MUSIC_TRACKS.find((track) => track.id === id) || null;
}

export function trackUrl(id) {
  return `/music/${id}.mp3`;
}

/** What a design's own demo plays, by the design's category (none = weddings). */
const DEMO_TRACKS = { BIRTHDAY: 'heartwarming', PROM: 'heartwarming', GRADUATION: 'heartwarming', CORPORATE: 'prelude-in-c' };

export function demoTrack(category) {
  return DEMO_TRACKS[category] || 'canon-in-d';
}

/** The song of a saved look (`theme.music = { track }`); '' = no music. */
export function trackOfTheme(theme) {
  return trackById(theme?.music?.track)?.id || '';
}
