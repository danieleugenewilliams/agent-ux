'use strict';
// ===========================================================================
// Title screen: ROBOT BATTLE, then "who's playing?" with a big tile per child
// (pickChild(), the same path as __rb.player(name)), then a big tile per pilot. A tap
// (or the d-pad / ◀ ▶ keys and A / Enter) picks one; picking a pilot starts the game:
// startGame(), the same path as __rb.start(pilot). On the pilot pick, the ◀ chip, Esc /
// Backspace or pad B goes back to who's playing. The sim already runs behind it, so
// the mech idles in the meadow.
// #49: who's playing has a tile per profile (in the order they were made), then Guest, then ➕ (the maker: Maker below;
// at PROFILE.max it shows 🔒 12/12 and a tap buzzes). The tiles wrap (4 a row, 3 on a phone) and scroll after 3 rows,
// keeping the cursor in view; ◀ ▶ ▲ ▼ (and A D W S, the d-pad) move it. kid = the cursor, a tile's place (CHILDREN's
// index; CHILDREN.length is ➕). It starts on the last player on this device (robotbattle.child), or on Guest when there's
// none or that profile is gone. Nothing is picked until the child confirms (a tap, Enter / Space, pad A or Start).
// ===========================================================================
const Title = {
  cur: 0, kid: null,
  get on() { return $('start').classList.contains('on'); },
  // the tiles: [ids in order], ➕ as '+'
  tiles() { return [...CHILDREN.map((C) => C.id), '+']; },
  build() {
    const last = pilotOf(store.get('pilot', '')); this.cur = last ? PILOTS.indexOf(last) : 0;
    if (this.kid == null) this.home();
    this.drawKids();
    $('pilots').innerHTML = PILOTS.map((P) => `<button class="pilot" data-p="${P.id}" aria-label="${P.name}" style="--c:${P.hex}"><img alt="" src="${pilotFace(P).toDataURL()}"><span>${P.name}</span></button>`).join('');
    this.draw();
  },
  // the cursor's starting place: the last player on this device, else Guest
  home() { const kid = childOf(store.get('child', '')); this.kid = CHILDREN.indexOf(kid || GUEST); return this.kid; },
  // (#49: the cursor stays on the same tile when tiles come in before it: keep = its id before the change)
  drawKids(keep) {
    const full = Profiles.full();
    if (keep != null && this.tiles().includes(keep)) this.kid = this.tiles().indexOf(keep);
    $('kids').innerHTML = CHILDREN.map((C) => `<button class="pilot kid" data-k="${C.id}" aria-label="${esc(C.name)}" style="--c:${C.hex}"><b class="face">${icon(C.ic)}</b><span>${esc(C.name)}</span></button>`).join('')
      + `<button class="pilot kid add${full ? ' full' : ''}" data-k="+" aria-label="${full ? `Full: ${PROFILE.max} of ${PROFILE.max}` : 'New player'}" style="--c:#ffffff">`
      + `<b class="face">${icon(full ? 'lock' : 'plus')}</b><span>${full ? `${PROFILE.max}/${PROFILE.max}` : ''}</span></button>`;
    this.kid = clamp(this.kid ?? 0, 0, CHILDREN.length);
  },
  draw() {
    const title = !Game.pilot, st = $('start'), C = Game.child;
    st.classList.toggle('title', title);
    st.classList.toggle('who', title && !C);
    st.classList.toggle('make', title && !C && Maker.on);
    [...$('kids').children].forEach((b, i) => b.classList.toggle('cur', i === this.kid));
    if (title && !C && !Maker.on) this.inView();
    [...$('pilots').children].forEach((b, i) => b.classList.toggle('cur', i === this.cur));
    const P = Game.pilot, who = $('who');
    if (P && who.dataset.p !== P.id) { who.dataset.p = P.id; who.style.setProperty('--c', P.hex); who.innerHTML = `<img alt="" src="${pilotFace(P).toDataURL()}"><span>${P.name}</span>`; }
    const kb = $('kidB');
    if (C && (kb.dataset.k !== C.id || kb.dataset.n !== C.name)) { kb.dataset.k = C.id; kb.dataset.n = C.name; kb.style.setProperty('--c', C.hex); kb.innerHTML = `<span class="back">${icon('back')}</span><b class="face">${icon(C.ic)}</b><span>${esc(C.name)}</span>`; }
    Progress.drawBadge();
    drawPauseMenu();
    WavePick.draw();   // #129: the wave chip (and the picker, while it's open)
    ModePick.draw();   // #132: the mode chip
    WorldPick.draw();  // #167: the world chip
    $('parentB').classList.toggle('on', this.on && !Maker.on);   // the parent button: title / pause screen only (#49: not over the maker)
  },
  // scroll the tiles so the cursor's tile shows whole
  inView() {
    const box = $('kids'), b = box.children[this.kid]; if (!b || box.scrollHeight <= box.clientHeight) return;
    const pad = 12, top = b.offsetTop - box.offsetTop, bot = top + b.offsetHeight;
    if (top - pad < box.scrollTop) box.scrollTop = Math.max(0, top - pad);
    else if (bot + pad > box.scrollTop + box.clientHeight) box.scrollTop = bot + pad - box.clientHeight;
  },
  // tiles a row, as laid out now (the CSS grid's columns)
  cols() { const n = getComputedStyle($('kids')).gridTemplateColumns.split(' ').filter((c) => c && c !== 'none').length; return n || (innerWidth <= 700 ? 3 : 4); },
  // move the cursor: dx along the tiles (wrapping), dy a row up or down (wrapping top to bottom); returns the new place
  move(dx, dy) {
    const n = CHILDREN.length + 1, c = this.cols();
    let k = this.kid;
    if (dx) k = (k + dx + n) % n;
    if (dy > 0) k = k + c < n ? k + c : Math.floor(k / c) < Math.floor((n - 1) / c) ? n - 1 : k % c;
    if (dy < 0) { if (k - c >= 0) k -= c; else { const last = Math.floor((n - 1) / c) * c + (k % c); k = last < n ? last : n - 1; } }
    if (k !== this.kid) { this.kid = k; this.draw(); if (!Game.manual) Sfx.click(); }
    return k;
  },
  // confirm the tile under the cursor: a child's tile picks them; ➕ opens the maker (buzzes when full). how: what did it
  // ('pad' shows the maker's letter board)
  activate(how) {
    if (this.kid < CHILDREN.length) { Sfx.unlock(); if (!Game.manual) Sfx.click(); return pickChild(CHILDREN[this.kid].id); }
    return Maker.open(how);
  },
  // pad Start on who's playing: picks the tile under the cursor (in the maker: saves); then the pilot
  start() { if (Maker.on) return Maker.save(); if (!Game.child) return this.activate('pad'); if (WavePick.on) return WavePick.choose(WavePick.cur); return startGame(PILOTS[this.cur].id); },   // (#129: in the wave picker it picks)
  // keys and pad on the title (not in manual mode: checks use __rb.player / __rb.start)
  input(pad) {
    if (Game.manual || !this.on || Progress.mode || Garage.on) return;
    if (Maker.on) { if (pad) Maker.pad(pad); return; }
    const kp = (...c) => c.some((k) => keysPressed.has(k));
    const d = (kp('ArrowRight', 'KeyD') || pad?.rightP ? 1 : 0) - (kp('ArrowLeft', 'KeyA') || pad?.leftP ? 1 : 0);
    if (!Game.pilot && !Game.child) {
      const dy = (kp('ArrowDown', 'KeyS') || pad?.downP ? 1 : 0) - (kp('ArrowUp', 'KeyW') || pad?.upP ? 1 : 0);
      if (d || dy) this.move(d, dy);
      if (kp('Enter', 'Space') || pad?.aP) this.activate(pad?.aP ? 'pad' : 'keys');
    } else if (!Game.pilot) {
      const n = PILOTS.length;
      if (kp('Escape', 'Backspace') || pad?.bP) { pickChild(null); Sfx.click(); return; }
      if ((kp('ArrowUp', 'KeyW') || pad?.upP) && WavePick.shown) { WavePick.open(); return; }   // #129: ▲ / the d-pad's up: the wave picker
      if (kp('ArrowDown', 'KeyS') || pad?.downP) { ModePick.cycle(); return; }                  // #132: ▼ / the d-pad's down: the next mode
      if (kp('KeyE') || pad?.xP) { WorldPick.toggle(); return; }                               // #167: E / pad X: waves or the endless world
      if (d) { this.cur = (this.cur + d + n) % n; this.draw(); Sfx.click(); }
      if (kp('Enter', 'Space') || pad?.aP) startGame(PILOTS[this.cur].id);
    } else if (kp('KeyT') || pad?.yP) Progress.openGrid('pause');      // ⭐ my facts
    else if (kp('KeyG') || pad?.xP) Garage.open('pause');             // 🔧 the garage
    // #275: the 2 Players and Battle buttons, from the keys and the pad too (only while their buttons show: in the world, and
    // together). P / pad Back: 2 Players; B / pad B: Battle on or off. (Not LB / RB or the digits: they pick weapons even paused.)
    // P opens it keyed (its cursor shows, as the arrows would), so Enter never picks a button the player can't see
    else if (kp('KeyP') && Two.may()) pauseTwo(true);
    else if (pad?.backP && Two.may()) pauseTwo();
    else if ((kp('KeyB') || pad?.bP) && Two.may() && Two.peer?.hi) pauseBattle();
    else if (kp('Enter') || pad?.aP) startPlay();
  },
};
// #49: the maker, from the ➕ tile: an icon (PROFILE.icons) and a colour (PROFILE.colors), with a live tile preview (it
// starts on an icon and a colour nobody has yet), and a name (Profiles.nameWhy's rules). The keyboard types the name (into
// its box, wherever the cursor is); touch uses the device's keyboard (a tap on the box); the pad gets an A–Z letter board.
// The cursor (keys and pad) moves over the box, the board, the icons, the colours and ✖ ✔ by where they are on screen
// (◀ ▶ ▲ ▼, the d-pad); an icon or colour is picked as the cursor lands on it. Enter: a letter types it, ✖ goes back, anything
// else saves; pad A: the same, but on an icon or colour it only picks it. Pad X deletes a letter, B goes back, Start saves. Esc goes back. ✔ saves the
// profile and goes on to the pilot pick (as that child: pickChild); a name that can't be one buzzes and says why.
// #161: and the ladder, LADDER_LOOK's two buttons: Start from the beginning (picked at first) or Quick check. A tap picks one;
// the cursor landing on one picks it, as on an icon; Enter there saves, pad A only picks.
const MAKER_WHY = { 'no name': ['tag', 'Type a name'], 'name taken': ['tag', 'That name is taken'], reserved: ['tag', 'Guest is taken'],
  'bad name': ['tag', 'Letters and numbers only'], full: ['lock', `${PROFILE.max} players is the most`] };
