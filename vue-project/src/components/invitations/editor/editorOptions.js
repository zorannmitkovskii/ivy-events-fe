/*
 * The editor's fixed choices (TD-06 §9, moved from UnifiedWeddingInvitation):
 * the theme palettes besides the design's own, the section families offered
 * in the Layout sub-tabs, and the story fields each family shows.
 */

// --- Theme palettes: original preset + 10 custom ---
// (The design's own "Original" palette is first; useInvitationEditor adds it.)
export const CUSTOM_THEME_PALETTES = [
  // Dark (3)
  { name: 'Black + Gold', accent: '#C8A24D', secondary: '#CDB27A', text: '#F7F2E8', rootBg: '#111111', cardBg: '#1A1A1A', sectionBg: '#161616', dark: true },
  { name: 'Deep Green + Gold', accent: '#C8A24D', secondary: '#C6B389', text: '#F6F1E8', rootBg: '#1C2520', cardBg: '#263129', sectionBg: '#222C25', dark: true },
  { name: 'Deep Blue + Gold', accent: '#D1A95A', secondary: '#CFBE95', text: '#F8F5EE', rootBg: '#1B2432', cardBg: '#243041', sectionBg: '#202B3A', dark: true },
  // Pastel (7)
  { name: 'Blush Pink', accent: '#EF7D92', secondary: '#7E6C70', text: '#322A2C', rootBg: '#F7EFF1', cardBg: '#F1E3E7', sectionBg: '#F4E9EC', dark: false },
  { name: 'Champagne Rose', accent: '#D9897D', secondary: '#8A736D', text: '#3A312F', rootBg: '#FAF4EE', cardBg: '#F3E6DE', sectionBg: '#F6EBE4', dark: false },
  { name: 'Sage Ivory', accent: '#A9B79A', secondary: '#6F776A', text: '#31372F', rootBg: '#F6F5EF', cardBg: '#EAE9DD', sectionBg: '#EEEDE3', dark: false },
  { name: 'Powder Blue', accent: '#7FA7C9', secondary: '#6C7885', text: '#2D3640', rootBg: '#F4F7FA', cardBg: '#E6EEF5', sectionBg: '#EBF1F7', dark: false },
  { name: 'Lavender', accent: '#A792C8', secondary: '#746E82', text: '#312E38', rootBg: '#F7F4FA', cardBg: '#ECE6F3', sectionBg: '#F0EBF6', dark: false },
  { name: 'Peach Cream', accent: '#E39B7A', secondary: '#8E7468', text: '#3B312D', rootBg: '#FFF6F0', cardBg: '#F9E7DA', sectionBg: '#FCEEE4', dark: false },
  { name: 'Taupe Rose', accent: '#D78490', secondary: '#7E6D6B', text: '#352E2D', rootBg: '#F5F2F0', cardBg: '#ECE2E1', sectionBg: '#F0E8E7', dark: false },
];

