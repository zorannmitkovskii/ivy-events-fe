/** The animated designs as presets, so the app treats them as any other design. */
import { ANIMATED_DESIGNS, ANIMATED_FAMILY, INTRO_ENTRY_TYPE, lookOfVariant } from './index.js';
import { demoNamesOf } from './demoNames.js';
import coastalBreeze from '@/config/designPresets/coastal-breeze.js';

const HERO = 'https://images.unsplash.com/photo-1519741497674-611481863552?w=1600&fit=crop';

/** The company and speakers of the corporate designs' demo. */
export const COMPANY_DEMOS = {
  mk: {
    company: 'Вардар Тек', kind: 'Годишна конференција', tagline: 'Еден ден за идеите што го менуваат бизнисот.',
    speakers: [
      { name: 'Ана Петровска', role: 'Извршен директор', text: 'Клучен говор: каде одиме следно' },
      { name: 'Марко Илиевски', role: 'Директор за технологија', text: 'Алатките што ги користиме секој ден' },
      { name: 'Елена Стојанова', role: 'Раководител на човечки ресурси', text: 'Тимови што растат заедно' },
    ],
  },
  sq: {
    company: 'Vardar Tek', kind: 'Konferencë vjetore', tagline: 'Një ditë për idetë që ndryshojnë biznesin.',
    speakers: [
      { name: 'Ana Petrovska', role: 'Drejtoreshë ekzekutive', text: 'Fjala kryesore: ku shkojmë më tej' },
      { name: 'Marko Ilievski', role: 'Drejtor i teknologjisë', text: 'Mjetet që përdorim çdo ditë' },
      { name: 'Elena Stojanova', role: 'Drejtuese e burimeve njerëzore', text: 'Ekipe që rriten së bashku' },
    ],
  },
  en: {
    company: 'Vardar Tech', kind: 'Annual conference', tagline: 'One day for the ideas that change business.',
    speakers: [
      { name: 'Ana Petrovska', role: 'Chief Executive Officer', text: 'Keynote: where we go next' },
      { name: 'Marko Ilievski', role: 'Chief Technology Officer', text: 'The tools we use every day' },
      { name: 'Elena Stojanova', role: 'Head of Human Resources', text: 'Teams that grow together' },
    ],
  },
};

/** A design for a grown-up's birthday (the others of its category are for children). */
export const isAdultBirthday = (id) => ANIMATED_DESIGNS[id]?.group === 'adult';

/** The school, class and generation of the prom designs' demo. */
export const SCHOOL_DEMOS = {
  mk: { school: 'СУГС „Орце Николов“', klas: 'IV-3', generation: 'Генерација 2023 – 2027' },
  sq: { school: 'SHMQSH “Orce Nikolov”', klas: 'IV-3', generation: 'Gjenerata 2023 – 2027' },
  en: { school: 'Orce Nikolov High School', klas: 'IV-3', generation: 'Class of 2027' },
};

/** The demo of the designs that are not for weddings: no couple, no wedding photos. */
const DEMOS = {
  CORPORATE: {
    defaultConfig: {
      brideName: 'Форум Иднина 2027', groomName: '', venue: 'Конгресен центар', location: 'Скопје',
      heroPhotoUrl: '', galleryPhotos: [],
    },
    defaultItems: {
      eventDetails: [
        { type: 'REGISTRATION', time: '16:00', eventDate: '', location: { latitude: 41.9981, longitude: 21.4254 } },
        { type: 'RECEPTION', time: '19:00', eventDate: '', location: { latitude: 41.9981, longitude: 21.4254 } },
      ],
      agenda: [
        { type: 'RECEPTION', time: '19:00', description: 'Конгресен центар' },
      ],
      ourStory: [],
    },
  },
  GRADUATION: {
    defaultConfig: {
      brideName: 'Ана Петровска', groomName: '', venue: 'Ресторан покрај Вардар', location: 'Скопје',
      heroPhotoUrl: '', galleryPhotos: [],
    },
    defaultItems: {
      eventDetails: [
        { type: 'RECEPTION', time: '20:00', eventDate: '', location: { latitude: 41.9981, longitude: 21.4254 } },
      ],
      agenda: [
        { type: 'RECEPTION', time: '20:00', description: 'Ресторан покрај Вардар' },
      ],
      ourStory: [],
    },
  },
  PROM: {
    defaultConfig: {
      brideName: 'Марија Петровска', groomName: '', venue: 'Свечена сала „Панорама“', location: 'Скопје',
      heroPhotoUrl: '', galleryPhotos: [],
    },
    defaultItems: {
      eventDetails: [
        { type: 'RECEPTION', time: '20:30', eventDate: '', location: { latitude: 41.9981, longitude: 21.4254 } },
      ],
      agenda: [
        { type: 'RECEPTION', time: '20:30', description: 'Свечена сала „Панорама“' },
      ],
      ourStory: [],
    },
  },
  BIRTHDAY: {
    defaultConfig: {
      brideName: 'Мила', groomName: '', venue: 'Игротека „Весела планета“', location: 'Скопје',
      heroPhotoUrl: '', galleryPhotos: [],
    },
    defaultItems: {
      eventDetails: [
        { type: 'RECEPTION', time: '16:00', eventDate: '', location: { latitude: 41.9981, longitude: 21.4254 } },
      ],
      agenda: [
        { type: 'RECEPTION', time: '16:00', description: 'Игротека „Весела планета“' },
      ],
      ourStory: [],
    },
  },
};

