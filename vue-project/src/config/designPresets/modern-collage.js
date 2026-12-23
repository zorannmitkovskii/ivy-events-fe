import { LEGACY_DEFAULT_ITEMS } from './legacyDefaultItems.js';

export default {
  id: 'modern-collage',
  name: 'Modern Collage',

  // Template family - determines which hero/schedule/story components to use
  family: 'collage',

  // Colors
  palette: { accent: '#f43f5e', secondary: '#e7e5e4', text: '#292524' },
  palettePresets: [
    { name: 'Rose', colors: { accent: '#f43f5e', text: '#292524', background: '#fafaf9' } },
    { name: 'Ocean', colors: { accent: '#3b82f6', text: '#1e293b', background: '#f8fafc' } },
    { name: 'Emerald', colors: { accent: '#10b981', text: '#1a2e35', background: '#f0fdf4' } },
    { name: 'Violet', colors: { accent: '#8b5cf6', text: '#1e1b4b', background: '#faf5ff' } },
    { name: 'Amber', colors: { accent: '#f59e0b', text: '#422006', background: '#fffbeb' } },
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
  entryType: 'envelop',
  entryDesign: 'blue-red-seal',

  // Root styling
  rootBg: '#fafaf9',
  sectionBgAlt: '#f9fafb',

  // Decorative elements
  decorations: [],

  // Default content for preview
  defaultConfig: {
    brideName: 'Билјана',
    groomName: 'Зоран',
    venue: 'Урбан лофт „Широк сокак“',
    location: 'Битола',
    heroPhotoUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=800&h=1200&fit=crop',
  },

  // The design's demo (TD-07 §11.2): a local place, a story, the day's
  // programme and where things happen. Shown in the editor and on the
  // design's own demo page; never saved as the couple's content (INV-401).
  defaultItems: {
    eventDetails: [
      { type: 'CHURCH', time: '16:00', eventDate: '', location: { latitude: 41.0297, longitude: 21.3292 } },
      { type: 'RECEPTION', time: '19:00', eventDate: '', location: { latitude: 41.0297, longitude: 21.3292 } },
    ],
    agenda: [
      { type: 'START_GROOM', time: '13:30', description: 'Домот на младоженецот' },
      { type: 'START_BRIDE', time: '14:30', description: 'Домот на невестата' },
      { type: 'CHURCH', time: '16:00', description: 'Црква „Св. Димитрија“' },
      { type: 'CEREMONY', time: '17:30', description: 'Урбан лофт „Широк сокак“' },
      { type: 'RECEPTION', time: '19:00', description: 'Урбан лофт „Широк сокак“' },
      { type: 'FIRST_DANCE', time: '21:00', description: '' },
    ],
    ourStory: [
      { type: 'HOW_WE_MET', description: 'Фотографска изложба на Битола Филм Фестивал, иста омилена слика.', storyDate: '2018', imageUrl: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=600&h=400&fit=crop' },
      { type: 'FIRST_DATE', description: 'Кафе на Широк сокак и прошетка до Гаудијанскиот парк.', storyDate: '2018', imageUrl: 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?w=600&h=400&fit=crop' },
      { type: 'PROPOSAL', description: 'На Пелистер, покрај Големото езеро, со фотоапаратот на самоокидач.', storyDate: '2025', imageUrl: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=600&h=400&fit=crop' },
    ],
  },

  // The examples this design shipped with before TD-07: old drafts may still
  // hold them, and they must stay recognised as examples (INV-401).
  legacyDefaultItems: LEGACY_DEFAULT_ITEMS,
};
