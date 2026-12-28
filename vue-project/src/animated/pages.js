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
 * translations are only needed (and downloaded) in Albanian and English.
 */
export function composePage(html, runtime, translations = '') {
  const inline = (js) => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`;
  let placed = false;
  return html.replace(SCRIPT_TAG, (_, file) => {
    if (file !== 'pokana') return '';
    placed = true;
    return (translations ? inline(translations) : '') + inline(runtime);
  }).replace(/^/, () => {
    if (!placed) throw new Error('animated page without its runtime');
    return '';
  });
}

async function load(pages, folder, id, lang) {
  const page = pages[`./pages/${folder}/${id}.html`];
  if (!page) throw new Error(`unknown animated page: ${folder}/${id}`);
  const [html, runtime, translations] = await Promise.all([
    page(),
    RUNTIME['./runtime/pokana.js'](),
    lang === 'mk' ? '' : RUNTIME['./runtime/prevod.js'](),
  ]);
  return composePage(html, runtime, translations);
}

export const loadDesignPage = (id, lang) => load(DESIGN_PAGES, 'designs', id, lang);
export const loadIntroPage = (id, lang) => load(INTRO_PAGES, 'intros', id, lang);

/** Starts the download; whoever needs the intro asks for it again and says if it fails. */
export function preloadIntroPage(id, lang) {
  loadIntroPage(id, lang).catch(() => {});
}
