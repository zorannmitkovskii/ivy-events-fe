/**
 * The pages themselves, each its own lazy chunk: a guest downloads only the
 * design and the intro of the invitation they open.
 */
const DESIGN_PAGES = import.meta.glob('./pages/designs/*.html', { query: '?raw', import: 'default' });
const INTRO_PAGES = import.meta.glob('./pages/intros/*.html', { query: '?raw', import: 'default' });
const RUNTIME = import.meta.glob('./runtime/*.js', { query: '?raw', import: 'default' });

const SCRIPT_TAG = /<script[^>]*\bsrc="[^"]*shared\/(pokana|prevod)\.js[^"]*"[^>]*><\/script>/g;

/**
 * A page with its runtime put in place of the collection's script tags. The
 * translations are only needed (and downloaded) in Albanian and English, the
 * sign's drawing only for an invitation that has one.
 */
export function composePage(html, runtime, translations = '', sign = '') {
  const inline = (js) => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`;
  let placed = false;
  return html.replace(SCRIPT_TAG, (_, file) => {
    if (file !== 'pokana') return '';
    placed = true;
    return (translations ? inline(translations) : '') + (sign ? inline(sign) : '') + inline(runtime);
  }).replace(/^/, () => {
    if (!placed) throw new Error('animated page without its runtime');
    return '';
  });
}

async function load(pages, folder, id, lang, signed) {
  const page = pages[`./pages/${folder}/${id}.html`];
  if (!page) throw new Error(`unknown animated page: ${folder}/${id}`);
  const [html, runtime, translations, sign] = await Promise.all([
    page(),
    RUNTIME['./runtime/pokana.js'](),
    lang === 'mk' ? '' : RUNTIME['./runtime/prevod.js'](),
    signed ? RUNTIME['./runtime/znak.js']() : '',
  ]);
  return composePage(html, runtime, translations, sign);
}

export const loadDesignPage = (id, lang, signed = false) => load(DESIGN_PAGES, 'designs', id, lang, signed);
export const loadIntroPage = (id, lang, signed = false) => load(INTRO_PAGES, 'intros', id, lang, signed);

/** Starts the download; whoever needs the intro asks for it again and says if it fails. */
export function preloadIntroPage(id, lang) {
  loadIntroPage(id, lang).catch(() => {});
}
