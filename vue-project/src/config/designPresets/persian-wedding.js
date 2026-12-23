import { LEGACY_DEFAULT_ITEMS } from './legacyDefaultItems.js';

export default {
  id: 'persian-wedding',
  name: 'Persian Wedding',

  // Template family - determines which hero/schedule/story components to use
  family: 'persian',

  // Colors
  palette: { accent: '#F9A8D4', secondary: '#C4B5FD', text: '#831843' },
  palettePresets: [
    { name: 'Bloom', colors: { accent: '#F9A8D4', secondary: '#C4B5FD', tertiary: '#6EE7B7', background: '#FFE5EC' } },
    { name: 'Sunset', colors: { accent: '#FCA5A5', secondary: '#FCD34D', tertiary: '#86EFAC', background: '#FFF7ED' } },
    { name: 'Sky', colors: { accent: '#93C5FD', secondary: '#A5B4FC', tertiary: '#6EE7B7', background: '#EFF6FF' } },
    { name: 'Royal', colors: { accent: '#D8B4FE', secondary: '#F9A8D4', tertiary: '#67E8F9', background: '#F5F3FF' } },
    { name: 'Tropical', colors: { accent: '#F0ABFC', secondary: '#FDE68A', tertiary: '#34D399', background: '#FDF4FF' } },
  ],

  // Fonts
  fonts: { heading: "'Playfair Display', serif", body: "'Lato', sans-serif" },
  fontUrls: [
    'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700&display=swap',
    'https://fonts.googleapis.com/css2?family=Lato:wght@400;500;600;700&display=swap',
  ],

  // Button/card defaults
  buttonStyle: { bg: '#F9A8D4', text: '#ffffff', radius: '8px' },
  cardStyle: { sectionBg: '#fff', cardBg: '#ffffff', cardShadow: 'subtle', cardRadius: '16px', cardBorder: '0px' },

  // Entry defaults
  entryType: 'door',
  entryDesign: 'red-curtain',

  // Root styling
  rootBg: '#FFE5EC',
  sectionBgAlt: '#fff',

  // Decorative elements
  decorations: [],

  // Default content for preview
  defaultConfig: {
    brideName: 'Билјана',
    groomName: 'Зоран',
    venue: 'Вила „Сонце“',
    location: 'Тетово',
    heroPhotoUrl: 'https://images.unsplash.com/photo-1591604466107-ec97de577aff?w=800&h=1200&fit=crop',
  },

  // The design's demo (TD-07 §11.2): a local place, a story, the day's
  // programme and where things happen. Shown in the editor and on the
  // design's own demo page; never saved as the couple's content (INV-401).
  defaultItems: {
    eventDetails: [
      { type: 'CHURCH', time: '16:00', eventDate: '', location: { latitude: 42.0069, longitude: 20.9715 } },
      { type: 'RECEPTION', time: '19:00', eventDate: '', location: { latitude: 42.0069, longitude: 20.9715 } },
    ],
    agenda: [
      { type: 'START_GROOM', time: '13:30', description: 'Домот на младоженецот' },
      { type: 'START_BRIDE', time: '14:30', description: 'Домот на невестата' },
      { type: 'CHURCH', time: '16:00', description: 'Црква „Св. Кирил и Методиј“' },
      { type: 'CEREMONY', time: '17:30', description: 'Вила „Сонце“' },
      { type: 'RECEPTION', time: '19:00', description: 'Вила „Сонце“' },
      { type: 'FIRST_DANCE', time: '21:00', description: '' },
    ],
    ourStory: [
      { type: 'HOW_WE_MET', description: 'Скијање на Попова Шапка и случаен пад точно пред неговите нозе.', storyDate: '2019', imageUrl: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=600&h=400&fit=crop' },
      { type: 'FIRST_DATE', description: 'Топол чај во Шарената џамија и долга прошетка покрај Пена.', storyDate: '2019', imageUrl: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=600&h=400&fit=crop' },
      { type: 'PROPOSAL', description: 'На врвот на Шар Планина, на изгрејсонце, со термос и прстен.', storyDate: '2025', imageUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=600&h=400&fit=crop' },
    ],
  },

  // The examples this design shipped with before TD-07: old drafts may still
  // hold them, and they must stay recognised as examples (INV-401).
  legacyDefaultItems: LEGACY_DEFAULT_ITEMS,
};
