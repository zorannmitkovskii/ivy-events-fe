/* Датумот што се гребе (TD-18 §7). Се вчитува по pokana.js, само кога парот го вклучил: ctx.scratch = { hint, show, first, edit }.
   Датумот на насловната се покрива со „металик“ поле, а сè друго што го открива (бројач, програма, рок, календар,
   втор испис) се крие додека не се изгребе. Страниците не знаат за ова: датумот се наоѓа по текстот. */
(function () {
  const P = window.POKANA;
  let S = null;
  try { S = window.frameElement.__ivy.scratch; } catch (e) { S = null; }
  if (!P || !S || !P.data.dateText) return;
  const D = P.data, root = document.documentElement;
  const norm = t => String(t || '').toLocaleLowerCase().replace(/[\s\u00a0]+/g, ' ').trim();
  const words = t => norm(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const day = +D.day, [Y, M] = String(D.dateNum).split(/\D+/).reverse(), month = norm(D.month), short = norm(D.monthShort);
  const people = norm([D.names, D.bride, D.groom, D.name, D.title].join(' '));

  const digits = new RegExp(`(^|\\D)(${D.day}|0${D.day})\\s*[./·•|:-]\\s*0?${+M}\\s*[./·•|:-]\\s*(${Y}|${Y.slice(2)})(\\D|$)|${Y}\\s*-\\s*${M}\\s*-\\s*0?${D.day}(\\D|$)`);
  // Цел датум: ден и месец заедно (во кој било редослед), или 18.09 / 09-18.
  const full = t => {
    const w = words(t), at = w.findIndex((x, i) => +x === day && [w[i - 1], w[i + 1]].some(m => m && (m === month || m === short || (m === M && w.length < 5))));
    return at >= 0 || digits.test(String(t));
  };
  // Датумот како сериски број („№ 18092027“, „03-1809/27“): се крие, но не е испис на датумот.
  const serial = new RegExp(`(^|\\D)0?${D.day}${M}(${Y}|${Y.slice(2)}|\\D|$)`);
  const by = D.rsvpBy ? t => norm(t).includes(norm(D.rsvpBy)) : () => false;
  // На насловната датумот може да е и расечен на парчиња: „18“, „СЕП“, „2027“, „Сабота“.
  const piece = t => {
    const n = norm(t); if (!n || (people.includes(n) && !/^\d+$/.test(n))) return false;
    const w = words(n);
    return full(t) || w.includes(month) || w.includes(norm(D.weekday)) || w.includes(short) || (w.length <= 3 && w.includes(Y)) || (w.length === 1 && +w[0] === day) || n === Y.slice(2) && w.length === 1;
  };
  // Парчињата залепени („…2718 · 09“) и со празно место меѓу нив: едното фаќа расечени букви, другото соседни елементи.
  const spaced = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), l = []; while (w.nextNode()) l.push(w.currentNode.nodeValue); return l.join(' '); };
  // Најмалите елементи во кои текстот го минува тестот.
  function find(el, test, skip) {
    if (/^(style|script|canvas|textarea|select)$/i.test(el.nodeName) || (skip && el.matches(skip)) || el.classList.contains('ivg-x') || !(test(el.textContent) || test(spaced(el)))) return [];
    const kids = [...el.children].flatMap(k => find(k, test, skip));
    if (!kids.length) {
      // Збирот од парчиња е датум само во мал елемент: никогаш цел дел од страницата, ни формуларот.
      const t = spaced(el).trim();
      if (t.length > 160 || el.querySelector('form,input,button,[data-sec]') || (skip && el.querySelector(skip))) return [];
      return test(el.textContent) || el.childElementCount < 6 ? [el] : [];
    }
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue).join(' ');
    return test(own) ? [el] : kids;
  }
  const textRects = el => {
    const r = document.createRange(); r.selectNodeContents(el);
    let l = [...r.getClientRects()].filter(x => x.width > 1 && x.height > 1);
    if (!l.length) l = [...el.getClientRects()].filter(x => x.width > 1 && x.height > 1);
    return l;
  };
  const union = l => l.length ? l.reduce((a, b) => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) }), { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 }) : null;
  const hits = (a, b, k = 0) => a.left < b.right - k && b.left < a.right - k && a.top < b.bottom - k && b.top < a.bottom - k;
  const boxOf = el => union(textRects(el));

  const css = document.createElement('style');
  css.textContent = `.ivg-skrij{visibility:hidden!important}.ivg-nema{display:none!important}
.ivg-krie .ivg-sec{position:relative!important;overflow:hidden!important;min-height:0!important;height:auto!important}
.ivg-krie .ivg-sec>:not(.ivg-prvo){position:absolute!important;visibility:hidden!important;opacity:0!important;pointer-events:none!important}
.ivg-pole{position:absolute!important;z-index:30;margin:0!important;padding:0!important;max-width:none!important;max-height:none!important;border:0!important;opacity:1;pointer-events:auto!important;cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none;transition:opacity .6s ease!important;filter:drop-shadow(0 1px 2px rgba(0,0,0,.28))}
.ivg-pole.ivg-samo.ivg-samo{pointer-events:none!important}.ivg-pole.ivg-kraj{opacity:0!important;pointer-events:none!important}
.ivg-kopce.ivg-kopce,.ivg-prvo.ivg-prvo{all:unset;box-sizing:border-box!important;cursor:pointer!important;text-align:center!important;color:inherit!important;min-height:44px!important;text-decoration:underline!important;text-underline-offset:4px!important;line-height:1.3!important;letter-spacing:normal!important;text-transform:none!important;pointer-events:auto!important}
.ivg-kopce.ivg-kopce{position:relative!important;z-index:29!important;display:block!important;width:max-content!important;max-width:none!important;white-space:nowrap!important;margin:8px auto 0;padding:0 14px!important;line-height:44px!important;font:400 15px/44px var(--g-f,serif)!important;flex:0 0 100%!important}
.ivg-kopce.ivg-levo{margin-left:0!important}.ivg-kopce.ivg-lebdi{position:absolute!important;margin:0!important;line-height:28px!important;font-size:14px!important;border:8px solid transparent!important;border-width:8px 0!important;border-radius:22px!important;background:rgba(255,255,255,.93) padding-box!important;color:#222!important;z-index:31!important}
.ivg-prvo.ivg-prvo{display:flex!important;align-items:center!important;justify-content:center!important;width:100%!important;padding:26px 20px!important;font-size:18px!important}
.ivg-kopce:focus-visible,.ivg-prvo:focus-visible{outline:2px solid currentColor!important;outline-offset:2px!important}
.ivg-cuj{position:absolute!important;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}`;
  document.head.append(css);

  let field = null, host = null, group = [], button = null, begun = false, done = false, undo = [];
  const mark = (el, cls) => { if (el.classList.contains(cls)) return; const a = el.getAttribute('aria-hidden'); el.classList.add(cls); el.setAttribute('aria-hidden', 'true'); undo.push(() => { el.classList.remove(cls); a === null ? el.removeAttribute('aria-hidden') : el.setAttribute('aria-hidden', a); }); };
  const added = el => { undo.push(() => el.remove()); return el; };
  const style = (el, k, v) => { const old = el.style[k]; el.style[k] = v; undo.push(Object.assign(() => { el.style[k] = old; }, { keep: true })); };
  function clear() { undo.reverse().forEach(f => f()); undo = []; field = host = button = null; group = []; }
  const note = () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ivg-x ivg-prvo'; b.textContent = S.first; b.addEventListener('click', toField); return b; };
  function toField() { if (!field) return scrollTo(0, 0); field.scrollIntoView({ block: 'center', behavior: P.still ? 'auto' : 'smooth' }); if (button) button.focus({ preventScroll: true }); }

  function hideRest() {
    root.classList.add('ivg-krie'); undo.push(() => root.classList.remove('ivg-krie'));
    document.querySelectorAll('[data-sec="count"],[data-sec="program"]').forEach(s => {
      if (s.contains(host)) return;
      s.classList.add('ivg-sec'); undo.push(() => s.classList.remove('ivg-sec')); s.append(added(note()));
    });
    let said = false;
    find(document.body, by, '.ivg-sec').forEach(el => {
      let p = el.closest('[data-by],p,small,li') || el;
      if (p.textContent.length > 160 || p.querySelector('input,button')) p = el;
      if (p.querySelector('input,button')) return; if (p.classList.contains('ivg-nema')) return;
      if (!said && p.closest('[data-sec="rsvp"],form') && p.parentNode) { const c = p.cloneNode(false); c.removeAttribute('id'); c.classList.add('ivg-x'); c.textContent = S.first; p.after(added(c)); said = true; }
      mark(p, 'ivg-nema');
    });
    find(document.body, full, '.ivg-sec,.ivg-nema,[data-sec="story"],[data-sec="info"]').filter(el => !group.some(g => g === el || g.contains(el) || el.contains(g))).forEach(el => mark(el, 'ivg-skrij'));
    find(document.body, t => serial.test(t), '.ivg-sec,.ivg-nema,.ivg-skrij,[data-sec="story"],[data-sec="info"]').filter(el => !group.some(g => g.contains(el) || el.contains(g))).forEach(el => mark(el, 'ivg-skrij'));
    document.querySelectorAll('a[href*="calendar.google"],[data-ics]').forEach(a => { if (!a.closest('.ivg-sec')) mark(a, 'ivg-nema'); });
  }

  /** Датумот на насловната: главниот испис со сè што е до него; другите исписи се кријат. */
  function choose() {
    const hero = document.querySelector('[data-sec="hero"]'); if (!hero) return null;
    const all = find(hero, piece, '[data-sec="count"],h1').map(el => ({ el, r: boxOf(el), fs: parseFloat(getComputedStyle(el).fontSize) || 16 })).filter(x => x.r && x.r.right > 0 && x.r.left < innerWidth && getComputedStyle(x.el).display !== 'none');
    if (!all.length) return null;
    const score = x => (full(x.el.textContent) ? 1e6 : 0) + (x.el.dataset.k === 'dateText' ? 1e5 : 0) + (x.r.right - x.r.left) * (x.r.bottom - x.r.top);
    const main = all.reduce((a, b) => (score(b) > score(a) ? b : a)), set = [main];
    if (!words(main.el.textContent).includes(month) || !full(main.el.textContent)) {
      for (let more = true; more;) {
        const u = union(set.map(x => x.r)), k = Math.max(18, main.fs * .9);
        more = all.find(x => !set.includes(x) && hits({ left: u.left - k, right: u.right + k, top: u.top - k, bottom: u.bottom + k }, x.r));
        if (more) set.push(more);
      }
    }
    const all1 = words(set.map(x => x.el.textContent).join(' '));
    if (!all1.some(x => +x === day) || !all1.some(x => x === month || x === short || x === M)) return null;
    return { hero, set: set.map(x => x.el), rest: all.filter(x => !set.includes(x)).map(x => x.el) };
  }

  const otherTexts = scope => {
    const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT), out = [];
    while (w.nextNode()) {
      const n = w.currentNode, p = n.parentElement;
      if (!n.nodeValue.trim() || !p || p.closest('style,script,.ivg-x,.ivg-skrij,.ivg-nema') || group.some(g => g.contains(p))) continue;
      out.push(...textRects(p).filter(r => r.bottom > 0));
    }
    return out;
  };

  function place() {
    if (!field || begun) return;
    const u = union(group.flatMap(textRects)); if (!u) return;
    const cs = getComputedStyle(group[0]), fs = parseFloat(cs.fontSize) || 16, others = otherTexts(document.querySelector('[data-sec="hero"]'));
    let px = Math.max(16, fs), py = Math.max(9, fs * .5);
    if (u.right - u.left + 2 * px < 190) px = (190 - (u.right - u.left)) / 2;
    if (u.bottom - u.top + 2 * py < 54) py = (54 - (u.bottom - u.top)) / 2;
    const box = { left: Math.max(6, u.left - px), right: Math.min(innerWidth - 6, u.right + px), top: u.top - py, bottom: u.bottom + py }, mid = (u.top + u.bottom) / 2;
    // Соседниот текст не се покрива.
    others.forEach(r => {
      if (r.right < box.left || r.left > box.right) return;
      if (r.bottom <= u.top + 3 && r.bottom > box.top) box.top = Math.min(u.top - 2, r.bottom + 1);
      else if (r.top >= u.bottom - 3 && r.top < box.bottom && r.top > mid) box.bottom = Math.max(u.bottom + 2, r.top - 1);
    });
    const h = host.getBoundingClientRect(), kx = h.width / (host.offsetWidth || h.width) || 1, ky = h.height / (host.offsetHeight || h.height) || 1;
    const w = (box.right - box.left) / kx, t = (box.bottom - box.top) / ky, e = getComputedStyle(host);
    Object.assign(field.style, { left: (box.left - h.left) / kx - parseFloat(e.borderLeftWidth || 0) + 'px', top: (box.top - h.top) / ky - parseFloat(e.borderTopWidth || 0) + 'px', width: w + 'px', height: t + 'px' });
    // Поместен или накосен предок: разликата до саканото место се додава.
    const is = field.getBoundingClientRect(), dx = ((box.left + box.right) - (is.left + is.right)) / 2 / kx, dy = ((box.top + box.bottom) - (is.top + is.bottom)) / 2 / ky;
    if (Math.abs(dx) > 1) field.style.left = parseFloat(field.style.left) + dx + 'px';
    if (Math.abs(dy) > 1) field.style.top = parseFloat(field.style.top) + dy + 'px';
    if (field._w !== Math.round(w) || field._h !== Math.round(t)) { field._w = Math.round(w); field._h = Math.round(t); paint(w, t, cs); }
    if (button) button.style.setProperty('--g-f', cs.fontFamily);
  }

  let W = 0, H = 0, cells = null, seen = 0, last = null;
  const CX = 24, CY = 8;
  function paint(w, h, cs) {
    const k = Math.min(3, devicePixelRatio || 1); W = w; H = h; cells = new Uint8Array(CX * CY); seen = 0;
    field.width = Math.round(w * k); field.height = Math.round(h * k);
    const g = field.getContext('2d'), m = (P.theme && P.theme.metal) || '#b9a06a', r = Math.min(12, h / 3);
    g.setTransform(field.width / w, 0, 0, field.height / h, 0, 0);
    g.beginPath(); g.roundRect(0, 0, w, h, r); g.clip();
    const f = g.createLinearGradient(0, 0, w, h * 1.6);
    [[0, .12, '#000000'], [.22, .3, '#ffffff'], [.42, 0, '#ffffff'], [.6, .42, '#ffffff'], [.8, .04, '#000000'], [1, .16, '#000000']].forEach(([o, a, c]) => f.addColorStop(o, P.mix(m, c, a)));
    g.fillStyle = f; g.fillRect(0, 0, w, h);
    // ситни црти како четкан метал; секогаш исти
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < w * h / 60; i++) { g.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.06)'; g.fillRect(rnd() * w, rnd() * h, 3 + rnd() * 9, .6); }
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.beginPath(); g.roundRect(2.5, 2.5, w - 5, h - 5, Math.max(1, r - 2)); g.stroke();
    if (P.still && !S.edit) return;
    let size = Math.min(19, h * .42); const font = z => `600 ${z}px ${cs.fontFamily}`;
    g.font = font(size); const tw = g.measureText(S.hint).width; if (tw > w - 24) { size *= (w - 24) / tw; g.font = font(size); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = P.readable(P.mix(m, '#000000', .7), P.mix(m, '#ffffff', .2), 5.5); g.fillText(S.hint, w / 2, h / 2 + size * .04);
  }
  function scratch(x, y) {
    const g = field.getContext('2d'), r = Math.max(15, Math.min(26, H * .36)), a = last || { x, y };
    g.globalCompositeOperation = 'destination-out'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = r * 2; g.strokeStyle = '#000';
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(x + .01, y); g.stroke();
    const n = Math.max(1, Math.ceil(Math.hypot(x - a.x, y - a.y) / 6));
    for (let i = 0; i <= n; i++) {
      const X = a.x + (x - a.x) * i / n, Yy = a.y + (y - a.y) * i / n;
      for (let c = 0; c < cells.length; c++) if (!cells[c] && Math.hypot((c % CX + .5) * W / CX - X, (Math.floor(c / CX) + .5) * H / CY - Yy) < r) { cells[c] = 1; seen++; }
    }
    last = { x, y };
    if (seen / cells.length >= .5) reveal();
  }
  function listen() {
    let id = null;
    const at = e => { const r = field.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    field.addEventListener('pointerdown', e => { if (id !== null || e.button) return; id = e.pointerId; begun = true; last = null; try { field.setPointerCapture(id); } catch (x) { /* и без тоа се гребе */ } e.preventDefault(); scratch(...at(e)); });
    field.addEventListener('pointermove', e => { if (e.pointerId !== id || done) return; (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(x => { if (!done) scratch(...at(x)); }); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(k => field.addEventListener(k, e => { if (e.pointerId === id) { id = null; last = null; } }));
    field.addEventListener('click', e => e.stopPropagation());
  }

  function reveal() {
    if (done || S.edit) return; done = true;
    const f = field, b = button, h = host, focused = document.activeElement === b, off = undo; undo = [];
    // Полето и копчето остануваат уште малку: едното бледне, другото си го чува местото за да не скокне страницата.
    off.reverse().forEach(x => { if (x.keep) return; x(); });
    if (b) { b.style.visibility = 'hidden'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); }
    f.classList.add('ivg-kraj'); setTimeout(() => f.remove(), P.still ? 0 : 650);
    const say = document.createElement('p'); say.className = 'ivg-x ivg-cuj'; say.setAttribute('role', 'status'); document.body.append(say); setTimeout(() => { say.textContent = D.dateText; }, 60);
    if (focused) { h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); }
    dispatchEvent(new Event('resize'));
    if (window.parent !== window) window.parent.postMessage({ pk: 'date' }, '*');
  }

  function putButton(hero) {
    button = document.createElement('button'); button.type = 'button'; button.className = 'ivg-x ivg-kopce'; button.textContent = S.show;
    button.addEventListener('click', e => { e.stopPropagation(); reveal(); });
    const rm = () => button.remove(); rm.keep = true; undo.push(rm);
    const f = () => field.getBoundingClientRect(), tall = hero.scrollHeight;
    if (/^(left|start)$/.test(getComputedStyle(group[0]).textAlign) && Math.abs(f().left + f().width / 2 - innerWidth / 2) > innerWidth * .12) button.classList.add('ivg-levo');
    const good = () => {
      place(); const b = button.getBoundingClientRect(), k = f();
      return b.height >= 40 && b.top >= k.bottom - 6 && b.top < k.bottom + 90 && b.left < k.right && b.right > k.left && b.left >= 0 && b.right <= innerWidth + 1 && !otherTexts(hero).some(r => hits(b, r, 3)) && (hero.scrollHeight <= Math.max(tall, hero.clientHeight) + 60);
    };
    const spots = [() => host.after(button), () => host.append(button), () => host.parentElement.after(button)];
    for (const put of spots) {
      button.style.marginTop = ''; put(); if (good()) return;
      // Полето е повисоко од текстот: копчето (и сè под него) се поместува надолу за разликата.
      const gap = f().bottom + 2 - button.getBoundingClientRect().top;
      if (gap > 0 && gap < 60) { button.style.setProperty('margin-top', gap + 8 + 'px', 'important'); if (good()) return; }
    }
    button.style.marginTop = '';
    // Нема место во редот: лебди веднаш под полето.
    host.append(button); button.classList.add('ivg-lebdi');
    // Прво веднаш под полето, па понадолу, па над него: каде што не покрива друг текст.
    const move = () => {
      const left = parseFloat(field.style.left) + (W - button.offsetWidth) / 2, top = parseFloat(field.style.top), h = button.offsetHeight || 44, texts = otherTexts(hero);
      const free = [...Array(24)].map((_, i) => top + H + 2 + i * 7).concat([...Array(12)].map((_, i) => top - h - 2 - i * 7));
      button.style.left = left + 'px';
      const ok = free.find(y => { button.style.top = y + 'px'; const b = button.getBoundingClientRect(); return b.bottom <= innerHeight && b.top >= 0 && !texts.some(r => hits(b, r, 2)); });
      if (ok === undefined) button.style.top = free[0] + 'px';
    };
    place(); move(); button._move = move;
  }

  // Страница што подоцна го пишува или препишува датумот: пак се покрива, пред да се види.
  const watch = new MutationObserver(() => { if (!begun && !done && !(field && field.isConnected)) scan(); });
  function scan() {
    if (begun || done) return;
    watch.disconnect(); cover();
    watch.observe(document.querySelector('[data-sec="hero"]') || document.body, { childList: true, subtree: true, characterData: true });
  }
  function cover() {
    clear();
    const c = choose();
    // Датумот уште не е испишан (некои страници го пишуваат подоцна): другите места веќе се кријат.
    if (!c) { if (!S.edit) hideRest(); return; }
    group = c.set;
    host = group[0]; while (!group.every(g => host.contains(g)) || !(host instanceof HTMLElement) || /^(tr|td|table|tbody|time|b|i|em|strong|a)$/i.test(host.nodeName) && group.length > 1) host = host.parentElement;
    // Полето и копчето се сестри на датумот, не дел од него.
    if (group.includes(host)) {
      const h = host;
      if (/flex|grid/.test(getComputedStyle(h).display) && h.children.length && ![...h.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) group = [...h.children];
      else { const t = document.createElement('span'); t.append(...h.childNodes); h.append(t); group = [t]; undo.push(Object.assign(() => t.replaceWith(...t.childNodes), { keep: true })); }
    }
    const cs = getComputedStyle(host);
    if (cs.position === 'static') style(host, 'position', 'relative');
    if (cs.display === 'inline') style(host, 'display', 'inline-block');
    if (cs.overflow !== 'visible') style(host, 'overflow', 'visible');
    field = document.createElement('canvas'); field.className = 'ivg-x ivg-pole' + (S.edit || P.still ? ' ivg-samo' : ''); field.setAttribute('aria-hidden', 'true');
    host.append(field);
    const f = field; undo.push(Object.assign(() => f.remove(), { keep: true }));
    if (!S.edit) {
      hideRest();
      c.rest.forEach(el => mark(el, 'ivg-skrij'));
    }
    place();
    if (!S.edit) { putButton(c.hero); group.forEach(g => mark(g, 'ivg-dat')); listen(); }
    place(); if (button && button._move) button._move();
  }
  // Датумот влегува со своја анимација: полето го следи додека не се смири.
  let ticks = 0;
  const follow = setInterval(() => {
    if (begun || done || ++ticks > 60) return clearInterval(follow);
    if (field) again(); else scan();
  }, 200);
  const again = () => { place(); if (button && button._move) button._move(); };
  const go = () => { scan(); setTimeout(scan, 0); document.fonts.ready.then(scan); addEventListener('load', scan); addEventListener('resize', again); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  window.GREBI = { get field() { return field; }, get button() { return button; }, get group() { return group; }, reveal, full, get seen() { return [seen, begun, done, W, H].join(); } };
})();
