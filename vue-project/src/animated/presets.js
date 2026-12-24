/** The animated designs as presets, so the app treats them as any other design. */
import { ANIMATED_DESIGNS } from './catalog.js';
import { ANIMATED_FAMILY, INTRO_ENTRY_TYPE, lookOfVariant } from './index.js';
import coastalBreeze from '@/config/designPresets/coastal-breeze.js';

const HERO = 'https://images.unsplash.com/photo-1519741497674-611481863552?w=1600&fit=crop';

export const ANIMATED_PRESETS = Object.fromEntries(Object.entries(ANIMATED_DESIGNS).map(([id, design]) => {
  const look = lookOfVariant(id, 1);
  return [id, {
    id,
    name: design.name,
    family: ANIMATED_FAMILY,
    palette: look.palette,
    // Its colourings are the four variants (variantsOf), its fonts the page's.
    palettePresets: [],
    fonts: { ...coastalBreeze.fonts },
    fontUrls: [],
    buttonStyle: { ...look.buttonStyle, radius: '8px' },
    cardStyle: { ...coastalBreeze.cardStyle, ...look.cardStyle },
    entryType: INTRO_ENTRY_TYPE,
    entryDesign: design.intros[0],
    rootBg: look.rootBg,
    sectionBgAlt: look.cardStyle.sectionBg,
    decorations: [],
    // The demo couple, place, programme and story are the shared ones.
    defaultConfig: { ...coastalBreeze.defaultConfig, heroPhotoUrl: HERO },
    defaultItems: coastalBreeze.defaultItems,
    legacyDefaultItems: coastalBreeze.legacyDefaultItems,
  }];
}));