// Family options for the style pickers
export const HERO_FAMILY_OPTIONS = [
  { key: 'coastal', label: 'Split Image + Text', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="28" height="44" rx="2" fill="#d1d5db"/><rect x="34" y="8" width="26" height="6" rx="1" fill="#9ca3af"/><rect x="34" y="18" width="26" height="10" rx="1" fill="#e5e7eb"/><rect x="34" y="34" width="18" height="6" rx="1" fill="#9ca3af"/></svg>' },
  { key: 'parisian', label: 'Full Image + Overlay', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="60" height="44" rx="2" fill="#d1d5db"/><rect x="12" y="12" width="40" height="6" rx="1" fill="#9ca3af"/><rect x="16" y="22" width="32" height="4" rx="1" fill="#e5e7eb"/><rect x="20" y="32" width="24" height="6" rx="1" fill="#9ca3af"/></svg>' },
  { key: 'persian', label: 'Image + Glass Panel', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="60" height="20" rx="2" fill="#d1d5db"/><rect x="10" y="26" width="44" height="18" rx="4" fill="#e5e7eb" stroke="#9ca3af" stroke-width="1"/><rect x="18" y="30" width="28" height="4" rx="1" fill="#9ca3af"/><rect x="22" y="38" width="20" height="3" rx="1" fill="#9ca3af"/></svg>' },
  { key: 'editorial', label: 'Editorial Split', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="28" height="44" rx="2" fill="#e5e7eb"/><rect x="10" y="10" width="12" height="16" rx="1" fill="#d1d5db"/><line x1="32" y1="2" x2="32" y2="46" stroke="#d1d5db" stroke-width="1"/><rect x="36" y="6" width="20" height="3" rx="1" fill="#9ca3af"/><rect x="36" y="12" width="24" height="6" rx="1" fill="#d1d5db"/><rect x="36" y="22" width="14" height="10" rx="1" fill="#9ca3af"/><rect x="36" y="38" width="22" height="5" rx="1" fill="#9ca3af"/></svg>' },
];

export const DETAILS_FAMILY_OPTIONS = [
  { key: 'coastal', label: 'Info Cards', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="4" width="18" height="18" rx="2" fill="#d1d5db"/><rect x="23" y="4" width="18" height="18" rx="2" fill="#d1d5db"/><rect x="44" y="4" width="18" height="18" rx="2" fill="#d1d5db"/><rect x="12" y="28" width="40" height="6" rx="1" fill="#e5e7eb"/></svg>' },
  { key: 'parisian', label: 'Elegant Timeline', diagram: '<svg viewBox="0 0 64 48"><line x1="32" y1="4" x2="32" y2="44" stroke="#9ca3af" stroke-width="1"/><rect x="4" y="6" width="24" height="14" rx="2" fill="#d1d5db"/><rect x="36" y="14" width="24" height="14" rx="2" fill="#d1d5db"/><rect x="4" y="32" width="24" height="14" rx="2" fill="#d1d5db"/></svg>' },
  { key: 'persian', label: 'Glass Panels', diagram: '<svg viewBox="0 0 64 48"><rect x="4" y="4" width="56" height="18" rx="4" fill="#e5e7eb" stroke="#9ca3af" stroke-width="1"/><rect x="12" y="8" width="20" height="4" rx="1" fill="#9ca3af"/><rect x="12" y="14" width="30" height="3" rx="1" fill="#d1d5db"/><rect x="4" y="26" width="56" height="18" rx="4" fill="#e5e7eb" stroke="#9ca3af" stroke-width="1"/><rect x="12" y="30" width="20" height="4" rx="1" fill="#9ca3af"/><rect x="12" y="36" width="30" height="3" rx="1" fill="#d1d5db"/></svg>' },
  { key: 'chateau', label: 'Split Cards', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="28" height="20" rx="2" fill="#d1d5db"/><rect x="34" y="2" width="28" height="20" rx="2" fill="#e5e7eb"/><rect x="2" y="26" width="28" height="20" rx="2" fill="#e5e7eb"/><rect x="34" y="26" width="28" height="20" rx="2" fill="#d1d5db"/></svg>' },
  { key: 'collage', label: 'Photo Collage', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="18" height="20" rx="2" fill="#d1d5db"/><rect x="23" y="2" width="18" height="20" rx="2" fill="#d1d5db"/><rect x="44" y="2" width="18" height="20" rx="2" fill="#d1d5db"/><rect x="8" y="26" width="48" height="6" rx="1" fill="#e5e7eb"/><rect x="12" y="36" width="40" height="6" rx="1" fill="#e5e7eb"/></svg>' },
  { key: 'editorial', label: 'Minimal Cards', diagram: '<svg viewBox="0 0 64 48"><rect x="4" y="4" width="56" height="8" rx="1" fill="#e5e7eb"/><line x1="24" y1="4" x2="24" y2="12" stroke="#d1d5db"/><rect x="4" y="16" width="56" height="8" rx="1" fill="#e5e7eb"/><line x1="24" y1="16" x2="24" y2="24" stroke="#d1d5db"/><rect x="4" y="28" width="56" height="8" rx="1" fill="#e5e7eb"/></svg>' },
];

export const SCHEDULE_FAMILY_OPTIONS = [
  { key: 'coastal', label: 'Card List', diagram: '<svg viewBox="0 0 64 48"><rect x="4" y="4" width="56" height="10" rx="2" fill="#d1d5db"/><rect x="4" y="18" width="56" height="10" rx="2" fill="#d1d5db"/><rect x="4" y="32" width="56" height="10" rx="2" fill="#d1d5db"/></svg>' },
  { key: 'parisian', label: 'Alternating Timeline', diagram: '<svg viewBox="0 0 64 48"><line x1="32" y1="4" x2="32" y2="44" stroke="#9ca3af" stroke-width="2"/><rect x="4" y="6" width="24" height="10" rx="2" fill="#d1d5db"/><rect x="36" y="20" width="24" height="10" rx="2" fill="#d1d5db"/><rect x="4" y="34" width="24" height="10" rx="2" fill="#d1d5db"/></svg>' },
  { key: 'persian', label: 'Vertical Pills', diagram: '<svg viewBox="0 0 64 48"><line x1="12" y1="4" x2="12" y2="44" stroke="#9ca3af" stroke-width="2"/><circle cx="12" cy="10" r="4" fill="#d1d5db"/><rect x="20" y="6" width="40" height="8" rx="2" fill="#e5e7eb"/><circle cx="12" cy="26" r="4" fill="#d1d5db"/><rect x="20" y="22" width="40" height="8" rx="2" fill="#e5e7eb"/><circle cx="12" cy="42" r="4" fill="#d1d5db"/><rect x="20" y="38" width="40" height="8" rx="2" fill="#e5e7eb"/></svg>' },
  { key: 'collage', label: 'Horizontal Timeline', diagram: '<svg viewBox="0 0 64 48"><line x1="4" y1="24" x2="60" y2="24" stroke="#9ca3af" stroke-width="2"/><circle cx="12" cy="24" r="4" fill="#d1d5db"/><circle cx="32" cy="24" r="4" fill="#d1d5db"/><circle cx="52" cy="24" r="4" fill="#d1d5db"/><rect x="4" y="6" width="16" height="10" rx="1" fill="#e5e7eb"/><rect x="24" y="6" width="16" height="10" rx="1" fill="#e5e7eb"/><rect x="44" y="6" width="16" height="10" rx="1" fill="#e5e7eb"/></svg>' },
  { key: 'editorial', label: 'Table Rows', diagram: '<svg viewBox="0 0 64 48"><rect x="4" y="4" width="56" height="8" rx="1" fill="#e5e7eb"/><line x1="24" y1="4" x2="24" y2="12" stroke="#d1d5db"/><rect x="4" y="16" width="56" height="8" rx="1" fill="#e5e7eb"/><line x1="24" y1="16" x2="24" y2="24" stroke="#d1d5db"/><rect x="4" y="28" width="56" height="8" rx="1" fill="#e5e7eb"/><line x1="24" y1="28" x2="24" y2="36" stroke="#d1d5db"/><rect x="4" y="40" width="56" height="8" rx="1" fill="#e5e7eb"/><line x1="24" y1="40" x2="24" y2="48" stroke="#d1d5db"/></svg>' },
];

// Story field config per family — controls which fields show in Our Story editor
export const STORY_FIELD_CONFIGS = {
  // coastal: photo grid cards → title + description + image
  coastal: { title: { show: true, required: true }, type: { show: false }, description: { show: true, required: false }, date: { show: false }, imageUrl: { show: true, required: true } },
  // parisian: image + paragraphs → only description (as paragraph text)
  parisian: { title: { show: false }, type: { show: false }, description: { show: true, required: true, label: 'editOurStory.paragraph' }, date: { show: false }, imageUrl: { show: false } },
  // persian: story cards (title + text) → title + description, no image
  persian: { title: { show: false }, type: { show: true, required: true }, description: { show: true, required: true }, date: { show: false }, imageUrl: { show: false } },
  // collage: story grid → title + description + image
  collage: { title: { show: true, required: true }, type: { show: false }, description: { show: true, required: false }, date: { show: false }, imageUrl: { show: true, required: false } },
  // chateau: slider cards → title + description + image
  chateau: { title: { show: true, required: true }, type: { show: false }, description: { show: true, required: false }, date: { show: false }, imageUrl: { show: true, required: false } },
  // editorial: chapters → title + date label + description text
  editorial: { title: { show: true, required: true }, type: { show: false }, description: { show: true, required: true }, date: { show: true }, imageUrl: { show: false } },
  // animated pages: chapters → title, year and text
  animated: { title: { show: true, required: true }, type: { show: false }, description: { show: true, required: true }, date: { show: true }, imageUrl: { show: false } },
};

export const STORY_FAMILY_OPTIONS = [
  { key: 'coastal', label: 'Photo Grid', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="18" height="20" rx="2" fill="#d1d5db"/><rect x="23" y="2" width="18" height="20" rx="2" fill="#d1d5db"/><rect x="44" y="2" width="18" height="20" rx="2" fill="#d1d5db"/><rect x="2" y="26" width="60" height="4" rx="1" fill="#e5e7eb"/><rect x="2" y="34" width="60" height="4" rx="1" fill="#e5e7eb"/></svg>' },
  { key: 'parisian', label: 'Image + Story Text', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="28" height="44" rx="2" fill="#d1d5db"/><rect x="34" y="4" width="26" height="6" rx="1" fill="#9ca3af"/><rect x="34" y="14" width="26" height="16" rx="1" fill="#e5e7eb"/><rect x="34" y="34" width="18" height="6" rx="1" fill="#9ca3af"/></svg>' },
  { key: 'persian', label: 'Photo Grid + Text', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="28" height="20" rx="2" fill="#d1d5db"/><rect x="34" y="2" width="28" height="20" rx="2" fill="#d1d5db"/><rect x="2" y="26" width="28" height="20" rx="2" fill="#d1d5db"/><rect x="34" y="26" width="28" height="20" rx="2" fill="#d1d5db"/></svg>' },
  { key: 'editorial', label: 'Chapters + Photos', diagram: '<svg viewBox="0 0 64 48"><rect x="2" y="2" width="28" height="12" rx="1" fill="#9ca3af"/><rect x="2" y="16" width="28" height="6" rx="1" fill="#e5e7eb"/><rect x="34" y="2" width="28" height="12" rx="1" fill="#9ca3af"/><rect x="34" y="16" width="28" height="6" rx="1" fill="#e5e7eb"/><rect x="2" y="28" width="14" height="18" rx="2" fill="#d1d5db"/><rect x="18" y="28" width="14" height="18" rx="2" fill="#d1d5db"/><rect x="34" y="28" width="14" height="18" rx="2" fill="#d1d5db"/><rect x="50" y="28" width="14" height="18" rx="2" fill="#d1d5db"/></svg>' },
];
