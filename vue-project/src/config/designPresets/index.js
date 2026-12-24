// Import all presets
import coastalBreeze from './coastal-breeze.js';
import parisianWedding from './parisian-wedding.js';
import persianWedding from './persian-wedding.js';
import elegantChateau from './elegant-chateau.js';
import modernCollage from './modern-collage.js';
import editorial from './editorial.js';
import { ANIMATED_PRESETS } from '@/animated/presets.js';

export const DESIGN_PRESETS = {
  'coastal-breeze': coastalBreeze,
  'parisian-wedding': parisianWedding,
  'persian-wedding': persianWedding,
  'elegant-chateau': elegantChateau,
  'modern-collage': modernCollage,
  'editorial': editorial,
  // The animated designs (src/animated): whole pages with an opening animation.
  ...ANIMATED_PRESETS,
};

export const DESIGN_LIST = Object.values(DESIGN_PRESETS);
export default DESIGN_PRESETS;
