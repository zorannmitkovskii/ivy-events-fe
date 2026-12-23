import { LEGACY_DEFAULT_ITEMS } from './legacyDefaultItems.js';

export default {
  id: 'elegant-chateau',
  name: 'Elegant Chateau',

  // Template family - determines which hero/schedule/story components to use
  family: 'chateau',

  // Colors
  palette: { accent: '#9f8274', secondary: '#eaddd7', text: '#1a1a1a' },
  palettePresets: [
    { name: 'Mocha', colors: { accent: '#9f8274', secondary: '#eaddd7', text: '#1a1a1a', background: '#f9f8f6' } },
    { name: 'Sage', colors: { accent: '#6b8e6b', secondary: '#d4e4d4', text: '#1a2e1a', background: '#f5f9f5' } },
    { name: 'Navy', colors: { accent: '#b8860b', secondary: '#e6d5b8', text: '#1b2838', background: '#f8f6f0' } },
    { name: 'Slate', colors: { accent: '#6b8cae', secondary: '#d5e2ee', text: '#1a2838', background: '#f5f8fb' } },
    { name: 'Wine', colors: { accent: '#8b3a3a', secondary: '#e8d2d2', text: '#2d1515', background: '#faf5f5' } },
  ],

  // Fonts
  fonts: { heading: "'Playfair Display', serif", body: "'Lato', sans-serif" },
  fontUrls: [
    'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&display=swap',
    'https://fonts.googleapis.com/css2?family=Lato:wght@400;500;600;700&display=swap',
  ],

  // Button/card defaults
  buttonStyle: { bg: '#1f2937', text: '#ffffff', radius: '8px' },
  cardStyle: { sectionBg: '#f9fafb', cardBg: '#ffffff', cardShadow: 'subtle', cardRadius: '24px', cardBorder: '0px' },

  // Entry defaults
  entryType: 'door',
  entryDesign: 'baroque-doors',

  // Root styling
  rootBg: '#f9f8f6',
  sectionBgAlt: '#f9fafb',

  // Decorative elements
  decorations: [],

  // Default content for preview
  defaultConfig: {
    brideName: 'Сара',
    groomName: 'Филип',
    venue: 'Винарија „Стара лоза“',
    location: 'Кавадарци',
    heroPhotoUrl: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=800&h=1200&fit=crop',
  },

  // The design's demo (TD-07 §11.2): a local place, a story, the day's
  // programme and where things happen. Shown in the editor and on the
  // design's own demo page; never saved as the couple's content (INV-401).
  defaultItems: {
    eventDetails: [
      { type: 'CHURCH', time: '16:00', eventDate: '', location: { latitude: 41.4331, longitude: 22.0119 } },
      { type: 'RECEPTION', time: '19:00', eventDate: '', location: { latitude: 41.4331, longitude: 22.0119 } },
    ],
    agenda: [
      { type: 'START_GROOM', time: '13:30', description: 'Домот на младоженецот' },
      { type: 'START_BRIDE', time: '14:30', description: 'Домот на невестата' },
      { type: 'CHURCH', time: '16:00', description: 'Црква „Св. Димитрија“' },
      { type: 'CEREMONY', time: '17:30', description: 'Винарија „Стара лоза“' },
      { type: 'RECEPTION', time: '19:00', description: 'Винарија „Стара лоза“' },
      { type: 'FIRST_DANCE', time: '21:00', description: '' },
    ],
    ourStory: [
      { type: 'HOW_WE_MET', description: 'Гроздобер во Тиквеш: таа береше, тој ги носеше гајбите.', storyDate: '2016', imageUrl: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=600&h=400&fit=crop' },
      { type: 'FIRST_DATE', description: 'Дегустација на вино и вечера под лозите до доцна в ноќ.', storyDate: '2017', imageUrl: 'https://images.unsplash.com/photo-1591604466107-ec97de577aff?w=600&h=400&fit=crop' },
      { type: 'PROPOSAL', description: 'Во визбата, меѓу буриња, со шише од годината кога се запознавме.', storyDate: '2024', imageUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=600&h=400&fit=crop' },
    ],
  },

  // The examples this design shipped with before TD-07: old drafts may still
  // hold them, and they must stay recognised as examples (INV-401).
  legacyDefaultItems: LEGACY_DEFAULT_ITEMS,
};