/** The demo of a grown-up's birthday: an evening in a restaurant, not a playroom. */
const ADULT_BIRTHDAY_DEMO = {
  defaultConfig: {
    brideName: 'Марија', groomName: '', venue: 'Ресторан „Стара лоза“', location: 'Скопје',
    heroPhotoUrl: '', galleryPhotos: [],
  },
  defaultItems: {
    eventDetails: [
      { type: 'RECEPTION', time: '20:00', eventDate: '', location: { latitude: 41.9981, longitude: 21.4254 } },
    ],
    agenda: [
      { type: 'RECEPTION', time: '20:00', description: 'Ресторан „Стара лоза“' },
    ],
    ourStory: [],
  },
};

const NAMES = demoNamesOf(ANIMATED_DESIGNS);

/**
 * The first colouring, as a preset's colours. Read when asked: the colourings
 * arrive after this file (designs.js), before any page that draws one opens.
 */
function coloursOf(id) {
  let known = null;
  return () => {
    if (known) return known;
    const look = lookOfVariant(id, 1);
    const colours = {
      palette: look?.palette || { ...coastalBreeze.palette },
      buttonStyle: { ...(look?.buttonStyle || coastalBreeze.buttonStyle), radius: '8px' },
      cardStyle: { ...coastalBreeze.cardStyle, ...look?.cardStyle },
      rootBg: look?.rootBg || coastalBreeze.rootBg,
      sectionBgAlt: look?.cardStyle.sectionBg || coastalBreeze.sectionBgAlt,
    };
    if (look) known = colours;
    return colours;
  };
}

export const ANIMATED_PRESETS = Object.fromEntries(Object.entries(ANIMATED_DESIGNS).map(([id, design]) => {
  const colours = coloursOf(id);
  const demo = design.group === 'adult' ? ADULT_BIRTHDAY_DEMO : DEMOS[design.category];
  return [id, {
    id,
    name: design.name,
    family: ANIMATED_FAMILY,
    // The events it is made for; none = weddings.
    category: design.category || '',
    get palette() { return colours().palette; },
    // Its colourings are the four variants (variantsOf), its fonts the page's.
    palettePresets: [],
    fonts: { ...coastalBreeze.fonts },
    fontUrls: [],
    get buttonStyle() { return colours().buttonStyle; },
    get cardStyle() { return colours().cardStyle; },
    entryType: INTRO_ENTRY_TYPE,
    entryDesign: design.intros[0],
    get rootBg() { return colours().rootBg; },
    get sectionBgAlt() { return colours().sectionBgAlt; },
    decorations: [],
    // The demo's place, programme and story are the shared ones, unless its category has its own; the names are its own.
    defaultConfig: { ...(demo?.defaultConfig || { ...coastalBreeze.defaultConfig, heroPhotoUrl: HERO }), ...NAMES[id] },
    defaultItems: demo?.defaultItems || coastalBreeze.defaultItems,
    legacyDefaultItems: coastalBreeze.legacyDefaultItems,
  }];
}));
