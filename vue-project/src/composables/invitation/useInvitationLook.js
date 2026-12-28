import { computed } from 'vue';
import { DEFAULT_ENTRY, normalizeEntry } from '@/config/entryCatalog.js';
import { trackOfTheme } from '@/config/musicTracks.js';
import { signOfTheme } from '@/config/signLooks.js';
import { readableText } from '@/utils/contrast.js';
import {
  getDraftTheme, setDraftTheme,
  getDraftSectionState, setDraftSectionState,
} from '@/store/invitationDraft.store';
import { isAuthenticated } from '@/services/auth.service';

/* ------------------------------------------------------------------ */
/*  Constants                                                         */
/* ------------------------------------------------------------------ */

export const SHADOW_MAP = {
  none: 'none',
  subtle: '0px 4px 20px rgba(0,0,0,0.08)',
  medium: '0px 6px 24px rgba(0,0,0,0.12)',
  strong: '0px 10px 40px rgba(0,0,0,0.18)',
};

export const SPACING_MAP = {
  compact:  { section: '48px 16px',  gap: '24px', cardPadding: '20px' },
  balanced: { section: '80px 24px',  gap: '32px', cardPadding: '32px' },
  spacious: { section: '120px 32px', gap: '48px', cardPadding: '40px' },
};

/**
 * The invitation's look (TD-06 §9): colours, fonts, the opening animation,
 * the section families, and the style kept in the local draft.
 *
 * @param ctx the invitation's shared context (useWeddingInvitation)
 */
/**
 * A design opened as a plain example ("Open example" in the catalogue, a
 * design link): no event, not the editor, no draft preview. It shows the
 * design's own demo couple and look, never the names or colours kept in this
 * browser from the person's own draft or basics (QA 24.12).
 */
function isCatalogueExampleRoute(query) {
  return !query.eventId && query.edit !== 'true' && query.new !== '1' && query.preview !== '1';
}

