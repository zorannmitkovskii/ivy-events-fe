/* Заедничка основа за сите entry-а и покани во колекцијата.
   Податоците на парот се на ЕДНО место (POKANA.data); страниците ги пополнуваат од тука.
   Слика: POKANA.photo() дава URL на насловната слика или null („без слика“),
          POKANA.photos() дава листа за галерија ([] кога е „без слика“). */
(function () {
  const U = (id, w) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w || 1600}&q=72`;
  // 6-те лиценцирани (Unsplash) фотографии што IvyEvents веќе ги користи
  const PHOTO_IDS = [
    'photo-1519741497674-611481863552',
    'photo-1583939003579-730e3918a45a',
    'photo-1606800052052-a08af7148866',
    'photo-1522673607200-164d1b6ce486',
    'photo-1591604466107-ec97de577aff',
    'photo-1516589178581-6cd7833ae3b2'
  ];

  // Контекст од домаќинот (IvyEvents): frameElement.__ivy. Сам за себе (колекцијата) сè доаѓа од URL.
  let ctx = null;
  try { ctx = (window.frameElement && window.frameElement.__ivy) || null; } catch (e) { ctx = null; }

  let data = {
    bride: 'Ива', groom: 'Петар', initials: ['И', 'П'],
    dateISO: '2027-09-18T12:00:00+02:00',
    weekday: 'Сабота', day: '18', month: 'септември', monthShort: 'СЕП', year: '2027',
    dateText: 'Сабота · 18 септември 2027', dateNum: '18 · 09 · 2027',
    place: 'Скопје', venue: 'Ресторан покрај Вардар', rsvpBy: '1 август 2027',
    program: [
      { time: '12:00', title: 'Граѓански брак', where: 'Општина Центар, Скопје', s: '20270918T100000Z', e: '20270918T110000Z' },
      { time: '13:30', title: 'Црковен венчален обред', where: 'Соборен храм „Св. Климент Охридски“, Скопје', s: '20270918T113000Z', e: '20270918T123000Z' },
      { time: '19:00', title: 'Свадбена веселба', where: 'Ресторан покрај Вардар, Скопје', s: '20270918T170000Z', e: '20270918T230000Z' }
    ],
    story: [
      { yr: '2019', title: 'Првата средба', text: 'Едно летно попладне на кејот во Охрид, иста клупа, ист залез и разговор што траеше до полноќ.' },
      { yr: '2022', title: 'Заеднички дом', text: 'Мал стан во Скопје, многу книги, едно маче и недела наутро секогаш со кафе на балконот.' },
      { yr: '2026', title: 'Да', text: 'На истата клупа во Охрид, на истиот залез. Одговорот беше пред прашањето да заврши.' }
    ],
    details: [
      { title: 'Облекување', text: 'Свечено. Нежни бои добредојдени, белата ја оставаме за невестата.' },
      { title: 'Паркинг', text: 'Бесплатен паркинг покрај ресторанот, од 18:30.' },
      { title: 'Подарок', text: 'Најголем подарок ни е вашето присуство.' }
    ]
  };
  if (ctx && ctx.data) data = ctx.data;
  data.names = data.groom ? `${data.bride} & ${data.groom}` : data.bride;
  // детски роденден: име на славеникот и колку години полни (празно ако не е внесено)
  if (!data.name) data.name = data.bride || '';
  data.age = data.age == null ? '' : String(data.age).trim();
  // роденден за возрасни, изведено од годините: ageOrd „40-ти“ (mk) / „40th“ (en) / „40“ (sq); ageWord „години“ или „година“ (21, 31 …);
  // born = годината на раѓање (година на настанот - години), '' ако не се знае
  (function () {
    const n = parseInt(data.age, 10), ok = n > 0 && String(n) === data.age, L = (ctx && ctx.lang) || new URLSearchParams(location.search).get('lang') || 'mk';
    const d = n % 10, t = n % 100, teen = t >= 11 && t <= 19;
    const mk = teen ? 'ти' : d === 1 ? 'ви' : d === 2 ? 'ри' : d === 7 || d === 8 ? 'ми' : 'ти';
    const en = teen ? 'th' : d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th';
    data.ageOrd = !ok ? '' : L === 'en' ? n + en : L === 'sq' ? String(n) : n + '-' + mk;
    data.ageWord = !ok ? '' : L === 'en' ? (n === 1 ? 'year' : 'years') : L === 'sq' ? 'vjet' : (d === 1 && !teen ? 'година' : 'години');
    const y = parseInt(data.year, 10) || parseInt(String(data.dateISO || '').slice(0, 4), 10);
    data.born = ok && y ? String(y - n) : '';
  })();

  /* Знакот со иницијали (shared/znak.js, вчитан само кога парот го избрал). Место во страницата: data-znak="<ширина>";
     буквите се тогаш заменети со знакот, во бојата и фонтот на елементот. data-znak-fol: елемент со фолија (background-clip:text).
     За платна: paintSign(g,{cx,cy,size,font}) враќа false кога нема знак, па останува цртањето на буквите. */
  const INI = (data.initials || []).filter(Boolean).slice(0, 2);
  const sign = ctx && ctx.sign && window.ZNAK && INI.length && window.ZNAK.LOOKS.includes(ctx.sign) ? ctx.sign : '';
  const signOpt = o => Object.assign({ look: sign, ini: INI }, o);
  const paintSign = (g, o) => !!sign && window.ZNAK.paint(g, signOpt(o));
  const signFont = (font, fn) => { try { document.fonts.load(font.replace('$', '60px'), INI.join('') + 'Н').then(fn, () => {}); } catch (e) { /* останува првото цртање */ } };
  let signNo = 0;
  function signSvg(o) {
    if (!sign) return '';
    const id = 'z' + (++signNo), box = o.width ? ` x="${o.x}" y="${o.y}" width="${o.width}" height="${o.width}"` : '';
    const make = () => window.ZNAK.svg(signOpt({ font: o.font, attrs: ` data-z="${id}"${box}${o.color ? ` style="color:${o.color}"` : ''}` }));
    signFont(o.font, () => document.querySelectorAll(`[data-z="${id}"]`).forEach(e => { e.outerHTML = make(); }));
    return make();
  }
  function signs() {
    if (!sign) return;
    document.querySelectorAll('[data-znak]:not(.so-znak)').forEach(el => {
      const cs = getComputedStyle(el), font = `${cs.fontStyle} ${cs.fontWeight} $ ${cs.fontFamily}`, width = el.dataset.znak;
      let draw;
      if ('znakFol' in el.dataset) {
        const i = document.createElement('i'), c = document.createElement('canvas');
        for (const k of ['backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat', 'backgroundBlendMode']) i.style[k] = cs[k];
        i.style.cssText += `;display:block;width:${width};aspect-ratio:1`;
        c.width = c.height = 640;
        el.style.background = 'none'; el.style.padding = '0'; el.style.display = 'inline-block';
        el.replaceChildren(i);
        draw = () => {
          const g = c.getContext('2d'); g.clearRect(0, 0, 640, 640);
          paintSign(g, { font, cx: 320, cy: 320, size: 640 });
          i.style.webkitMask = i.style.mask = `url(${c.toDataURL()}) center/100% 100% no-repeat`;
        };
      } else {
        // text-shadow не важи за SVG: истите сенки како filter
        const shade = cs.textShadow && cs.textShadow !== 'none' ? cs.textShadow.split(/,(?![^(]*\))/).map(s => `drop-shadow(${s.trim()})`).join(' ') : '';
        draw = () => { el.innerHTML = window.ZNAK.svg(signOpt({ font })); const s = el.firstChild.style; s.width = width; s.height = 'auto'; s.flex = 'none'; s.display = 'block'; s.margin = 'auto'; if (shade) { s.filter = shade; s.overflow = 'visible'; } };
      }
      el.classList.add('so-znak'); draw(); signFont(font, draw);
    });
  }
  document.addEventListener('DOMContentLoaded', signs);

  const qs = new URLSearchParams(location.search);
  const g = (qs.get('g') || '').trim().slice(0, 60);
  const LANG = (ctx && ctx.lang) || qs.get('lang') || 'mk';
  document.documentElement.lang = LANG;
  // превод: клуч е македонскиот текст; shared/prevod.js -> window.PREVOD = { 'Програма': ['Programi', 'Programme'] }
  function tr(t) {
    if (LANG === 'mk') return t;
    const e = (window.PREVOD || {})[String(t).replace(/\s+/g, ' ').trim()];
    return e ? e[LANG === 'sq' ? 0 : 1] : t;
  }
  function trNode(root) {
    if (LANG === 'mk' || !root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
    while (w.nextNode()) list.push(w.currentNode);
    list.forEach(n => {
      const v = n.nodeValue, k = v.trim(), pn = n.parentNode && n.parentNode.nodeName.toUpperCase();
      if (!k || pn === 'STYLE' || pn === 'SCRIPT') return;
      const x = tr(k); if (x !== k) n.nodeValue = v.replace(k, () => x);
    });
    const els = root.querySelectorAll ? [root, ...root.querySelectorAll('[aria-label],[placeholder],[title]')] : [];
    els.forEach(el => ['aria-label', 'placeholder', 'title'].forEach(a => {
      const v = el.getAttribute && el.getAttribute(a); if (v && tr(v) !== v) el.setAttribute(a, tr(v));
    }));
  }
  if (LANG !== 'mk') new MutationObserver(ms => ms.forEach(m => {
    if (m.type === 'characterData') { const p = m.target.parentNode; if (p) trNode(p); }
    m.addedNodes.forEach(n => n.nodeType === 1 ? trNode(n) : n.nodeType === 3 && n.parentNode && trNode(n.parentNode));
  })).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  const dear = (ctx && ctx.dear) || (g ? `Драги ${g},` : 'Драги гости,');

  /* ---------- бои: страницата во <head> дава window.BOI = [{ name, sw:[..], vars:{..}, t:{..} } x4] ---------- */
  const hex = c => { c = String(c).replace('#', ''); if (c.length === 3) c = c.replace(/./g, '$&$&'); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); };
  const toHex = a => '#' + a.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, k) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * k)); };
  const lum = c => { const f = hex(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  // боја што се чита врз bg: ја зајакнува c додека контрастот не стигне min
  function readable(c, bg, min) {
    const to = contrast('#ffffff', bg) > contrast('#111111', bg) ? '#ffffff' : '#111111';
    let x = c; for (let i = 0; i <= 10 && contrast(x, bg) < (min || 4.5); i++) x = mix(c, to, i / 10); return x;
  }
  const boja = Math.max(1, Math.min(4, parseInt((ctx && ctx.boja) || qs.get('boja') || '1', 10) || 1));
  // t = { scene, paper, ink, accent, metal, soft } -> CSS --t-*; entry-ата ги користат само овие
  let theme = null;
  (function applyBoi() {
    const B = window.BOI || [], b = B[boja - 1] || B[0], st = document.documentElement.style;
    if (b && b.vars) Object.entries(b.vars).forEach(([k, v]) => st.setProperty(k, v));
    let t = (ctx && ctx.t) || (b && b.t) || null;
    try { if (!ctx && qs.get('t')) t = JSON.parse(qs.get('t')); } catch (e) { /* остани на своите */ }
    if (!t) return;
    theme = t = Object.assign({}, t);
    t.dark = lum(t.scene) < .22;
    const set = (k, v) => { t[k] = v; };
    ['scene', 'paper', 'accent', 'metal', 'soft'].forEach(k => { set(k + 'D', mix(t[k], '#000000', .32)); set(k + 'L', mix(t[k], '#ffffff', .32)); });
    set('onscene', readable(t.dark ? t.soft : t.ink, t.scene, 5));
    set('onaccent', readable(t.paper, t.accent, 4.6));
    set('metalInk', readable(t.metal, t.paper, 4.5));     // метал како боја на текст врз хартија
    set('metalScene', readable(t.metal, t.scene, 4.5));   // метал како боја на текст врз сцената
    Object.entries(t).forEach(([k, v]) => { if (typeof v === 'string') st.setProperty('--t-' + k.replace(/([A-Z])/g, '-$1').toLowerCase(), v); });
  })();

  /* ---------- врска со домаќинот: intro (entry) + покана ---------- */
  const inHost = window.parent !== window && qs.get('embed') !== '1';
  const post = (type, more) => { if (inHost) window.parent.postMessage(Object.assign({ pk: type }, more), '*'); };
  let opened = false, finished = false;
  // entry: поканата под intro-то почнува да се гледа (своите анимации ги почнува сега)
  function open() { if (opened) return; opened = true; post('open'); }
  // entry: intro-то е проѕирно/готово, домаќинот го трга
  function finish() { if (finished) return; open(); finished = true; post('finish'); }
  // покана: fn се вика кога насловната навистина ќе се види (веднаш ако нема intro)
  let waiting = !!((ctx && ctx.wait) || qs.get('cekaj') === '1'), queue = [];
  const start = fn => { signs(); return waiting ? queue.push(fn) : fn(); };
  function go() { if (!waiting) return; waiting = false; queue.splice(0).forEach(f => f()); }
  addEventListener('message', e => { if (e.source === window.parent && e.data && e.data.pk === 'go') go(); });
  const still = !!(ctx && ctx.still) || matchMedia('(prefers-reduced-motion: reduce)').matches; // без движење: сè веднаш видливо

  // избор на слика: ?foto=none|0..5|own, па localStorage, па дифолт '0'
  function choice() {
    const q = qs.get('foto');
    if (q !== null) return q;
    try { return localStorage.getItem('pk-foto') || '0'; } catch (e) { return '0'; }
  }
  function own() { try { return localStorage.getItem('pk-foto-own'); } catch (e) { return null; } }
  function photo(w) {
    if (ctx) return ctx.photo || null;
    const c = choice();
    if (c === 'none') return null;
    if (c === 'own') return own() || U(PHOTO_IDS[0], w);
    const i = Math.max(0, Math.min(PHOTO_IDS.length - 1, parseInt(c, 10) || 0));
    return U(PHOTO_IDS[i], w);
  }
  function photos(w) {
    if (ctx) return ctx.photos || [];
    const c = choice();
    if (c === 'none') return [];
    const list = PHOTO_IDS.map(id => U(id, w || 900));
    const first = photo(w || 900);
    return [first, ...list.filter(u => u !== first)];
  }

  // пополнување: <span data-k="bride"></span>, data-k="dear", "names", "dateText", "place" ...
  function fill(root) {
    (root || document).querySelectorAll('[data-k]').forEach(el => {
      const k = el.dataset.k;
      const v = k === 'dear' ? dear : k === 'i1' ? data.initials[0] : k === 'i2' ? data.initials[1] : data[k];
      if (typeof v === 'string') el.textContent = v;
    });
    // <img data-photo> / <div data-photo-bg>: се кријат кога е „без слика“
    const p = photo();
    (root || document).querySelectorAll('img[data-photo]').forEach(img => {
      if (p) img.src = p; else img.remove();
    });
    (root || document).querySelectorAll('[data-photo-bg]').forEach(el => {
      if (p) el.style.backgroundImage = `url("${p}")`; else el.classList.add('no-photo');
    });
    document.documentElement.classList.toggle('has-photo', !!p);
    document.documentElement.classList.toggle('no-photo', !p);
  }

  // откривање при скролање: [data-r] добива класа .in
  // Се мери со getBoundingClientRect, не со IntersectionObserver: тој ги смета елементите
  // сокриени со clip-path за невидливи, па никогаш не би се откриле.
  function reveal(sel, opts) {
    if (waiting) return start(() => reveal(sel, opts));
    if (still) return document.querySelectorAll(sel || '[data-r]').forEach(el => el.classList.add('in'));
    const part = (opts && opts.threshold) || .16;
    let els = [...document.querySelectorAll(sel || '[data-r]')], asked = false;
    function check() {
      asked = false;
      const H = innerHeight, end = scrollY + H >= document.documentElement.scrollHeight - 4;
      const line = end ? H : H * .92; // на дното на страницата се открива сè што се гледа
      els = els.filter(el => {
        if (!el.getClientRects().length) return true;
        const r = el.getBoundingClientRect();
        const seen = Math.min(r.bottom, line) - Math.max(r.top, 0);
        const ok = seen >= 0 && seen >= part * Math.min(r.height, H) && r.right >= 0 && r.left <= innerWidth;
        if (ok) el.classList.add('in');
        return !ok;
      });
      if (!els.length) stop();
    }
    const ask = () => { if (!asked) { asked = true; requestAnimationFrame(check); } };
    const ro = window.ResizeObserver ? new ResizeObserver(ask) : null;
    function stop() { removeEventListener('scroll', ask, true); removeEventListener('resize', ask); if (ro) ro.disconnect(); }
    addEventListener('scroll', ask, { passive: true, capture: true });
    addEventListener('resize', ask);
    if (ro) ro.observe(document.body);
    requestAnimationFrame(ask);
  }

  // одбројување: countdown(fn) повикува fn({d,h,m,s}) секоја секунда
  function countdown(fn) {
    const T = Date.parse(data.dateISO) || 0;
    const t = () => {
      const x = Math.max(0, T - Date.now()) / 1000;
      fn({ d: Math.floor(x / 86400), h: Math.floor(x % 86400 / 3600), m: Math.floor(x % 3600 / 60), s: Math.floor(x % 60) });
    };
    t(); return setInterval(t, 1000);
  }

  // настан од програмата: мапа само ако има место, календар само ако има време (s/e)
  const hasMap = ev => !!(ev && (ev.map || (!ctx && ev.where)));
  const hasCal = ev => !!(ev && ev.s && ev.e);
  const mapOf = ev => (ev && ev.map) || mapUrl(ev && ev.where);
  const mapUrl = loc => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(loc);
  const gcalUrl = ev => 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' +
    encodeURIComponent(ev.title + ' · ' + data.names) + '&dates=' + ev.s + '/' + ev.e +
    '&location=' + encodeURIComponent(ev.where || '');
  function ics(ev) {
    const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//pokana//MK', 'BEGIN:VEVENT', 'UID:' + ev.s + '@pokana',
      'DTSTAMP:' + ev.s, 'DTSTART:' + ev.s, 'DTEND:' + ev.e, 'SUMMARY:' + ev.title + ' · ' + data.names,
      'LOCATION:' + (ev.where || '').replace(/,/g, '\\,'), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
    a.download = 'pokana.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* RSVP. Обврзни куки во страницата: [data-a="yes"|"no"], <label> со input[name=name],
     [data-yes-only] со <label> за select[name=guests] и <label> за input[name=diet], textarea[name=msg],
     type=submit, [data-thanks] со [data-thx-t] и [data-thx-s].
     Дополнителните полиња (придружници, исхрана, контакт, луѓето од личниот линк) се клонови на
     label-ите од страницата, па секогаш го имаат нејзиниот изглед. */
  function rsvp(form, onDone) {
    let ans = null, busy = false;
    const R = (ctx && ctx.rsvp) || {}, people = R.people || [], max = Math.max(1, Math.min(10, R.max || 5));
    const yes = form.querySelector('[data-yes-only]');
    const nameL = form.elements['name'].closest('label'), selL = (form.querySelector('select[name=guests]') || form.querySelector('select')).closest('label');
    const dietL = form.elements['diet'].closest('label'), msg = form.elements['msg'];
    const setCap = (l, t) => { // натписот е првиот текст во label-от што не е поле
      const w = document.createTreeWalker(l, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim() && !n.parentNode.closest('select,textarea,button,svg') ? 1 : 2 });
      if (w.nextNode()) w.currentNode.nodeValue = tr(t);
      l.querySelectorAll('[placeholder]').forEach(x => { x.placeholder = ''; });
    };
    const clone = (src, cap, name) => {
      const l = src.cloneNode(true), f = l.querySelector('input,select');
      l.removeAttribute('for'); l.removeAttribute('id'); f.removeAttribute('id'); f.name = name; f.required = false; f.classList.remove('err');
      if (f.tagName === 'INPUT') { f.value = ''; f.removeAttribute('autocomplete'); }
      setCap(l, cap); return l;
    };
    const options = (l, list, val) => { const f = l.querySelector('select'); f.innerHTML = ''; list.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = tr(t); f.appendChild(o); }); f.value = val || list[0][0]; return l; };
    const DIET = [['no_restrictions', 'Без посебни барања'], ['vegetarian', 'Вегетаријанска'], ['vegan', 'Веганска'], ['chicken', 'Пилешко'], ['fish', 'Риба'], ['gluten_free', 'Без глутен'], ['other', 'Друго']];
    const diet = (l, k, p) => R.meals === false ? [] : [options(clone(selL, 'Исхрана', 'd' + k), DIET, p && DIET.some(x => x[0] === p.dietary) ? p.dietary : 'no_restrictions'), (() => { const a = clone(dietL, 'Алергии (ако има)', 'al' + k); a.querySelector('input').value = (p && p.allergies) || ''; return a; })()];
    const head = t => { const h = document.createElement('p'); h.className = 'pk-who'; h.textContent = t; h.style.cssText = 'margin:22px 0 -6px;font-weight:600;font-size:1.05em'; return h; };
    const box = document.createElement('div');
    let err = null;
    const showErr = t => { if (!err) { err = document.createElement('p'); err.setAttribute('role', 'alert'); err.style.cssText = 'margin:14px 0 0;font-size:.95em;line-height:1.4'; form.querySelector('[type=submit]').before(err); } err.textContent = t ? tr(t) : ''; };

    if (people.length) { // личен линк: имињата се познати
      nameL.hidden = true; nameL.style.display = 'none'; form.elements['name'].value = people[0].name;
      selL.style.display = 'none'; dietL.style.display = 'none';
      people.forEach((p, i) => {
        box.appendChild(head(p.name));
        if (people.length > 1) box.appendChild(options(clone(selL, 'Доаѓа?', 'at' + i), [['1', 'Доаѓа'], ['0', 'Не доаѓа']], p.status === 'DECLINED' ? '0' : '1'));
        diet(box, 'p' + i, p).forEach(x => { x.style.display = ''; box.appendChild(x); });
      });
      box.querySelectorAll('label').forEach(l => { l.style.display = ''; });
    }
    // „+ Додади гостин“: секој нов гостин е свој блок со име, возраст и исхрана, и може да се отстрани
    const extra = document.createElement('div'), rows = [], maxMore = people.length ? 5 : max - 1;
    const add = document.createElement('button'); add.type = 'button'; add.className = 'pk-add';
    add.innerHTML = '<span aria-hidden="true">+</span><span>' + esc(tr('Додади гостин')) + '</span>';
    function renumber() {
      rows.forEach((r, k) => {
        const i = k + 1, t = tr('Гостин') + ' ' + (i + 1 - (people.length ? 1 : 0));
        r.querySelector('.pk-who').textContent = t;
        r.querySelector('.pk-del').setAttribute('aria-label', tr('Отстрани') + ': ' + t);
        r.querySelectorAll('[data-pk]').forEach(f => { f.name = f.dataset.pk + i; });
      });
      add.hidden = rows.length >= maxMore;
    }
    function addGuest() {
      if (rows.length >= maxMore) return;
      const r = document.createElement('div'), top = document.createElement('div'), del = document.createElement('button');
      r.className = 'pk-guest'; top.className = 'pk-top';
      del.type = 'button'; del.className = 'pk-del'; del.textContent = tr('Отстрани');
      del.addEventListener('click', () => { rows.splice(rows.indexOf(r), 1); r.remove(); renumber(); showErr(''); add.focus(); });
      top.append(head(''), del);
      r.append(top, clone(nameL, 'Име и презиме', 'n'), options(clone(selL, 'Возраст', 'c'), [['0', 'Возрасен'], ['1', 'Дете']]), ...diet(r, 'g'));
      r.querySelectorAll('label').forEach(l => { l.hidden = false; l.style.display = ''; });
      r.querySelectorAll('input,select').forEach(f => { f.dataset.pk = f.name; });
      rows.push(r); extra.append(r); renumber(); r.querySelector('input').focus();
    }
    add.addEventListener('click', addGuest);
    if (ctx) {
      dietL.style.display = 'none';
      selL.style.display = 'none';
      selL.before(box); selL.after(extra, add); renumber();
      if (!people.length) {
        diet(box, 'g0').forEach(x => { x.style.display = ''; box.appendChild(x); });
        const how = options(clone(selL, 'Како да ве известиме?', 'how'), [['', 'Не е потребно'], ['email', 'Е-пошта'], ['phone', 'Телефон']]);
        how.style.display = '';
        const via = clone(nameL, 'Е-пошта', 'via'); via.style.display = 'none';
        add.after(how, via);
        how.querySelector('select').addEventListener('change', e => { const v = e.target.value; via.style.display = v ? '' : 'none'; setCap(via, v === 'phone' ? 'Телефон' : 'Е-пошта'); via.querySelector('input').type = v === 'phone' ? 'tel' : 'email'; });
      }
      // прашањата на домаќините: еднаш за целиот одговор, пред пораката
      (R.questions || []).forEach((q, i) => {
        const was = ((R.answers || []).find(a => a.id === q.id) || {}).answer || '';
        const l = q.options.length ? options(clone(selL, q.text, 'qa' + i), [['', 'Изберете'], ...q.options.map(o => [o, o])], q.options.includes(was) ? was : '') : clone(nameL, q.text, 'qa' + i);
        if (!q.options.length) { const f = l.querySelector('input'); f.type = 'text'; f.maxLength = 500; f.value = was; }
        l.hidden = false; l.style.display = ''; l.dataset.question = q.id;
        const all = form.querySelectorAll('[data-question]'), last = all[all.length - 1];
        (last || form.elements['via']?.closest('label') || add).after(l);
      });
      if (R.notice) { // затворено, задоцнето или повлечен линк: кажано пред да се пополнува
        const p = document.createElement('p'); p.setAttribute('role', 'status'); p.dataset.pkNotice = ''; p.textContent = R.notice;
        p.style.cssText = 'margin:0 0 18px;font-size:1em;line-height:1.5;grid-column:1/-1'; form.prepend(p);
      }
      if (R.closed) { if (!R.notice) showErr('Одговорите сè уште не се отворени.'); form.querySelector('[type=submit]').disabled = true; }
    }

    const pick = a => {
      ans = a;
      form.querySelectorAll('[data-a]').forEach(x => { x.classList.toggle('on', x.dataset.a === a); x.setAttribute('aria-pressed', x.dataset.a === a); });
      if (yes) yes.hidden = ans !== 'yes';
      form.classList.add('answered');
    };
    form.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => pick(b.dataset.a)));
    if (people.length) { if (people.some(p => p.status === 'CONFIRMED')) pick('yes'); else if (people.every(p => p.status === 'DECLINED')) pick('no'); }

    // Напишаното останува кога страницата се црта одново (друг јазик, подоцна вчитани имиња)
    const fields = () => [...form.elements].filter(f => f.name && f.tagName !== 'BUTTON');
    if (R.typed) {
      while (rows.length < Math.min(R.typed.rows, maxMore)) addGuest();
      document.activeElement?.blur();
      fields().forEach(f => {
        const v = R.typed.values[f.name];
        if (v === undefined || (people.length && f.name === 'name') || (f.tagName === 'SELECT' && ![...f.options].some(o => o.value === v))) return;
        f.value = v; if (f.name === 'how') f.dispatchEvent(new Event('change'));
      });
      if (R.typed.ans) pick(R.typed.ans);
    }
    const keep = () => R.keep && R.keep({ ans, rows: rows.length, values: Object.fromEntries(fields().map(f => [f.name, f.value])) });
    if (R.typed) keep();
    ['input', 'change', 'click'].forEach(e => form.addEventListener(e, () => { if (!form.classList.contains('sent')) keep(); }));

    form.setAttribute('novalidate', '');
    form.addEventListener('submit', async e => {
      e.preventDefault(); if (busy || R.closed) return;
      const f = form.elements['name'], n = f.value.trim();
      if (!ans) return showErr('Изберете дали ќе дојдете.');
      if (!n) { f.focus(); f.classList.add('err'); return showErr('Напишете го вашето име.'); }
      f.classList.remove('err'); showErr('');
      const noName = ans === 'yes' && rows.map(r => r.querySelector('input')).find(x => !x.value.trim());
      if (noName) { noName.focus(); return showErr('Напишете го името на гостинот или отстранете го.'); }
      const val = k => (form.elements[k] ? form.elements[k].value.trim() : ''), yesA = ans === 'yes';
      if (ctx && R.send) {
        const guests = people.length
          ? people.map((p, i) => ({ guestId: p.guestId, attending: yesA && val('at' + i) !== '0', fullName: p.name, isChild: yesA && !!p.child, dietary: yesA ? val('dp' + i) : '', allergies: yesA ? val('alp' + i) : '' }))
          : [{ fullName: n, isChild: false, dietary: yesA ? val('dg0') : '', allergies: yesA ? val('alg0') : '' }];
        if (yesA) for (let i = 1; form.elements['n' + i]; i++) if (val('n' + i)) guests.push({ fullName: val('n' + i), isChild: val('c' + i) === '1', dietary: val('dg' + i), allergies: val('alg' + i) });
        const how = yesA && !people.length ? val('how') : '';
        busy = true; const b = form.querySelector('[type=submit]'); b.disabled = true;
        try {
          await R.send({ guests, notificationType: how, email: how === 'email' ? val('via') : '', phone: how === 'phone' ? val('via') : '', attendance: yesA ? 'accept' : 'decline', message: msg ? msg.value.trim() : '', answers: yesA ? (R.questions || []).map((q, i) => ({ id: q.id, answer: val('qa' + i) })).filter(a => a.answer) : [] });
        } catch (x) { showErr((x && x.pkText) || 'Одговорот не е испратен. Обидете се повторно.'); return; } finally { busy = false; b.disabled = false; }
      }
      const first = n.split(' ')[0];
      const m = ans === 'no'
        ? { t: tr('Ви благодариме што ни јавивте'), s: tr('Ќе ни недостасувате') + (first ? ', ' + first : '') + '.' }
        : { t: tr('Ви благодариме') + (first ? ', ' + first : '') + '!', s: !data.day || document.documentElement.classList.contains('ivg-krie') ? tr('Се гледаме!') : LANG === 'en' ? 'See you on ' + data.month + ' ' + data.day + '.' : tr('Се гледаме на') + ' ' + data.day + ' ' + data.month + '.' };
      const th = form.querySelector('[data-thanks]');
      if (th) {
        const t = th.querySelector('[data-thx-t]'), s = th.querySelector('[data-thx-s]');
        if (t) t.textContent = m.t; if (s) s.textContent = m.s;
        th.classList.add('show');
      }
      form.classList.add('sent'); if (R.keep) R.keep(null);
      const top = form.getBoundingClientRect().top; if (top < 0) scrollBy({ top: top - 40, behavior: 'smooth' });
      if (onDone) onDone(ans, m);
    });
  }

  /* Делови: <… data-sec="hero|greet|count|story|program|gallery|info|rsvp|foot">.
     Празен или исклучен дел се крие (ctx.hide или ?bez=story,info); во уредувачот клик на дел го отвора неговото поле. */
  function sections() {
    const off = ((ctx && ctx.hide) || (qs.get('bez') || '').split(',')).filter(Boolean);
    const st = document.createElement('style');
    st.textContent = off.map(k => `[data-sec="${k}"]{display:none!important}`).join('') +
      (ctx && ctx.edit ? '[data-sec]{cursor:pointer}[data-sec]:hover{outline:2px dashed rgba(90,130,220,.8);outline-offset:-4px}' : '');
    document.head.appendChild(st);
    if (ctx && ctx.edit) document.addEventListener('click', e => {
      const el = e.target.closest && e.target.closest('[data-sec]'); if (!el) return;
      e.preventDefault(); e.stopPropagation();
      const it = e.target.closest('[data-item]');
      post('edit', { sec: el.dataset.sec, item: it ? it.dataset.item : null });
    }, true);
  }

  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  window.POKANA = { data, dear, guest: g, PHOTO_IDS, photoUrl: U, choice, photo, photos, fill, reveal, countdown, mapUrl, mapOf, hasMap, hasCal, gcalUrl, ics, rsvp,
    lang: LANG, tr, esc, boja, theme, mix, readable, contrast, open, finish, start, go, sign, signs, signSvg, paintSign, still, embedded: !!ctx };
  // font-size без премин: кај „намалено движење“ скриптата за долго име инаку ја чита старата големина
  const nm = document.createElement('style');
  nm.textContent = `.pk-add,.pk-del{all:unset!important;box-sizing:border-box!important;cursor:pointer!important;font:inherit!important;color:inherit!important;text-align:center!important}
.pk-add{display:flex!important;align-items:center!important;justify-content:center!important;gap:.5em!important;width:100%!important;min-height:50px!important;margin:18px 0 6px!important;padding:8px 16px!important;border:1.5px dashed currentColor!important;border-radius:10px!important}
.pk-add[hidden]{display:none!important}.pk-add span:first-child{font-size:1.5em;line-height:1}
.pk-add:focus-visible,.pk-del:focus-visible{outline:2px solid currentColor!important;outline-offset:3px!important}
.pk-top{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:14px}.pk-del{min-height:44px!important;padding:0 4px!important;display:inline-flex!important;align-items:center!important;text-decoration:underline!important;text-underline-offset:3px!important;opacity:.85;font-size:.92em!important}
` + '@media (prefers-reduced-motion:reduce){.hero h1,footer .n,.name{transition-property:none!important}}';
  document.head.appendChild(nm);
  if (document.readyState !== 'loading') fill(); else document.addEventListener('DOMContentLoaded', () => fill());
  // во srcdoc „#дел“ би ја отворил страницата на домаќинот: скроламе сами; надворешен линк секогаш во нов таб
  document.addEventListener('click', e => {
    const l = e.target.closest && e.target.closest('a[href]'); if (!l || e.defaultPrevented) return;
    const h = l.getAttribute('href');
    if (h[0] === '#') { e.preventDefault(); const d = h.length > 1 && document.getElementById(h.slice(1)); if (d) d.scrollIntoView({ behavior: still ? 'auto' : 'smooth' }); }
    else if (/^https?:/.test(h)) { l.target = '_blank'; l.rel = 'noopener'; }
  });
  const last = () => { sections(); trNode(document.documentElement); setTimeout(() => post('ready'), 0); };
  if (document.readyState === 'complete') last(); else document.addEventListener('DOMContentLoaded', last);
})();
