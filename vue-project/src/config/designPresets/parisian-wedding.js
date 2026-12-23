import { LEGACY_DEFAULT_ITEMS } from './legacyDefaultItems.js';

export default {
  id: 'parisian-wedding',
  name: 'Parisian Wedding',

  // Template family - determines which hero/schedule/story components to use
  family: 'parisian',

  // Colors
  palette: { accent: '#c59053', secondary: '#f2aeb1', text: '#1f2937' },
  palettePresets: [
    { name: 'Parisian', colors: { accent: '#c59053', secondary: '#f2aeb1', text: '#1f2937', background: '#fdf2f2' } },
    { name: 'Olive', colors: { accent: '#8a9a6b', secondary: '#c9d6b5', text: '#2d3b2d', background: '#f5f7f2' } },
    { name: 'Mauve', colors: { accent: '#a07085', secondary: '#d4b5c4', text: '#2d1f27', background: '#f9f3f6' } },
    { name: 'Sapphire', colors: { accent: '#4a6fa5', secondary: '#b5c7dc', text: '#1a2a3f', background: '#f0f4f8' } },
    { name: 'Rose Gold', colors: { accent: '#b76e79', secondary: '#e8c4c4', text: '#2d1a1a', background: '#faf2f0' } },
  ],

  // Fonts
  fonts: { heading: "'Playfair Display', serif", body: "'Cormorant Garamond', serif" },
  fontUrls: [
    'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&display=swap',
    'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&display=swap',
  ],

  // Button/card defaults
  buttonStyle: { bg: '#1f2937', text: '#ffffff', radius: '2px' },
  cardStyle: { sectionBg: '#fdf2f2', cardBg: '#ffffff', cardShadow: 'subtle', cardRadius: '4px', cardBorder: '1px' },

  // Entry defaults
  entryType: 'door',
  entryDesign: 'french-doors',

  // Root styling
  rootBg: '#fdf2f2',
  sectionBgAlt: '#fdf2f2',

  // Decorative elements
  decorations: [],

  // Default content for preview
  defaultConfig: {
    brideName: 'Сара',
    groomName: 'Филип',
    venue: 'Сала „Бела градина“',
    location: 'Скопје',
    heroPhotoUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?w=800&h=1200&fit=crop',
  },

  // The design's demo (TD-07 §11.2): a local place, a story, the day's
  // programme and where things happen. Shown in the editor and on the
  // design's own demo page; never saved as the couple's content (INV-401).
  defaultItems: {
    eventDetails: [
      { type: 'CHURCH', time: '16:00', eventDate: '', location: { latitude: 41.9961, longitude: 21.4316 } },
      { type: 'RECEPTION', time: '19:00', eventDate: '', location: { latitude: 41.9961, longitude: 21.4316 } },
    ],
    agenda: [
      { type: 'START_GROOM', time: '13:30', description: 'Домот на младоженецот' },
      { type: 'START_BRIDE', time: '14:30', description: 'Домот на невестата' },
      { type: 'CHURCH', time: '16:00', description: 'Соборен храм „Св. Климент Охридски“' },
      { type: 'CEREMONY', time: '17:30', description: 'Сала „Бела градина“' },
      { type: 'RECEPTION', time: '19:00', description: 'Сала „Бела градина“' },
      { type: 'FIRST_DANCE', time: '21:00', description: '' },
    ],
    ourStory: [
      { type: 'HOW_WE_MET', description: 'Студентска журка на Карпош, а потоа разговор што траеше до утрото.', storyDate: '2017', imageUrl: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=600&h=400&fit=crop' },
      { type: 'FIRST_DATE', description: 'Кафе на Плоштадот и прошетка по Камениот мост под првиот снег.', storyDate: '2018', imageUrl: 'https://images.unsplash.com/photo-1591604466107-ec97de577aff?w=600&h=400&fit=crop' },
      { type: 'PROPOSAL', description: 'На Водно, над светлата на градот, со песната од нашата прва средба.', storyDate: '2025', imageUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=600&h=400&fit=crop' },
    ],
  },

  // The examples this design shipped with before TD-07: old drafts may still
  // hold them, and they must stay recognised as examples (INV-401).
  legacyDefaultItems: LEGACY_DEFAULT_ITEMS,
};