export function createInvitationLook(ctx) {
  const {
    t, route, markDirty, editEventId, showEntry,
    entryType, entryDesign, musicTrack, signLook, scratchDate, heroFamily, detailsFamily, scheduleFamily, storyFamily,
    rootBg, palette, fonts, buttonStyle, cardStyle, spacingPreset, rsvpConfig,
    getSectionState, loadSectionState,
  } = ctx;
  const isCatalogueExample = () => isCatalogueExampleRoute(route.query || {});

  function onHeroFamilyChange(family) {
    heroFamily.value = family;
    markDirty();
  }
  function onDetailsFamilyChange(family) {
    detailsFamily.value = family;
    markDirty();
  }
  function onScheduleFamilyChange(family) {
    scheduleFamily.value = family;
    markDirty();
  }
  function onStoryFamilyChange(family) {
    storyFamily.value = family;
    markDirty();
  }

  /* ---- Color fields ---------------------------------------------- */
  const COLOR_FIELDS = [
    { key: 'accent',    label: t('editSection.accentColor') },
    { key: 'secondary', label: t('editSection.secondaryColor') },
    { key: 'text',      label: t('editSection.textColor') },
  ];

  const colorFields = computed(() =>
    COLOR_FIELDS.map(f => ({ ...f, value: palette[f.key] }))
  );

  /* ---- Shadows computed ------------------------------------------ */
  const shadows = computed(() => ({
    card:      SHADOW_MAP[cardStyle.cardShadow],
    cardHover: cardStyle.cardShadow === 'none' ? 'none' : SHADOW_MAP.medium,
  }));

  /* ---- Derived card bg (always contrasts with section bg) -------- */
  function hexToHsl(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return [h * 360, s * 100, l * 100];
  }

  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const a = s * Math.min(l, 1 - l);
    const f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }

  /** Make card bg visibly different from section bg */
  const contrastCardBg = computed(() => {
    const bg = cardStyle.sectionBg || '#f9fafb';
    try {
      const [h, s, l] = hexToHsl(bg);
      // Dark theme: cards lighter; Light theme: cards slightly different
      if (l < 25) return hslToHex(h, s, Math.min(l + 6, 100));
      return hslToHex(h, Math.max(s - 5, 0), Math.max(l - 4, 0));
    } catch { return cardStyle.cardBg || '#ffffff'; }
  });

  /** Contrast text color: light text on dark bg, dark text on light bg */
  function contrastText(hex) {
    if (!hex || !hex.startsWith('#') || hex.length < 7) return '#1f2937';
    try {
      const [, , l] = hexToHsl(hex);
      return l < 45 ? '#F7F2E8' : '#1f2937';
    } catch { return '#1f2937'; }
  }

  /** Muted/secondary text: slightly transparent version of the contrast text */
  function contrastMuted(hex) {
    if (!hex || !hex.startsWith('#') || hex.length < 7) return '#6b7280';
    try {
      const [, , l] = hexToHsl(hex);
      return l < 45 ? '#c8c3b8' : '#6b7280';
    } catch { return '#6b7280'; }
  }

  /** Badge/pill background: accent-tinted for light themes, lighter for dark */
  function badgeBg(hex) {
    if (!hex || !hex.startsWith('#') || hex.length < 7) return accentTint();
    try {
      const [h, s, l] = hexToHsl(hex);
      if (l < 45) return hslToHex(h, Math.max(s - 5, 0), Math.min(l + 12, 100));
      return accentTint();
    } catch { return accentTint(); }
  }

  /** Subtle card/item bg: same hue as section, just slightly lighter */
  function lighterBg(hex) {
    if (!hex || !hex.startsWith('#') || hex.length < 7) return '#ffffff';
    try {
      const [h, s, l] = hexToHsl(hex);
      if (l < 45) return hslToHex(h, Math.max(s - 5, 0), Math.min(l + 8, 100));
      return hslToHex(h, s, Math.min(l + 3, 100));
    } catch { return '#ffffff'; }
  }

  /** Border color: subtle, semi-transparent on both dark and light themes */
  function borderColor(hex) {
    if (!hex || !hex.startsWith('#') || hex.length < 7) return '#e5e5e5';
    try {
      const [, , l] = hexToHsl(hex);
      return l < 45 ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.12)';
    } catch { return '#e5e5e5'; }
  }

  function accentTint() {
    try {
      const [h, s] = hexToHsl(palette.accent || '#c8a24d');
      return hslToHex(h, Math.min(s * 0.4, 30), 92);
    } catch { return '#f6f1e3'; }
  }

  /* ---- Root style computed --------------------------------------- */
  /** Derive a muted version of the master text color (lower opacity feel) */
  function mutedText(hex) {
    if (!hex || !hex.startsWith('#') || hex.length < 7) return '#6b7280';
    try {
      const [h, s, l] = hexToHsl(hex);
      // Push lightness toward middle: dark text → lighten, light text → darken slightly
      if (l < 50) return hslToHex(h, Math.max(s - 15, 0), Math.min(l + 25, 70));
      return hslToHex(h, Math.max(s - 10, 0), Math.max(l - 15, 40));
    } catch { return '#6b7280'; }
  }

  const rootStyle = computed(() => {
    const textMuted = mutedText(palette.text);
    return {
      '--root-bg':            rootBg.value,
      '--font-heading':       fonts.heading,
      '--font-body':          fonts.body,
      '--theme-accent':       palette.accent,
      '--theme-secondary':    palette.secondary,
      '--theme-text':         palette.text,
      '--theme-text-muted':   textMuted,
      '--section-text':       palette.text,
      '--section-text-muted': textMuted,
      '--card-text':          palette.text,
      '--card-text-muted':    textMuted,
      '--badge-bg':           badgeBg(rootBg.value),
      '--badge-bg-alt':       badgeBg(cardStyle.sectionBg || rootBg.value),
      '--badge-text':         palette.text,
      '--badge-text-alt':     palette.text,
      '--item-bg':            lighterBg(rootBg.value),
      '--item-bg-alt':        lighterBg(cardStyle.sectionBg || rootBg.value),
      '--border-color':       borderColor(rootBg.value),
      '--btn-bg':             buttonStyle.bg,
      // Never a pale label on a pale button (TD-07 §11.4).
      '--btn-text':           readableText(buttonStyle.bg, buttonStyle.text),
      '--btn-radius':         buttonStyle.radius,
      '--section-bg':         cardStyle.sectionBg,
      '--card-bg':            contrastCardBg.value,
      '--card-shadow':        SHADOW_MAP[cardStyle.cardShadow],
      '--card-radius':        cardStyle.cardRadius,
      '--card-border-width':  cardStyle.cardBorder,
      '--section-padding':    SPACING_MAP[spacingPreset.value].section,
      '--content-gap':        SPACING_MAP[spacingPreset.value].gap,
      '--card-padding':       SPACING_MAP[spacingPreset.value].cardPadding,
    };
  });

  /* ================================================================ */
  /*  Font utilities                                                  */
  /* ================================================================ */

  function extractFontName(cssFontFamily) {
    return cssFontFamily.replace(/^'|'.*$/g, '');
  }

  function loadGoogleFont(name) {
    const url = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, '+')}:wght@400;500;600;700&display=swap`;
    if (!document.querySelector(`link[href="${url}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = url;
      document.head.appendChild(link);
    }
  }

  /* ================================================================ */
  /*  Event handlers                                                  */
  /* ================================================================ */

  function onEntryChange({ type, design }) {
    const changed = entryType.value !== type || entryDesign.value !== design;
    entryType.value = type;
    entryDesign.value = design;
    if (changed) showEntry.value = true;
    markDirty();
  }

  function onMusicChange(id) {
    if (musicTrack.value === id) return;
    musicTrack.value = id;
    markDirty();
  }

  function onSignChange(look) {
    if (signLook.value === look) return;
    signLook.value = look;
    markDirty();
  }

  function onScratchDateChange(on) {
    if (scratchDate.value === on) return;
    scratchDate.value = on;
    markDirty();
  }

  function onColorsChange(colors) {
    Object.assign(palette, colors);
    markDirty();
  }

  function onFontsChange({ heading, body }) {
    const headingCss = `'${heading}', ${/Script|Vibes|Brush|Parisienne/.test(heading) ? 'cursive' : 'serif'}`;
    fonts.heading = headingCss;
    fonts.body = `'${body}', sans-serif`;
    loadGoogleFont(heading);
    loadGoogleFont(body);
    markDirty();
  }

  /* ================================================================ */
  /*  Draft save / load                                               */
  /* ================================================================ */

  function saveThemeToDraft() {
    if (!isAuthenticated() || !editEventId.value) {
      ctx.mirrorBasicsToOnboarding();
      setDraftTheme({
        // TD-06 О1: the design this look belongs to.
        design:        route.params.design || route.query.design || null,
        info:          ctx.draftInfo(),
        rootBg:        rootBg.value,
        palette:       { ...palette },
        fonts:         { ...fonts },
        buttonStyle:   { ...buttonStyle },
        cardStyle:     { ...cardStyle },
        spacingPreset: spacingPreset.value,
        music:         musicTrack.value ? { track: musicTrack.value } : null,
        sign:          signLook.value || null,
        scratchDate:   scratchDate.value || null,
        rsvpConfig:    { ...rsvpConfig },
        heroFamily:    heroFamily.value,
        detailsFamily: detailsFamily.value,
        scheduleFamily: scheduleFamily.value,
        storyFamily:   storyFamily.value,
      });
      setDraftSectionState(getSectionState());
    }
  }

  /**
   * Puts a saved look back (TD-06 О1): what the theme has, nothing else — a
   * key it does not have keeps the design's value. `families`: the builder's
   * section layouts too.
   */
  function applySavedLook(theme, { families = false } = {}) {
    if (!theme) return;
    if (theme.palette) Object.assign(palette, theme.palette);
    if (theme.fonts) {
      Object.assign(fonts, theme.fonts);
      loadGoogleFont(extractFontName(fonts.heading || ''));
      loadGoogleFont(extractFontName(fonts.body || ''));
    }
    if (theme.rootBg)        rootBg.value = theme.rootBg;
    if (theme.buttonStyle)   Object.assign(buttonStyle, theme.buttonStyle);
    if (theme.cardStyle)     Object.assign(cardStyle, theme.cardStyle);
    if (theme.spacingPreset) spacingPreset.value = theme.spacingPreset;
    if (!families) return;
    if (theme.heroFamily) heroFamily.value = theme.heroFamily;
    if (theme.detailsFamily) detailsFamily.value = theme.detailsFamily;
    if (theme.scheduleFamily) scheduleFamily.value = theme.scheduleFamily;
    if (theme.storyFamily) storyFamily.value = theme.storyFamily;
  }

  function loadThemeFromDraft(invConfig) {
    let theme, rsvpData, entry, sectionState;
    // The design the look was saved with (unknown: taken as this one).
    let savedFor = null;

    if (invConfig) {
      // Authenticated: from BE event DTO
      theme    = invConfig.theme;
      rsvpData = invConfig.rsvpConfig;
      entry    = invConfig.entry;
      savedFor = invConfig.invitationName || null;
      if (invConfig.sectionOrder) {
        const order = Object.entries(invConfig.sectionOrder)
          .sort(([, a], [, b]) => a - b)
          .map(([k]) => k);
        sectionState = {
          order,
          visibility: invConfig.sectionVisibility || {},
          layouts:    invConfig.sectionLayouts || {},
        };
      }
    } else if ((!isAuthenticated() || !editEventId.value) && !isCatalogueExample()) {
      // Guest (or a new event not created yet): from localStorage draft
      theme        = getDraftTheme();
      sectionState = getDraftSectionState();
      savedFor     = theme?.design || null;
      // The couple's details of the draft (useInvitationContent).
      ctx.restoreDraftInfo(theme);
    }

    const currentDesign = route.params.design || route.query.design;
    const isBuilder = currentDesign === 'my-wedding';

    // TD-06 О1: the saved look (colours, fonts, opening animation) comes back
    // for every design; without a saved look the design's own stays. The
    // section families (layouts) are the builder's only. A ready-made design
    // takes only a look saved with it (a draft's look from another design, or
    // the event opened in another design, keeps that design's own).
    const ownLook = isBuilder || !savedFor || savedFor === currentDesign;
    if (theme && ownLook) applySavedLook(theme, { families: isBuilder });
    if (theme) {
      musicTrack.value = trackOfTheme(theme);
      signLook.value = signOfTheme(theme);
      scratchDate.value = theme.scratchDate === true;
    }
    if (rsvpData || theme?.rsvpConfig) Object.assign(rsvpConfig, rsvpData || theme.rsvpConfig);
    if (entry && ownLook) {
      if (entry.type) ({ type: entryType.value, design: entryDesign.value } = normalizeEntry(entry));
    }
    if (sectionState) {
      loadSectionState(sectionState);
    }
  }

  /* ================================================================ */
  /*  Reset preset (when navigating between designs)                  */
  /* ================================================================ */

  // INV-203: a design is only the look. Each design's style as it was left in
  // this visit (colours, fonts, layouts, opening), so switching back to a
  // design brings back what was changed there.
  const styleByDesign = new Map();

  function captureStyle() {
    return JSON.parse(JSON.stringify({
      rootBg: rootBg.value, palette, fonts, buttonStyle, cardStyle,
      spacingPreset: spacingPreset.value,
      entryType: entryType.value, entryDesign: entryDesign.value,
      heroFamily: heroFamily.value, detailsFamily: detailsFamily.value,
      scheduleFamily: scheduleFamily.value, storyFamily: storyFamily.value,
    }));
  }

  function applyStyle(s) {
    rootBg.value = s.rootBg;
    Object.assign(palette, s.palette);
    Object.assign(fonts, s.fonts);
    Object.assign(buttonStyle, s.buttonStyle);
    Object.assign(cardStyle, s.cardStyle);
    spacingPreset.value = s.spacingPreset;
    entryType.value = s.entryType;
    entryDesign.value = s.entryDesign;
    heroFamily.value = s.heroFamily;
    detailsFamily.value = s.detailsFamily;
    scheduleFamily.value = s.scheduleFamily;
    storyFamily.value = s.storyFamily;
  }

  /**
   * Shows the invitation in another design (INV-203). Only the look changes:
   * the new preset's colours, fonts, layouts and opening (or the ones this
   * design had earlier in the visit). Names, date, place, details, programme,
   * story, photos, RSVP settings and section visibility are not touched, and
   * nothing is fetched again — a refetch would replace changes that are not
   * saved yet with the server's copy.
   *
   * @param p    the new design's preset
   * @param from the design being left (its style is remembered)
   * @param to   the design being opened
   */
  function resetToPreset(p, { from, to } = {}) {
    if (from) styleByDesign.set(from, captureStyle());
    entryType.value = p.entryType || DEFAULT_ENTRY;
    entryDesign.value = p.entryDesign || '';
    heroFamily.value = p.family || 'coastal';
    detailsFamily.value = p.family || 'coastal';
    scheduleFamily.value = p.family || 'coastal';
    storyFamily.value = p.family || 'coastal';
    rootBg.value = p.rootBg || '#fff';
    Object.assign(palette, p.palette);
    Object.assign(fonts, p.fonts);
    Object.assign(buttonStyle, p.buttonStyle);
    Object.assign(cardStyle, p.cardStyle);

    // Load fonts for new preset
    (p.fontUrls || []).forEach(href => {
      if (!document.querySelector(`link[href="${href}"]`)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        document.head.appendChild(link);
      }
    });

    const remembered = to && styleByDesign.get(to);
    if (remembered) {
      applyStyle(remembered);
      loadGoogleFont(extractFontName(fonts.heading));
      loadGoogleFont(extractFontName(fonts.body));
    }
  }

  return {
    onHeroFamilyChange, onDetailsFamilyChange, onScheduleFamilyChange, onStoryFamilyChange,
    colorFields, shadows, contrastCardBg, rootStyle,
    extractFontName, loadGoogleFont,
    onEntryChange, onMusicChange, onSignChange, onScratchDateChange, onColorsChange, onFontsChange,
    saveThemeToDraft, loadThemeFromDraft, applySavedLook,
    resetToPreset,
  };
}