const Maker = {
  on: false, name: '', icon: null, color: null, ladder: PROFILE.ladder, why: null, at: 'name', board: false,
  init() {
    const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    $('mkBoard').innerHTML = L.map((c) => `<button data-mk="key:${c}" aria-label="${c}">${c}</button>`).join('') + `<button data-mk="key: " class="sp" aria-label="Space">${icon('space')}</button>`;
    $('mkIcons').innerHTML = PROFILE.icons.map((n) => `<button data-mk="icon:${n}" aria-label="${n}">${icon(n)}</button>`).join('');
    $('mkColors').innerHTML = PROFILE.colors.map((h) => `<button data-mk="color:${h}" aria-label="colour ${h}" style="--c:${h}"></button>`).join('');
    $('mkLad').innerHTML = Object.entries(LADDER_LOOK).map(([id, L]) => `<button data-mk="ladder:${id}" aria-label="${L.name}"><b class="mkLi">${icon(L.ic)}</b><span>${L.name}</span></button>`).join('');
    const m = $('maker');
    m.addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest('[data-mk]'); if (!b) return;
      if (e.detail === 0 && !e.pointerType) return;   // the keys (Enter / Space on a focused button): Maker.key has it
      this.at = b.dataset.mk;
      if (this.at === 'name') { this.draw(); return; }
      this.activate();
      // (a mouse leaves the typing in the box; a tap doesn't, so the device's keyboard only comes up on a tap on the box)
      if (this.on && e.pointerType === 'mouse' && !this.at.startsWith('key:')) $('mkName').focus({ preventScroll: true });
    });
    m.addEventListener('focusin', (e) => { const b = e.target.closest('[data-mk]'); if (b && b.dataset.mk !== this.at) { this.at = b.dataset.mk; this.pickAt(); this.draw(); } });
    $('mkName').addEventListener('input', (e) => { this.setName(e.target.value); });
  },
  // what the hooks see: null when shut
  status() { return this.on ? { name: this.name, icon: this.icon, color: this.color, ladder: this.ladder, why: this.why, board: this.board, at: this.at } : null; },
  open(how) {
    if (Profiles.full()) { if (!Game.manual) Sfx.buzz(); const b = $('kids').lastElementChild; b?.classList.remove('shake'); void b?.offsetWidth; b?.classList.add('shake'); return { ok: false, why: 'full' }; }
    if (Game.pilot || Game.child) return { ok: false, why: 'not on who\'s playing' };
    const s = Profiles.suggest();
    Object.assign(this, { on: true, name: '', icon: s.icon, color: s.color, ladder: PROFILE.ladder, why: null, at: 'name', board: how === 'pad' || padConnected() });
    Title.kid = CHILDREN.length;
    $('mkName').value = '';
    $('maker').scrollTop = 0;
    Title.draw(); this.draw();
    if (how !== 'pad' && how !== 'touch') $('mkName').focus({ preventScroll: true });
    if (!Game.manual) { Sfx.unlock(); Sfx.click(); }
    return { ok: true, maker: this.status() };
  },
  close() {
    if (!this.on) return { ok: false, why: 'not open' };
    this.on = false; $('mkName').blur(); Title.kid = CHILDREN.length; Title.draw();
    if (!Game.manual) Sfx.click();
    return { ok: true };
  },
  setName(v) {
    const n = String(v ?? '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/^ +/, '').replace(/ {2,}/g, ' ').slice(0, PROFILE.nameMax);
    this.name = n; this.why = null;
    if ($('mkName').value !== n) $('mkName').value = n;
    this.draw();
    return n;
  },
  type(ch) { if (this.name.length >= PROFILE.nameMax) { if (!Game.manual) Sfx.buzz(); return this.name; } if (!Game.manual) Sfx.click(); return this.setName(this.name + ch); },
  del() { return this.setName(this.name.slice(0, -1)); },
  // the icon, colour or ladder under the cursor is the one picked
  pickAt() {
    const [k, v] = this.at.split(/:(.*)/s);
    if (k === 'icon') this.icon = v; else if (k === 'color') this.color = v; else if (k === 'ladder' && Object.hasOwn(LADDERS, v)) this.ladder = v;
  },
  activate() {
    const [k, v] = this.at.split(/:(.*)/s);
    if (k === 'key') return this.type(this.name === '' || this.name.endsWith(' ') ? v : v.toLowerCase());   // (Max, not MAX)
    if (k === 'back') return this.close();
    if (k === 'icon' || k === 'color' || k === 'ladder') { this.pickAt(); this.draw(); if (!Game.manual) Sfx.click(); return { ok: true }; }
    return this.save();
  },
  save() {
    if (!this.on) return { ok: false, why: 'not open' };
    const res = Profiles.add(this.name, this.icon, this.color, this.ladder);
    if (!res.ok) {
      this.why = res.why; this.draw();
      if (!Game.manual) Sfx.buzz();
      const el = $('mkPrev'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
      return res;
    }
    this.on = false; $('mkName').blur();
    Title.drawKids();
    pickChild(res.id);   // on to the pilot pick, as the new profile
    if (!Game.manual) Sfx.unlock();
    return res;
  },
  // the cursor's spots, on screen now (the board only when it shows)
  spots() { return [...$('maker').querySelectorAll('[data-mk]')].filter((el) => el.getClientRects().length); },
  // move the cursor to the nearest spot that way (dx, dy: -1, 0, 1); none that way: wrap to the far end of the row / column
  move(dx, dy) {
    const all = this.spots(), cur = all.find((el) => el.dataset.mk === this.at) || all[0]; if (!cur) return;
    const c = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height, w: r.width }; };
    const p = c(cur), score = (q) => { const ax = (q.x - p.x) * dx + (q.y - p.y) * dy, off = dx ? Math.abs(q.y - p.y) : Math.abs(q.x - p.x); return ax > 4 ? ax + off * 3 : Infinity; };
    let best = null, bs = Infinity;
    for (const el of all) { if (el === cur) continue; const s = score(c(el)); if (s < bs) { bs = s; best = el; } }
    if (!best) {   // wrap: the farthest spot the other way in the same row (◀ ▶) or column (▲ ▼)
      let far = -Infinity;
      for (const el of all) { const q = c(el), same = dx ? Math.abs(q.y - p.y) < p.h / 2 : Math.abs(q.x - p.x) < Math.max(p.w, q.w) / 2; const back = -((q.x - p.x) * dx + (q.y - p.y) * dy); if (el !== cur && same && back > far) { far = back; best = el; } }
    }
    if (!best) return;
    this.at = best.dataset.mk; this.pickAt(); this.draw();
    if (document.activeElement && document.activeElement !== $('mkName') && $('maker').contains(document.activeElement)) best.focus({ preventScroll: true });
    if (!Game.manual) Sfx.click();
  },
  draw() {
    if (!this.on) return;
    const P = $('mkPrev'), shown = this.name.trim();
    P.style.setProperty('--c', this.color);
    P.innerHTML = `<b class="face">${icon(this.icon)}</b><span>${shown ? esc(shown) : '&nbsp;'}</span>`;
    $('maker').style.setProperty('--c', this.color);
    $('mkBoard').classList.toggle('on', this.board);
    for (const el of $('maker').querySelectorAll('[data-mk]')) {
      const k = el.dataset.mk;
      el.classList.toggle('cur', k === this.at);
      el.classList.toggle('on', k === 'icon:' + this.icon || k === 'color:' + this.color || k === 'ladder:' + this.ladder);
      if (k.startsWith('ladder:')) el.setAttribute('aria-pressed', String(k === 'ladder:' + this.ladder));
    }
    const w = this.why && MAKER_WHY[this.why];
    $('mkWhy').innerHTML = w ? `${icon('warn')}${icon(w[0])}<span>${w[1]}</span>` : '';
    $('mkWhy').classList.toggle('on', !!w);
    const el = this.spots().find((q) => q.dataset.mk === this.at), box = $('maker');
    if (el && box.scrollHeight > box.clientHeight) {
      const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (r.top < b.top + 8) box.scrollTop -= b.top + 8 - r.top; else if (r.bottom > b.bottom - 8) box.scrollTop += r.bottom - (b.bottom - 8);
    }
  },
  // the keys while the maker is up (every key comes here first: Enter must not confirm a robot's name)
  key(e) {
    const inBox = e.target === $('mkName'), c = e.code;
    if (c === 'Escape') { e.preventDefault(); if (!e.repeat) this.close(); return; }
    // (Enter: a letter types it, ✖ goes back, anything else saves, an icon, colour or ladder under the cursor included: it's picked)
    if (c === 'Enter' || c === 'NumpadEnter') { e.preventDefault(); if (!e.repeat) { if (/^(icon|color|ladder):/.test(this.at)) this.save(); else this.activate(); } return; }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[c];
    if (d) { if (inBox && this.at === 'name' && d[0]) return; e.preventDefault(); this.move(...d); return; }
    if (c === 'Tab' || inBox) return;   // typing in the box is the browser's (the input event tidies it)
    if (c === 'Backspace') { e.preventDefault(); this.del(); return; }
    if (e.key && e.key.length === 1 && /[\p{L}\p{N} ]/u.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); this.type(e.key.toUpperCase() === e.key || this.name ? e.key : e.key.toUpperCase()); }
  },
  // the pad while the maker is up (Start is gatherInput's: it saves)
  pad(pad) {
    if (!this.board) { this.board = true; this.draw(); }
    if (pad.bP) { this.close(); return; }
    if (pad.xP) { this.del(); return; }
    const dx = (pad.rightP ? 1 : 0) - (pad.leftP ? 1 : 0), dy = (pad.downP ? 1 : 0) - (pad.upP ? 1 : 0);
    if (dx || dy) this.move(dx, dy);
    if (pad.aP) this.activate();
  },
};
// #129 (a child's answers: a wave picker for the waves already cleared, saved children only, the squad and the bag kept): on
// the pilot pick, a saved child who has cleared a wave gets the wave chip (the wave the run starts at, 1 at first); a tap on
// it, ▲ / W or the d-pad's up opens a small grid of tiles, waves 1 to their best + 1, a boss wave's (Waves.boss) marked ⚔️.
// A tap on a tile picks it; the keys' arrows / WASD and the d-pad move a cursor (it starts on the pick, and doesn't wrap),
// Enter / Space or pad A (or Start) picks it, and Esc / Backspace, pad B, ✖ or a tap outside close it with the pick as it
// was. The pick is only the start: the run's first wave (firstWave) is Waves.spawn's as ever, so wave N's robots, boss,
// copier, satellite and Ninja crew are what wave N always brings, and nothing else (the squad, the bag) is touched. A pick is
// the child's own: it goes back to wave 1 when who's playing changes, and is clamped to their range when the run starts.
// Hidden for Guest, for nobody, for a child with nothing cleared and on a page opened with ?wave=N (the address picks).
const WavePick = {
  on: false, pick: 1, cur: 1, drawn: '',
  // the highest wave whoever is playing has cleared, as the picker reads it (0 on a ?wave=N page: the picker is hidden)
  best() { return WAVE_JUMP ? 0 : Facts.waveBest(); },
  top() { return Math.min(WAVES_MAX, this.best() + 1); },
  offer() { return Array.from({ length: this.top() }, (_, i) => i + 1); },
  get shown() { return !!Game.child && !Game.pilot && Title.on && !Maker.on && this.best() >= 1 && !WorldPick.on; },   // (#167: no waves in the world)
  // the wave the run starts at: the pick, if whoever is playing can start there (else wave 1)
  wave() { const n = this.pick; return Number.isInteger(n) && n >= 1 && n <= this.top() ? n : 1; },
  reset() { this.pick = 1; if (this.on) this.close(true); else this.draw(); },
  init() {
    $('waveB').addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0 && !e.pointerType) return; this.open(); });   // (a key's click: ▲ opens it)
    $('wavePickX').addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    $('wavePick').addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.detail === 0 && !e.pointerType) return;   // (Enter / Space on a focused tile: WavePick.key has it)
      const t = e.target.closest('.wt');
      if (t) this.choose(+t.dataset.n); else if (!e.target.closest('.wpanel')) this.close();   // a tap outside the panel closes it
    });
  },
  open() {
    if (!this.shown) return { ok: false, why: Game.pilot ? 'playing' : !Game.child ? 'nobody playing' : 'nothing cleared' };
    this.on = true; this.cur = this.wave();
    this.draw();
    if (!Game.manual) { Sfx.unlock(); Sfx.click(); }
    return { ok: true, ...this.status() };
  },
  close(quiet) {
    if (!this.on) return { ok: false, why: 'not open' };
    this.on = false; this.draw();
    if (!Game.manual && !quiet) Sfx.click();
    return { ok: true, ...this.status() };
  },
  // pick wave n (one of offer()) to start at; the picker closes
  choose(n) {
    if (!(Number.isInteger(n) && n >= 1 && n <= this.top()) || !Game.child || Game.pilot) return { ok: false, why: 'not one of the waves', offer: this.offer() };
    this.pick = n; this.on = false; this.draw();
    if (!Game.manual) Sfx.click();
    return { ok: true, ...this.status() };
  },
  cols() { const n = getComputedStyle($('waveTiles')).gridTemplateColumns.split(' ').filter((c) => c && c !== 'none').length; return n || 5; },
  // the cursor: dx along the tiles, dy a row up or down (the last row may be short: down onto it lands on its last tile)
  move(dx, dy) {
    const top = this.top(), c = this.cols(); let k = this.cur;
    if (dx) k = clamp(k + dx, 1, top);
    if (dy > 0) k = k + c <= top ? k + c : Math.ceil(k / c) < Math.ceil(top / c) ? top : k;
    if (dy < 0 && k - c >= 1) k -= c;
    if (k !== this.cur) { this.cur = k; this.draw(); if (!Game.manual) Sfx.click(); }
    return k;
  },
  // the keys while it's open (every key comes here first, so Enter doesn't also start a pilot)
  key(e) {
    const c = e.code; e.preventDefault();
    if (e.repeat && !/^Arrow|^Key[WASD]$/.test(c)) return;
    const d = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[c];
    if (d) this.move(...d);
    else if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') this.choose(this.cur);
    else if (c === 'Escape' || c === 'Backspace') this.close();
  },
  // the pad while it's open
  pad(pad) {
    if (!pad) return;
    if (pad.bP) { this.close(); return; }
    const dx = (pad.rightP ? 1 : 0) - (pad.leftP ? 1 : 0), dy = (pad.downP ? 1 : 0) - (pad.upP ? 1 : 0);
    if (dx || dy) this.move(dx, dy);
    if (pad.aP || pad.startP) this.choose(this.cur);
  },
  draw() {
    const show = this.shown; if (!show && this.on) this.on = false;
    const n = this.wave(), boss = Waves.boss(n), chip = $('waveB');
    chip.classList.toggle('on', show); chip.classList.toggle('boss', boss);
    $('waveBN').textContent = n; chip.setAttribute('aria-label', `Start wave: ${n}${boss ? ', a boss wave' : ''}`);
    $('wavePick').classList.toggle('on', this.on);
    if (!this.on) return;
    const top = this.top(), key = [top, n, this.cur].join();
    if (key !== this.drawn) {
      this.drawn = key;
      const T = $('waveTiles'); T.style.setProperty('--cols', Math.min(5, top));
      T.innerHTML = this.offer().map((w) => { const b = Waves.boss(w);
        return `<button class="wt${b ? ' boss' : ''}${w === n ? ' on' : ''}${w === this.cur ? ' cur' : ''}" data-n="${w}"${b ? ' data-boss="1"' : ''} aria-label="Wave ${w}${b ? ', a boss wave' : ''}">${b ? `<span class="wb">${icon('sword')}</span>` : ''}<b>${w}</b></button>`; }).join('');
    }
    this.inView();
  },
  // scroll the tiles so the cursor's tile shows whole
  inView() {
    const box = $('waveTiles'), t = box.querySelector('.wt.cur'); if (!t || box.scrollHeight <= box.clientHeight) return;
    const pad = 6, b = box.getBoundingClientRect(), r = t.getBoundingClientRect();
    if (r.top - pad < b.top) box.scrollTop -= b.top - r.top + pad; else if (r.bottom + pad > b.bottom) box.scrollTop += r.bottom + pad - b.bottom;
  },
  // what the hooks see: shown = the chip is up; tiles = the open grid read back ({ n, boss, on: the pick, cur })
  status() {
    const chip = $('waveB');
    return { shown: this.shown, on: this.on, best: this.best(), offer: this.offer(), boss: this.offer().filter((w) => Waves.boss(w)), pick: this.wave(), cur: this.on ? this.cur : null,
      chipN: chip.classList.contains('on') ? +$('waveBN').textContent : null, chipBoss: chip.classList.contains('boss'),
      tiles: this.on ? [...$('waveTiles').querySelectorAll('.wt')].map((t) => ({ n: +t.dataset.n, boss: !!t.dataset.boss && !!t.querySelector('.wb svg'), on: t.classList.contains('on'), cur: t.classList.contains('cur') })) : [] };
  },
};
// #132: the mode chip on the pilot pick: whoever is playing's mode (Facts.rec.mode, Normal for a new child; Guest's lasts
// until Guest is picked again or the page reloads). A tap on it, ▼ / S or the d-pad's down picks the next of MODES.order
// (Easy -> Normal -> Hard -> Easy) and saves it. Only before a run: once a pilot is picked the run keeps the mode it
// started with (Game.mode), the chip is gone and set() refuses
const ModePick = {
  drawn: null,
  pick() { return Game.child && Facts.rec ? modeOf(Facts.rec.mode) : 'normal'; },
  get shown() { return !!Game.child && !Game.pilot && Title.on && !Maker.on; },
  init() { $('modeB').addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0 && !e.pointerType) return; this.cycle(); }); },   // (a key's click: ▼ does it)
  set(m) {
    if (Game.pilot) return { ok: false, why: 'playing', ...this.status() };
    if (!Game.child) return { ok: false, why: 'nobody playing', ...this.status() };
    if (!Facts.setMode(m)) return { ok: false, why: 'easy, normal or hard', ...this.status() };
    this.draw();
    return { ok: true, ...this.status() };
  },
  cycle(d = 1) {
    const O = MODES.order, res = this.set(O[(O.indexOf(this.pick()) + d + O.length) % O.length]);
    if (res.ok && !Game.manual) { Sfx.unlock(); Sfx.click(); }
    return res;
  },
  draw() {
    const m = this.pick(), M = MODES[m], el = $('modeB');
    if (this.drawn !== m) {
      this.drawn = el.dataset.m = m; el.style.setProperty('--c', M.hex); el.setAttribute('aria-label', `Mode: ${M.name}`);
      [...el.querySelectorAll('.mbars i')].forEach((b, i) => b.classList.toggle('on', i < M.bars));
    }
  },
  // what the hooks see: pick = whoever is playing's mode; run = the run's (null before one); saved = as this device's storage
  // holds it (null: Guest, nobody, or no field)
  status() {
    const C = Game.child, sv = C && !C.guest ? store.get('facts.' + C.id, null) : null;
    return { pick: this.pick(), run: Game.mode, shown: this.shown, saved: sv?.mode ?? null, order: [...MODES.order] };
  },
};
// #167: the world chip on the pilot pick: Waves (the meadow, as ever) or the endless world. A tap on it, E or the pad's X
// swaps them. Only before a run (once a pilot is picked the run keeps it). Not saved: every page load starts on Waves
const WorldPick = {
  on: false, drawn: null,
  get shown() { return !!Game.child && !Game.pilot && Title.on && !Maker.on; },
  init() { $('worldB').addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0 && !e.pointerType) return; this.toggle(); }); },   // (a key's click: E does it)
  set(on) {
    if (Game.pilot) return { ok: false, why: 'playing', ...this.status() };
    this.on = !!on; if (this.on && WavePick.on) WavePick.close(true); else WavePick.draw();   // (the wave chip and picker go while the world is picked)
    this.draw();
    return { ok: true, ...this.status() };
  },
  toggle() { const res = this.set(!this.on); if (res.ok && !Game.manual) { Sfx.unlock(); Sfx.click(); } return res; },
  draw() {
    const k = this.on ? 'world' : 'waves', el = $('worldB');
    if (this.drawn !== k) { this.drawn = el.dataset.w = k; el.setAttribute('aria-label', this.on ? 'Play: the endless world' : 'Play: waves'); }
  },
  status() { return { on: this.on, shown: this.shown, run: !!Game.world }; },
};
// #129: the wave the run's first wave out is: ?wave=N's (#122), else the wave picker's pick (1 unless a saved child picked one)
function firstWave() { return WAVE_JUMP ? START_WAVE : WavePick.wave(); }
// Who's playing: load child `c`'s record (an id, a name or an index into CHILDREN) and go on to the
// pilot pick; null goes back to who's playing. The last child picked is remembered for next time
// (the tile is highlighted); Guest's record is never saved. Mid-game it swaps whose record is used.
function pickChild(c) {
  if (c == null) { if (Game.pilot) return { ok: false, why: 'playing' }; Game.child = null; WavePick.reset(); Title.draw(); return { ok: true, child: null }; }
  const C = childOf(c);
  if (!C) return { ok: false, why: 'no such child' };
  // #58: switching child swaps the whole squad: the last child's is saved to their record and leaves the meadow (their
  // squadbots are kept; their recruits, and Guest's whole squad, are gone), then this child's saved squad comes in
  // beside the mech
  const was = Game.child;
  if (was !== C) { if (was) Squad.sync(); Squad.clear(); }
  // (#50: a profile removed since this page read the list, say in another tab, isn't written back as the last player:
  // robotbattle.child naming nobody would make every backup of this device refused, "its last player is damaged")
  Facts.load(C); Game.child = C; if (C.guest || Profiles.saved(C.id)) store.set('child', C.id); Title.kid = CHILDREN.indexOf(C);
  applyUpgrades({ swap: true });   // G2: their upgrades on the mech (a fresh Guest has none); #68: the damage taken stays
  if (was !== C) { Squad.bring(); WavePick.reset(); }   // (#129: a wave pick is the child's own)
  Title.draw();
  return { ok: true, child: C.id };
}
// the Quick Fix setting for whoever is playing: 'math' or 'colour' (colour until someone's picked)
const wiringMode = () => (Game.child && Facts.rec ? Facts.rec.wiring : 'colour');
// (#134: the hook's way in, __rb.wiring(mode); a parent's is the parent view's switch. No child-facing control calls it)
function setWiring(mode) {
  if (!Facts.setWiring(mode)) return { ok: false, why: !Game.child ? 'nobody playing' : Game.child.guest ? 'guest keeps colour wiring' : 'math or colour' };
  Title.draw();
  return { ok: true, wiring: mode };
}
// Pick pilot `p` (an id, a name or an index) for player 0 and start: the title gives way to the game.
// (A check that calls __rb.start without __rb.player first plays as Guest, so it leaves no record.)
function startGame(p) {
  const P = pilotOf(p), h = Game.humans[0];
  if (!P || !h) return { ok: false, why: 'no such pilot' };
  if (!Game.child) pickChild('guest');
  if (!Game.pilot) Game.mode = ModePick.pick();   // #132: the run's mode, latched as it starts (it can't change mid-run)
  if (!Game.pilot && WorldPick.on) World.enter();  // #167: the endless world, picked on the pilot pick (for this run)
  Game.pilot = P; setPilot(h, P); store.set('pilot', P.id); Title.cur = PILOTS.indexOf(P);
  startPlay();
  return { ok: true, pilot: P.id };
}

