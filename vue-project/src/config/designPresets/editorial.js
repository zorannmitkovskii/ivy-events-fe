import { LEGACY_DEFAULT_ITEMS } from './legacyDefaultItems.js';

export default {
  id: 'editorial',
  name: 'Editorial',

  family: 'editorial',

  palette: { accent: '#94a3b8', secondary: '#e2e8f0', text: '#0f172a' },
  palettePresets: [
    { name: 'Editorial', colors: { accent: '#94a3b8', secondary: '#e2e8f0', text: '#0f172a' } },
    { name: 'Ink', colors: { accent: '#64748b', secondary: '#cbd5e1', text: '#020617' } },
    { name: 'Graphite', colors: { accent: '#78716c', secondary: '#d6d3d1', text: '#1c1917' } },
    { name: 'Blush', colors: { accent: '#fda4af', secondary: '#fecdd3', text: '#1f2937' } },
    { name: 'Sage', colors: { accent: '#86efac', secondary: '#bbf7d0', text: '#14532d' } },
  ],

  fonts: { heading: "'Playfair Display', serif", body: "'Lato', sans-serif" },
  fontUrls: [
    'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&display=swap',
    'https://fonts.googleapis.com/css2?family=Lato:wght@400;500;600;700&display=swap',
  ],

  buttonStyle: { bg: '#94a3b8', text: '#ffffff', radius: '2px' },
  cardStyle: { sectionBg: '#fafaf9', cardBg: '#ffffff', cardShadow: 'subtle', cardRadius: '4px', cardBorder: '0px' },

  entryType: 'door',
  entryDesign: 'white-doors',

  rootBg: '#fafaf9',
  sectionBgAlt: '#ffffff',

  decorations: [],

  defaultConfig: {
    brideName: 'Билјана',
    groomName: 'Зоран',
    venue: 'Градина „Бор“',
    location: 'Струга',
    heroPhotoUrl: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=800&h=1000&fit=crop',
  },

  // The design's demo (TD-07 §11.2): a local place, a story, the day's
  // programme and where things happen. Shown in the editor and on the
  // design's own demo page; never saved as the couple's content (INV-401).
  defaultItems: {
    eventDetails: [
      { type: 'CHURCH', time: '16:00', eventDate: '', location: { latitude: 41.1778, longitude: 20.6783 } },
      { type: 'RECEPTION', time: '19:00', eventDate: '', location: { latitude: 41.1778, longitude: 20.6783 } },
    ],
    agenda: [
      { type: 'START_GROOM', time: '13:30', description: 'Домот на младоженецот' },
      { type: 'START_BRIDE', time: '14:30', description: 'Домот на невестата' },
      { type: 'CHURCH', time: '16:00', description: 'Црква „Св. Ѓорѓија“' },
      { type: 'CEREMONY', time: '17:30', description: 'Градина „Бор“' },
      { type: 'RECEPTION', time: '19:00', description: 'Градина „Бор“' },
      { type: 'FIRST_DANCE', time: '21:00', description: '' },
    ],
    ourStory: [
      { type: 'HOW_WE_MET', description: 'Вечерите на поезијата во Струга: иста книга, иста клупа.', storyDate: '2017', imageUrl: 'https://images.unsplash.com/photo-1591604466107-ec97de577aff?w=600&h=400&fit=crop' },
      { type: 'FIRST_DATE', description: 'Прошетка покрај Црн Дрим и вечера со пастрмка.', storyDate: '2017', imageUrl: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=600&h=400&fit=crop' },
      { type: 'PROPOSAL', description: 'На мостот на поезијата, со стих напишан само за неа.', storyDate: '2025', imageUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=600&h=400&fit=crop' },
    ],
  },

  // The examples this design shipped with before TD-07: old drafts may still
  // hold them, and they must stay recognised as examples (INV-401).
  legacyDefaultItems: LEGACY_DEFAULT_ITEMS,
};
