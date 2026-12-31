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
 * sign's drawing and the scratch layer only for an invitation that has them.
 */
export function composePage(html, runtime, translations = '', sign = '', scratch = '') {
  const inline = (js) => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`;
  let placed = false;
  return html.replace(SCRIPT_TAG, (_, file) => {
    if (file !== 'pokana') return '';
    placed = true;
    return (translations ? inline(translations) : '') + (sign ? inline(sign) : '') + inline(runtime) + (scratch ? inline(scratch) : '');
  }).replace(/^/, () => {
    if (!placed) throw new Error('animated page without its runtime');
    return '';
  });
}

async function load(pages, folder, id, lang, signed, scratched) {
  const page = pages[`./pages/${folder}/${id}.html`];
  if (!page) throw new Error(`unknown animated page: ${folder}/${id}`);
  const [html, runtime, translations, sign, scratch] = await Promise.all([
    page(),
    RUNTIME['./runtime/pokana.js'](),
    lang === 'mk' ? '' : RUNTIME['./runtime/prevod.js'](),
    signed ? RUNTIME['./runtime/znak.js']() : '',
    scratched ? RUNTIME['./runtime/grebi.js']() : '',
  ]);
  return composePage(html, runtime, translations, sign, scratch);
}

export const loadDesignPage = (id, lang, signed = false, scratched = false) => load(DESIGN_PAGES, 'designs', id, lang, signed, scratched);
/*
 * The collection's button says only "Skip", each page in a place of its own, some
 * over the greeting. Here it says what is skipped, and stands in the row of the
 * language switch, on the other side: two lines when the words need them.
 */
const SKIP_ROW = `<style>#skip{position:fixed!important;top:calc(10px + env(safe-area-inset-top))!important;left:calc(10px + env(safe-area-inset-left))!important;right:auto!important;bottom:auto!important;margin:0!important;transform:none;z-index:90!important;box-sizing:border-box;min-height:44px!important;max-width:calc(100vw - 166px)!important;padding:4px 14px!important;font-size:13px!important;line-height:1.15!important;letter-spacing:0!important;text-transform:none!important;text-align:center;white-space:normal!important}</style>`;
const nameSkip = (html) => html.replace('>Прескокни</button>', '>Прескокни анимација</button>').replace('</head>', () => `${SKIP_ROW}</head>`);
export const loadIntroPage = async (id, lang, signed = false) => nameSkip(await load(INTRO_PAGES, 'intros', id, lang, signed));

/** Starts the download; whoever needs the intro asks for it again and says if it fails. */
export function preloadIntroPage(id, lang) {
  loadIntroPage(id, lang).catch(() => {});
}