function spawnPlayer(i, x, z, heading) {
  const m = newMech(x, z, heading);
  m.model = buildMech(); scene.add(m.model.root);
  // a 💤 over the mech while it's powered down (⚠️ just before it reboots), like a robot's
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, toneMapped: false, transparent: true, map: iconTex('sleep') }));
  icon.scale.set(2.4, 2.4, 1); icon.visible = false; icon.renderOrder = 7; m.model.root.add(icon); m.model.icon = icon;
  // heals: health mended this tick, by source; healPop: mended but not yet shown on the HUD;
  // beam: the squadmate mending this mech right now
  const h = { idx: i, rig: new CamRig(i), mech: m, ci: { camX: 0, camY: 0 }, weapon: 'gun', repair: null,
    heals: { parts: 0, ally: 0, kit: 0, reboot: 0 }, healPop: { parts: 0, ally: 0, kit: 0, reboot: 0 }, beam: null, beamSnd: 0 };
  h.rig.yaw = heading; m.human = h;
  // #70: m.feet counts what the gait and landings did with their sound: thud = footfall thuds, land = landing thuds, roll =
  // tracks' footfalls (no thud: the rolling loop plays instead, Sfx.setRoll), air = footfalls in mid-air (silent)
  m.feet = { thud: 0, land: 0, roll: 0, air: 0 };
  m.onFootfall = (mm) => {
    // #70 (#67 item 15): a foot only lands on the ground: in a jump the walk cycle runs on in silence (no thud, no shake,
    // no dust); the landing thuds (onLand)
    if (mm.hop) { mm.feet.air++; return; }
    const k = 0.4 + 0.6 * Math.min(1, Math.abs(mm.speed) / MECH.topSpeed);
    // B2: tracks roll rather than stamp: a light shake and a little dust, no thud (#70: their rolling loop is the sound)
    if (mm.model?.legShape === 'tracks') { mm.feet.roll++; h.rig.kick(0.1 * k); Dust.puff(mm, 0.5 * k); return; }
    // #167 slice 5: clambering up a steep slope: a grip on the rock (a scrape and a clank) with the thud, and more dust
    if ((mm.climb || 0) > 0.5) { mm.feet.climb = (mm.feet.climb || 0) + 1; h.rig.kick(0.3 + 0.3 * k); mm.feet.thud++; if (!Game.manual) { Sfx.thud(0.8 * k); Sfx.clamber(); } Dust.puff(mm, 1); return; }
    h.rig.kick(0.35 + 0.45 * k); mm.feet.thud++;
    if (!Game.manual) { Sfx.thud(k); Sfx.servo(); }
    Dust.puff(mm, k);
  };
  // G2 spring legs: landing a jump thuds harder the higher it went, a puff under each foot
  m.onLand = (mm, peak) => {
    const k = clamp(0.5 + peak / 6, 0.5, 1.2);
    h.rig.kick(0.6 * k); mm.feet.land++;
    if (!Game.manual) Sfx.thud(Math.min(1, k));
    for (const f of [0, 1]) { mm.fallFoot = f; Dust.puff(mm, k); }
  };
  Game.humans.push(h); Game.mechs.push(m);
  return h;
}

