'use strict';
window.TouchPad = (() => {
  const CSS = `
  .tp-root { position: fixed; inset: 0; z-index: 20; display: none; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent;
    --tp-u: 1; --tp-l: max(16px, env(safe-area-inset-left)); --tp-r: max(16px, env(safe-area-inset-right)); --tp-t: max(12px, env(safe-area-inset-top)); --tp-b: max(16px, env(safe-area-inset-bottom)); }
  .tp-root.on { display: block; }
  @media (min-width: 700px) and (min-height: 700px) { .tp-root { --tp-u: 1.3; } }
  .tp-root * { touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; box-sizing: border-box; }
  .tp-ring { position: absolute; border-radius: 50%; background: rgba(255,255,255,.25); border: 2px solid rgba(255,255,255,.55);
    box-shadow: 0 0 0 1.5px rgba(0,0,0,.28), inset 0 0 0 1px rgba(0,0,0,.12); }
  .tp-stick { width: calc(120px * var(--tp-u)); height: calc(120px * var(--tp-u)); margin: calc(-60px * var(--tp-u)) 0 0 calc(-60px * var(--tp-u)); pointer-events: none;
    background: rgba(255,255,255,.14); opacity: .75; transition: left .22s ease-out, top .22s ease-out, opacity .22s; }
  .tp-stick.live { transition: none; opacity: 1; background: rgba(255,255,255,.25); }
  .tp-knob { left: 50%; top: 50%; width: 44%; height: 44%; margin: -22% 0 0 -22%; background: rgba(255,255,255,.4); }
  .tp-stick.live .tp-knob { background: rgba(255,255,255,.55); }
  .tp-btn { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; color: #fff; padding: 0;
    font: 900 calc(10px * var(--tp-u)) system-ui, sans-serif; letter-spacing: .5px; text-shadow: 0 1px 2px rgba(0,0,0,.7), 0 0 4px rgba(0,0,0,.35); }
  .tp-btn .tp-ic { display: flex; width: 46%; height: 46%; pointer-events: none; }
  .tp-btn svg { width: 100%; height: 100%; margin: 0; filter: drop-shadow(0 1px 1.5px rgba(0,0,0,.6)) drop-shadow(0 0 3px rgba(0,0,0,.3)); }
  .tp-btn.down { background: rgba(255,255,255,.5); transform: scale(.94); }
  .tp-btn.tp-off { display: none; }
  .tp-pause { top: var(--tp-t); right: var(--tp-r); width: calc(44px * var(--tp-u)); height: calc(44px * var(--tp-u)); }
  `;
  const PAUSE_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>';
  const DEAD = 0.15;   // stick dead zone, as a fraction of its radius

  function create(cfg) {
    const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
    const root = document.createElement('div'); root.className = 'tp-root'; root.setAttribute('aria-hidden', 'true');
    if (cfg.z != null) root.style.zIndex = cfg.z;
    const stick = document.createElement('div'); stick.className = 'tp-ring tp-stick';
    const knob = document.createElement('div'); knob.className = 'tp-ring tp-knob'; stick.appendChild(knob); root.appendChild(stick);
    const btns = {};
    const mkBtn = (b, cls) => {
      const el = document.createElement('div'); el.className = 'tp-ring tp-btn ' + cls + (b.hidden ? ' tp-off' : ''); el.dataset.tp = b.id;
      el.innerHTML = `<i class="tp-ic">${b.icon}</i>` + (b.label ? `<span>${b.label}</span>` : ''); root.appendChild(el); btns[b.id] = el; return el;
    };
    cfg.buttons.forEach((b, i) => mkBtn(b, i === 0 ? 'tp-main' : 'tp-sub'));
    if (cfg.pause) mkBtn({ id: 'pause', icon: cfg.pauseIcon || PAUSE_ICON }, 'tp-pause');
    if (cfg.before) cfg.before.before(root); else document.body.appendChild(root);

    const S = { touchMode: false, showing: false, x: 0, y: 0, lookDx: 0, lookDy: 0 };
    const held = {}, latched = {};
    const ptrs = new Map();   // pointerId -> { role: 'stick' | 'look' | 'btn', ... }
    let home = { x: 0, y: 0 }, R = 60;
    const hasStick = () => [...ptrs.values()].some((p) => p.role === 'stick');

    function layout() {
      const u = parseFloat(getComputedStyle(root).getPropertyValue('--tp-u')) || 1;
      const len = (v) => { const p = document.createElement('div'); p.style.cssText = `position:absolute;width:${v}`; root.appendChild(p); const w = p.getBoundingClientRect().width; p.remove(); return w; };
      const L = len('var(--tp-l)'), Rt = len('var(--tp-r)'), B = len('var(--tp-b)');
      const W = innerWidth, H = innerHeight;
      R = 60 * u;
      home = { x: L + R + 12 * u, y: H - B - R - 12 * u };
      if (!hasStick()) { stick.style.left = home.x + 'px'; stick.style.top = home.y + 'px'; }
      // the main button sits at the right thumb's rest, the others in an arc around it
      const main = (cfg.buttons[0].size ?? 80) * u, gap = 14 * u;
      const cx = W - Rt - main / 2 - 10 * u, cy = H - B - main / 2 - 10 * u;
      cfg.buttons.forEach((b, i) => {
        const el = btns[b.id], s = i === 0 ? main : (b.size ?? 58) * u;
        let x = cx, y = cy;
        if (i > 0) { const a = (b.angle ?? 180) * Math.PI / 180, r = b.ring != null ? b.ring * u : main / 2 + s / 2 + gap; x = cx + Math.cos(a) * r; y = cy - Math.sin(a) * r; }
        Object.assign(el.style, { width: s + 'px', height: s + 'px', left: x - s / 2 + 'px', top: y - s / 2 + 'px' });
      });
    }
    addEventListener('resize', () => { if (S.showing) layout(); });

    const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px, ${dy}px)`; };
    function stickHome() { S.x = S.y = 0; setKnob(0, 0); stick.classList.remove('live'); stick.style.left = home.x + 'px'; stick.style.top = home.y + 'px'; }
    function releaseAll() {
      ptrs.clear(); for (const k in held) held[k] = false; for (const k in latched) latched[k] = false;
      S.lookDx = S.lookDy = 0; for (const el of Object.values(btns)) el.classList.remove('down'); stickHome();
    }
    function refresh() {
      const show = S.touchMode && !!cfg.active();
      if (show !== S.showing) {
        S.showing = show; root.classList.toggle('on', show); document.documentElement.classList.toggle('tp-showing', show);
        if (show) layout(); else releaseAll();
      }
    }
    function setTouchMode(on) { if (S.touchMode !== on) { S.touchMode = on; document.documentElement.classList.toggle('tp-mode', on); refresh(); } }

    function stickMove(p, x, y) {
      let dx = x - p.x0, dy = y - p.y0; const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      setKnob(dx, dy);
      const m = Math.min(1, d / R);
      if (m < DEAD) { S.x = S.y = 0; return; }
      const s = (m - DEAD) / (1 - DEAD) / m;   // rescale: the dead zone's edge reads 0, the rim reads 1
      S.x = dx / R * s; S.y = dy / R * s;
    }

    root.addEventListener('pointerdown', (e) => {
      e.preventDefault();   // no stopPropagation: the game's own pointerdown (audio unlock) still runs
      const bEl = e.target.closest && e.target.closest('[data-tp]');
      try { root.setPointerCapture(e.pointerId); } catch (err) {}
      if (bEl) {
        const id = bEl.dataset.tp; held[id] = true; latched[id] = true; bEl.classList.add('down');
        ptrs.set(e.pointerId, { role: 'btn', id });
      } else if (e.clientX < innerWidth * 0.4) {
        if (hasStick()) return;
        // the stick floats: its centre lands under the thumb, kept fully on screen
        const x = Math.max(R + 4, e.clientX), y = Math.max(R + 4, Math.min(e.clientY, innerHeight - R - 4));
        const p = { role: 'stick', x0: x, y0: y }; ptrs.set(e.pointerId, p);
        stick.classList.add('live'); stick.style.left = x + 'px'; stick.style.top = y + 'px';
        stickMove(p, e.clientX, e.clientY);
      } else {
        ptrs.set(e.pointerId, { role: 'look', lx: e.clientX, ly: e.clientY });
      }
    });
    root.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      e.preventDefault();
      if (p.role === 'stick') stickMove(p, e.clientX, e.clientY);
      else if (p.role === 'look') { S.lookDx += e.clientX - p.lx; S.lookDy += e.clientY - p.ly; p.lx = e.clientX; p.ly = e.clientY; }
    });
    const letGo = (id) => { if (![...ptrs.values()].some((q) => q.role === 'btn' && q.id === id)) { held[id] = false; btns[id].classList.remove('down'); } };
    const onUp = (e) => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      ptrs.delete(e.pointerId);
      if (p.role === 'btn') letGo(p.id);
      else if (p.role === 'stick') stickHome();
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(t, onUp);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    root.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });   // no double-tap zoom or long-press callout on iOS
    root.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

    // Touch mode: on at the first touch, off on a key or mouse press (capture, so it runs before the game's listeners).
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') setTouchMode(true); else if (e.pointerType === 'mouse') setTouchMode(false); }, true);
    addEventListener('keydown', () => setTouchMode(false), true);
    addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
    try { if (matchMedia('(pointer: coarse)').matches) { S.touchMode = true; document.documentElement.classList.add('tp-mode'); } } catch (err) {}

    return {
      poll() {
        refresh();
        if (!S.showing) return { x: 0, y: 0, held: {}, pressed: {}, lookDx: 0, lookDy: 0, looking: false };
        const out = { x: S.x, y: S.y, held: { ...held }, pressed: { ...latched }, lookDx: S.lookDx, lookDy: S.lookDy,
          looking: [...ptrs.values()].some((p) => p.role === 'look') };
        for (const k in latched) { if (latched[k]) out.held[k] = true; latched[k] = false; }
        S.lookDx = S.lookDy = 0;
        return out;
      },
      padUsed() { setTouchMode(false); },
      refresh,
      setVisible(id, on) {
        const el = btns[id]; if (!el || el.classList.contains('tp-off') === !on) return;
        el.classList.toggle('tp-off', !on);
        if (!on) { for (const [k, p] of ptrs) if (p.role === 'btn' && p.id === id) ptrs.delete(k); held[id] = latched[id] = false; el.classList.remove('down'); }
      },
      setIcon(id, html) { const i = btns[id]?.querySelector('.tp-ic'); if (i && i.dataset.k !== html) { i.dataset.k = html; i.innerHTML = html; } },
      el: (id) => btns[id] || null,
      get state() {
        refresh();
        return { showing: S.showing, touchMode: S.touchMode, x: +S.x.toFixed(3), y: +S.y.toFixed(3),
          held: Object.keys(held).filter((k) => held[k]), looking: [...ptrs.values()].some((p) => p.role === 'look'),
          shown: Object.keys(btns).filter((k) => !btns[k].classList.contains('tp-off')) };
      },
    };
  }
  return { create };
})();
