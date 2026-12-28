/*
 * The couple's sign: their initials in one of six looks. One drawing for all of
 * it: the invitation's page, its opening, the editor's previews, and (through
 * _proverka/znak/izvezi.mjs) the printed card and the share picture.
 *
 * Everything is drawn on a 200 x 200 field. `shape` gives the frame's paths and
 * the box the letters have to fit in; `paint` draws on a canvas in the colour
 * set there (so a design can press it in wax or gild it), `svg` gives markup.
 */
(function (root) {
  const LOOKS = ['circle', 'wreath', 'seal', 'woven', 'oval', 'letters'];
  const f = (n) => +n.toFixed(2);
  const ring = (rx, ry) => `M${f(100 - rx)} 100A${rx} ${ry} 0 1 1 ${f(100 + rx)} 100A${rx} ${ry} 0 1 1 ${f(100 - rx)} 100Z`;
  /** A closed line at the distance r(angle) from the middle. */
  const around = (r, n = 180) => {
    let d = '';
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, q = r(a); d += `${i ? 'L' : 'M'}${f(100 + Math.cos(a) * q)} ${f(100 + Math.sin(a) * q)}`; }
    return `${d}Z`;
  };
  const dot = (x, y, r) => `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const leaf = (x, y, a, l, w) => {
    const c = Math.cos(a), s = Math.sin(a), p = (u, v) => `${f(x + u * c - v * s)} ${f(y + u * s + v * c)}`;
    return `M${p(0, 0)}C${p(l * 0.25, -w)} ${p(l * 0.7, -w)} ${p(l, 0)}C${p(l * 0.7, w)} ${p(l * 0.25, w)} ${p(0, 0)}Z`;
  };

  function wreath() {
    const R = 80, out = [];
    let stems = '', leaves = '', berries = '';
    for (const side of [1, -1]) {
      const at = (t) => { const a = Math.PI / 2 - side * (0.1 + t * 2.62); return [100 + Math.cos(a) * R, 100 + Math.sin(a) * R, a - side * Math.PI / 2]; };
      for (let i = 0; i <= 30; i++) { const [x, y] = at(i / 30); stems += `${i ? 'L' : 'M'}${f(x)} ${f(y)}`; }
      for (let i = 0; i < 12; i++) {
        const [x, y, d] = at((i + 0.6) / 12), k = 1 - 0.028 * i;
        leaves += leaf(x, y, d + 0.62, 19 * k, 4.6 * k) + leaf(x, y, d - 0.62, 19 * k, 4.6 * k);
        if (i % 3 === 1) { const o = at((i + 1.05) / 12); berries += dot(100 + (o[0] - 100) * 1.1, 100 + (o[1] - 100) * 1.1, 2.1); }
      }
      const [x, y, d] = at(1); leaves += leaf(x, y, d, 15, 3.6);
    }
    out.push({ d: stems, w: 1.6 }, { d: leaves }, { d: berries }, { d: 'M100 181C92 172 82 174 86 180C89 185 96 184 100 181C108 172 118 174 114 180C111 185 104 184 100 181M99 182Q96 189 89 193M101 182Q104 189 111 193', w: 1.8 });
    return out;
  }

  function braid() {
    // two strands round the letters, each passing over the other in turn
    const n = 24, strand = (s) => (a) => 86 + s * 5.6 * Math.sin(a * n / 2);
    const out = [];
    for (const s of [1, -1]) {
      let d = '';
      for (let i = 0; i < n; i++) {
        const mid = (i / n) * Math.PI * 2, over = (i + (s > 0 ? 0 : 1)) % 2 === 0, half = Math.PI / n;
        const from = mid - half, to = mid + half, cut = 0.36 * half;
        const piece = (u, v) => { let q = ''; for (let j = 0; j <= 10; j++) { const a = u + ((v - u) * j) / 10, r = strand(s)(a); q += `${j ? 'L' : 'M'}${f(100 + Math.cos(a) * r)} ${f(100 + Math.sin(a) * r)}`; } return q; };
        d += over ? piece(from, to) : piece(from, mid - cut) + piece(mid + cut, to);
      }
      out.push({ d, w: 2.8 });
    }
    return out;
  }

  function shape(look, count) {
    const two = count > 1;
    switch (look) {
      case 'circle': return { paths: [{ d: ring(92, 92), w: 3 }, { d: ring(85, 85), w: 1.1 }], box: { cx: 100, cy: 100, w: two ? 122 : 100, h: two ? 62 : 84 } };
      case 'wreath': return { paths: wreath(), box: { cx: 100, cy: 100, w: two ? 104 : 88, h: two ? 54 : 74 } };
      case 'seal': return {
        paths: [
          { d: around((a) => 91 + 2.6 * Math.sin(3 * a + 0.6) + 1.7 * Math.sin(5 * a + 2) + 0.9 * Math.sin(9 * a)), w: 4.2 },
          { d: ring(74, 74), w: 2 },
          { d: Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return dot(100 + Math.cos(a) * 80.5, 100 + Math.sin(a) * 80.5, 1.25); }).join('') },
        ],
        box: { cx: 100, cy: 100, w: two ? 108 : 88, h: two ? 56 : 76 },
      };
      case 'woven': return { paths: braid(), box: { cx: 100, cy: 100, w: two ? 112 : 88, h: two ? 92 : 76 }, woven: two };
      case 'oval': return {
        paths: [
          { d: ring(68, 94), w: 2.6 }, { d: ring(61.5, 87.5), w: 1 },
          { d: `M70 150Q100 160 130 150M70 50Q100 40 130 50`, w: 1.2 },
          { d: leaf(100, 155, Math.PI, 17, 3.4) + leaf(100, 155, 0, 17, 3.4) + dot(100, 155, 2.6) + leaf(100, 45, Math.PI, 17, 3.4) + leaf(100, 45, 0, 17, 3.4) + dot(100, 45, 2.6) },
        ],
        box: { cx: 100, cy: 100, w: two ? 98 : 84, h: two ? 56 : 74 },
      };
      default: return {
        paths: two ? [{ d: 'M100 52L100 148', w: 1.8 }, { d: dot(100, 46, 2.6) + dot(100, 154, 2.6) }] : [{ d: 'M62 160L92 160M108 160L138 160', w: 1.8 }, { d: dot(100, 160, 2.6) }],
        box: two ? { cx: 100, cy: 100, w: 176, h: 78, gap: 26 } : { cx: 100, cy: 92, w: 150, h: 104 },
      };
    }
  }

  let probe = null;
  const measurer = () => (probe = probe || document.createElement('canvas').getContext('2d'));

  /** Where each letter stands: the same size for both, as large as the box allows. */
  function place(ini, s, font) {
    const g = measurer(), b = s.box, set = (z) => { g.font = font.replace('$', `${z}px`); };
    set(100);
    const m = ini.map((t) => g.measureText(t)), cap = g.measureText('Н').actualBoundingBoxAscent || 70;
    const w = m.map((q) => q.actualBoundingBoxLeft + q.actualBoundingBoxRight);
    // side by side with a gap, or (woven) the second lower, across the first one's corner
    const gap = s.woven ? -0.2 * Math.min(...w) : 0;
    const total = (z) => w.reduce((a, q) => a + q * z, 0) + (ini.length > 1 ? (s.woven ? gap * z : b.gap || cap * z * 0.14) : 0);
    let z = b.h / cap; const h = s.woven ? 0.42 : 0;
    if (h) z /= 1 + h;
    if (total(z) > b.w) z *= b.w / total(z);
    let x = b.cx - total(z) / 2;
    if (b.gap && ini.length > 1) { const side = Math.max(...w) * z; if (side * 2 + b.gap > b.w) z *= (b.w - b.gap) / (side * 2); }
    return ini.map((t, i) => {
      const width = w[i] * z;
      let left = x;
      if (b.gap && ini.length > 1) left = i ? b.cx + b.gap / 2 : b.cx - b.gap / 2 - width; // the line stays in the middle
      const y = b.cy + (cap * z) / 2 + (h ? (i ? 1 : -1) * (cap * z * h) / 2 : 0);
      x += width + (s.woven ? gap * z : cap * z * 0.14);
      return { t, x: left + m[i].actualBoundingBoxLeft * z, y, size: z * 100 };
    });
  }

  const clean = (ini) => (ini || []).filter(Boolean).slice(0, 2);
  const known = (look) => LOOKS.includes(look);
  const FONT = '500 $ "Playfair Display",Georgia,serif';

  /** Draws the sign in the canvas's own colour, `size` wide, with its middle at cx, cy. */
  function paint(g, { look, ini, font = FONT, cx, cy, size, line = 1, frame = true }) {
    const L = clean(ini);
    if (!known(look) || !L.length) return false;
    const s = shape(look, L.length), at = place(L, s, font), t = g.getTransform ? g.getTransform() : { a: 1 };
    const side = Math.ceil(size * Math.max(1, Math.abs(t.a))), k = side / 200, colour = g.fillStyle; // as sharp as the canvas it goes on
    const layer = (draw) => {
      const c = document.createElement('canvas'); c.width = c.height = side;
      const x = c.getContext('2d'); x.scale(k, k); x.fillStyle = x.strokeStyle = colour; x.lineJoin = x.lineCap = 'round'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
      draw(x); return c;
    };
    const letter = (x, p, line) => { x.font = font.replace('$', `${p.size}px`); if (line) { x.lineWidth = line; x.strokeText(p.t, p.x, p.y); } x.fillText(p.t, p.x, p.y); };
    const all = layer((x) => {
      if (frame) for (const p of s.paths) { const q = new Path2D(p.d); if (p.w) { x.lineWidth = p.w * line; x.stroke(q); } else x.fill(q); }
      if (!s.woven) { at.forEach((p) => letter(x, p)); return; }
      const first = layer((u) => { letter(u, at[0]); u.globalCompositeOperation = 'destination-out'; letter(u, at[1], 6); });
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(first, 0, 0); x.restore();
      letter(x, at[1]);
    });
    g.drawImage(all, cx - size / 2, cy - size / 2, size, size);
    return true;
  }

  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let nth = 0;

  /** The sign as markup, in the colour of the text around it. */
  function svg({ look, ini, font = FONT, frame = true, attrs = '' }) {
    const L = clean(ini);
    if (!known(look) || !L.length) return '';
    const s = shape(look, L.length), at = place(L, s, font), id = `znak${++nth}`;
    const text = (p, more = '') => `<text x="${f(p.x)}" y="${f(p.y)}" style="font:${esc(font.replace('$', `${f(p.size)}px`)).replace(/&quot;/g, "'")};letter-spacing:0"${more}>${esc(p.t)}</text>`;
    const lines = frame ? s.paths.map((p) => (p.w ? `<path d="${p.d}" fill="none" stroke="currentColor" stroke-width="${p.w}"/>` : `<path d="${p.d}"/>`)).join('') : '';
    const letters = !s.woven ? at.map((p) => text(p)).join('')
      : `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><path fill="#fff" d="M0 0h200v200h-200z"/>${text(at[1], ' fill="#000" stroke="#000" stroke-width="6"')}</mask><g mask="url(#${id})">${text(at[0])}</g>${text(at[1])}`;
    return `<svg class="znak"${attrs} viewBox="0 0 200 200" fill="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${lines}${letters}</svg>`;
  }

  root.ZNAK = { LOOKS, shape, place, paint, svg };
}(typeof window === 'undefined' ? globalThis : window));
