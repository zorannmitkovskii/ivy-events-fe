import { LEGACY_DEFAULT_ITEMS } from './legacyDefaultItems.js';

export default {
  id: 'coastal-breeze',
  name: 'Coastal Breeze',

  // Template family - determines which hero/schedule/story components to use
  family: 'coastal',

  // Colors
  palette: { accent: '#bfdbfe', secondary: '#fda4af', text: '#1f2937' },
  palettePresets: [
    { name: 'Ocean', colors: { accent: '#bfdbfe', secondary: '#fda4af', text: '#1f2937' } },
    { name: 'Sage', colors: { accent: '#a7f3d0', secondary: '#fecaca', text: '#1c3a2e' } },
    { name: 'Lavender', colors: { accent: '#ddd6fe', secondary: '#fed7aa', text: '#2e1065' } },
    { name: 'Golden', colors: { accent: '#fde68a', secondary: '#fecdd3', text: '#451a03' } },
    { name: 'Mauve', colors: { accent: '#fbcfe8', secondary: '#c7d2fe', text: '#3b0764' } },
  ],

  // Fonts
  fonts: { heading: "'Cormorant Garamond', serif", body: "'Montserrat', sans-serif" },
  fontUrls: [
    'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&display=swap',
    'https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&display=swap',
  ],

  // Button/card defaults
  buttonStyle: { bg: '#1f2937', text: '#ffffff', radius: '8px' },
  cardStyle: { sectionBg: '#f9fafb', cardBg: '#ffffff', cardShadow: 'subtle', cardRadius: '24px', cardBorder: '0px' },

  // Entry defaults
  entryType: 'envelop',
  entryDesign: 'white-gold-seal',

  // Root styling
  rootBg: '#fff',
  sectionBgAlt: '#f9fafb',

  // Decorative elements
  decorations: [],

  // Default content for preview
  defaultConfig: {
    brideName: 'Билјана',
    groomName: 'Зоран',
    venue: 'Летна тераса покрај езерото',
    location: 'Охрид',
    heroPhotoUrl: 'https://images.unsplash.com/photo-1583939003579-730e3918a45a?w=800&h=1200&fit=crop',
  },

  // The design's demo (TD-07 §11.2): a local place, a story, the day's
  // programme and where things happen. Shown in the editor and on the
  // design's own demo page; never saved as the couple's content (INV-401).
  defaultItems: {
    eventDetails: [
      { type: 'CHURCH', time: '16:00', eventDate: '', location: { latitude: 41.1172, longitude: 20.8016 } },
      { type: 'RECEPTION', time: '19:00', eventDate: '', location: { latitude: 41.1172, longitude: 20.8016 } },
    ],
    agenda: [
      { type: 'START_GROOM', time: '13:30', description: 'Домот на младоженецот' },
      { type: 'START_BRIDE', time: '14:30', description: 'Домот на невестата' },
      { type: 'CHURCH', time: '16:00', description: 'Црква „Св. Јован Канео“' },
      { type: 'CEREMONY', time: '17:30', description: 'Летна тераса покрај езерото' },
      { type: 'RECEPTION', time: '19:00', description: 'Летна тераса покрај езерото' },
      { type: 'FIRST_DANCE', time: '21:00', description: '' },
    ],
    ourStory: [
      { type: 'HOW_WE_MET', description: 'Се запознавме на летниот фестивал во Охрид, на истата клупа покрај езерото.', storyDate: '2018', imageUrl: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=600&h=400&fit=crop' },
      { type: 'FIRST_DATE', description: 'Прва вечера во Стариот град и прошетка до Канео на зајдисонце.', storyDate: '2019', imageUrl: 'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?w=600&h=400&fit=crop' },
      { type: 'PROPOSAL', description: 'На брод среде езерото, со прстен скриен во корпа со смокви.', storyDate: '2025', imageUrl: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=600&h=400&fit=crop' },
    ],
  },

  // The examples this design shipped with before TD-07: old drafts may still
  // hold them, and they must stay recognised as examples (INV-401).
  legacyDefaultItems: LEGACY_DEFAULT_ITEMS,
};