// Dust puffs where a foot lands
const Dust = {
  list: [],
  init() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(210,190,150,0.8)'); gr.addColorStop(1, 'rgba(210,190,150,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 24; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; scene.add(s); this.list.push({ s, t: 9 });
    }
  },
  puff(m, k) {
    // Even footfall index = right leg (s = +1) landing going forward; going backward the
    // index steps down, so the same mapping picks the left leg. The landing foot is ahead
    // of the hips walking forward and behind them walking backward.
    const side = m.fallFoot ? -1 : 1, h = m.legHeading, ahead = m.speed < 0 ? -1.2 : 1.2;
    const fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
    const x = m.pos.x + rx * side * 1.75 + fx * ahead, z = m.pos.z + rz * side * 1.75 + fz * ahead;
    for (let n = 0; n < 3; n++) {
      const d = this.list.find((q) => q.t > 1) || this.list[0];
      d.t = 0; d.k = k; d.x = x + (Math.random() - 0.5) * 1.2; d.z = z + (Math.random() - 0.5) * 1.2; d.y = groundH(x, z) + 0.3;
      d.s.visible = true;
    }
  },
  update(dt) {
    for (const d of this.list) {
      if (d.t > 1) { d.s.visible = false; continue; }
      d.t += dt * 1.1;
      const sc = (1.2 + d.t * 3) * (0.6 + d.k * 0.6);
      d.s.position.set(d.x, d.y + d.t * 0.8, d.z); d.s.scale.set(sc, sc * 0.6, 1);
      d.s.material.opacity = 0.7 * (1 - d.t);
    }
  },
};

// How loud something at `p` should be for player 0 (0 = out of earshot)
function near(p) { const h = Game.humans[0]; if (!h) return 0; return clamp(1 - Math.hypot(p.x - h.mech.pos.x, p.z - h.mech.pos.z) / 60, 0, 1); }
const loud = (p) => (Game.manual ? 0 : near(p));

