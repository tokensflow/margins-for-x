const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const shared = ['artworks.js', 'settings-ui.js'].map(read);
const source = read('art.js');
const DARK = [10, 11, 12, 13, 14, 18, 19, 20, 21];
const LAST = 21; // 传屈鼎《夏山图》: the default night work
const TOTAL = 22;
const tick = async (n = 6) => { for (let i = 0; i < n; i++) await Promise.resolve(); };

function chromeStore(seed) {
  const data = new Map(Object.entries(seed));
  const listeners = [];
  const emit = values => {
    const changes = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { newValue: v }]));
    queueMicrotask(() => { for (const fn of listeners) fn(changes, 'local'); });
  };
  return {
    data,
    // A write from somewhere else, such as the popup or another X tab.
    external(values) { for (const [k, v] of Object.entries(values)) data.set(k, v); emit(values); },
    api: {
      local: {
        get: async () => Object.fromEntries(data),
        set: async values => { for (const [k, v] of Object.entries(values)) data.set(k, v); emit(values); },
        clear: async () => data.clear(),
      },
      onChanged: { addListener: fn => listeners.push(fn) },
    },
  };
}

function dom() {
  const elements = [];
  class El {
    constructor(tag) {
      Object.assign(this, { tag, attributes: {}, children: [], events: {}, dataset: {}, isConnected: true });
      this.style = { setProperty() {} };
      elements.push(this);
    }
    append(...xs) { this.children.push(...xs); }
    prepend(x) { this.children.unshift(x); }
    setAttribute(k, v) { this.attributes[k] = v; }
    focus() { this.focused = true; }
    contains(x) { return x === this || this.children.some(c => c?.contains?.(x)); }
    addEventListener(k, f) { (this.events[k] ??= []).push(f); }
    emit(k, event = {}) { for (const f of this.events[k] ?? []) f(event); }
    getBoundingClientRect() { return { left: 500, right: 1200 }; }
  }
  return { elements, El };
}

async function harness(local = {}, stored = {}, pathname = '/home') {
  const { elements, El } = dom();
  const images = [], timers = new Map(), idle = new Map(), frames = new Map(), observers = [], resizes = [];
  let now = 0, id = 0, surface = 'rgb(255, 255, 255)';
  const localStorage = new Map(Object.entries(local));
  const store = chromeStore(stored);
  const body = new El('body');
  let column = new El('column');
  const navigation = new El('navigation');
  column.parentElement = new El('parent');
  const doc = {
    body, documentElement: { clientWidth: 1700 }, hidden: false, events: {},
    createElement: t => new El(t), getElementById: () => body, querySelector: () => column,
    addEventListener: El.prototype.addEventListener, emit: El.prototype.emit,
  };
  const ctx = {
    document: doc, location: { pathname },
    window: { addEventListener() {}, navigation },
    localStorage: { getItem: k => localStorage.get(k) ?? null, setItem: (k, v) => localStorage.set(k, v) },
    performance: { now: () => now },
    getComputedStyle: () => ({ backgroundColor: surface }),
    chrome: { runtime: { getURL: p => 'chrome-extension://test/' + p }, storage: store.api },
    Image: class { constructor() { images.push(this); } decode() { return new Promise((resolve, reject) => { this.resolve = resolve; this.reject = reject; }); } },
    ResizeObserver: class { constructor(fn) { this.fn = fn; resizes.push(this); } observe() {} disconnect() {} },
    MutationObserver: class { constructor(fn) { this.fn = fn; observers.push(this); } observe() {} },
    requestAnimationFrame: fn => { frames.set(++id, fn); return id; },
    requestIdleCallback: fn => { idle.set(++id, fn); return id; },
    cancelIdleCallback: i => idle.delete(i),
    setTimeout: (fn, ms) => { timers.set(++id, { fn, ms }); return id; },
    clearTimeout: i => timers.delete(i),
    queueMicrotask, WeakMap, Math, Object, Promise,
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const code of [...shared, source]) vm.runInContext(code, ctx);
  await tick();
  const drain = map => { for (const [k, v] of [...map]) { map.delete(k); v(); } };
  const find = test => elements.find(test);
  const tiles = () => elements.filter(e => e.className === 'x-art-tile');
  return {
    elements, images, timers, idle, frames, observers, resizes, doc, column, store, localStorage,
    navigate(path) { ctx.location.pathname = path; navigation.emit('currententrychange'); },
    replaceColumn() {
      if (column) column.isConnected = false;
      column = new El('column');
      column.parentElement = new El('parent');
      observers.at(-1).fn();
    },
    removeColumn() { column.isConnected = false; column = null; observers.at(-1).fn(); },
    setNow: n => { now = n; },
    setSurface: s => { surface = s; },
    flushFrames: () => drain(frames),
    flushIdle: () => drain(idle),
    fireTimer: () => { const [k, t] = [...timers][0]; timers.delete(k); t.fn(); },
    trigger: find(e => e.id === 'x-home-art-trigger'),
    panel: find(e => e.id === 'x-home-art-controls'),
    enabled: find(e => e.id === 'x-art-enabled'),
    auto: find(e => e.id === 'x-art-auto'),
    random: find(e => e.className === 'x-art-random'),
    steps: elements.filter(e => e.className === 'x-art-step'),
    tiles,
    tile: index => tiles().find(t => t.dataset.index === String(index)),
    visible: () => tiles().filter(t => !t.hidden).map(t => Number(t.dataset.index)),
    current: () => Number(tiles().find(t => t.attributes['aria-pressed'] === 'true').dataset.index),
    setMode(value) { const radio = find(e => e.name === 'x-art-mode' && e.value === value); radio.checked = true; radio.emit('change'); },
    toggle(input, on) { input.checked = on; input.emit('change'); },
  };
}
async function resolveLast(h) { h.images.at(-1).resolve(); await tick(); h.flushFrames(); }

async function contentScript() {
  const h = await harness();
  assert.equal(h.images.length, 0, 'startup waits for idle');
  h.flushIdle();
  assert.equal(h.images.length, 1, 'only selected art loaded');
  await resolveLast(h);
  assert.equal(h.tiles().length, TOTAL);
  assert.deepEqual(h.elements.filter(e => e.className === 'x-art-region').map(e => e.textContent), ['中国', '欧洲'], 'works grouped by region');
  assert.ok(h.tiles().every(t => !t.children[0].src), 'thumbnails wait for the panel to open');
  assert.equal(h.timers.size, 0, 'automatic mode defaults off');

  const before = h.current();
  h.random.emit('click');
  await resolveLast(h);
  assert.notEqual(h.current(), before, 'random avoids current art');
  const paneImages = h.elements.filter(e => e.tag === 'img' && !h.tiles().some(t => t.children[0] === e));
  assert.equal(paneImages[0].src, paneImages[1].src, 'both sides commit same image');

  h.tile(9).emit('click');
  await resolveLast(h);
  assert.equal(h.store.data.get('artwork'), 'bruegel-1565.jpg', 'gallery tile chooses and saves the work');
  h.tile(0).emit('click');
  await resolveLast(h);
  h.steps[1].emit('click');
  await resolveLast(h);
  assert.equal(h.current(), 2, 'next follows gallery order (next Chinese work), not file order (Constable)');
  h.tile(20).emit('click');
  await resolveLast(h);
  h.steps[1].emit('click');
  await resolveLast(h);
  assert.equal(h.current(), 0, 'next wraps from the last gallery tile (last European work) to the first');
  h.steps[0].emit('click');
  await resolveLast(h);
  assert.equal(h.current(), 20, 'previous wraps back');

  const count = h.images.length;
  h.doc.emit('pointerdown'); h.doc.emit('keydown'); h.observers.at(-1).fn(); h.flushFrames();
  assert.equal(h.images.length, count, 'ordinary interaction/post mutations load no art');
  const ro = h.resizes[0];
  ro.fn([{ target: h.column, contentRect: { width: 700, height: 1000 } }]); h.flushFrames();
  ro.fn([{ target: h.column, contentRect: { width: 700, height: 9000 } }]);
  assert.equal(h.frames.size, 0, 'timeline height change performs no layout work');

  h.toggle(h.auto, true);
  assert.equal([...h.timers.values()][0].ms, 300000);
  h.setNow(300000); h.doc.emit('pointerdown'); h.fireTimer();
  assert.equal(h.idle.size, 0, 'auto yields to recent input');
  assert.equal([...h.timers.values()][0].ms, 30000);
  h.setNow(330000); h.doc.hidden = true; h.fireTimer();
  assert.equal(h.idle.size, 0, 'hidden tab does not decode');
  h.doc.hidden = false; h.setNow(360000); h.fireTimer(); h.flushIdle();
  assert.equal(h.images.length, count + 1);
  const old = paneImages[0].src;
  h.doc.emit('pointerdown');
  await resolveLast(h);
  assert.equal(paneImages[0].src, old, 'input during decode cancels automatic commit');

  const last = h.store.data.get('dayArtwork');
  h.toggle(h.enabled, false); h.flushFrames();
  assert.equal(h.auto.checked, false);
  assert.equal(h.timers.size, 0);
  assert.equal(h.store.data.get('artwork'), 'off');
  assert.equal(h.store.data.get('autoRandom'), false);
  assert.equal(h.current(), 20, 'gallery keeps marking the work switching on restores');
  h.toggle(h.enabled, true);
  await resolveLast(h);
  assert.equal(h.store.data.get('artwork'), last, 'switching on restores the last work');
  assert.equal(h.enabled.checked, true);

  const refreshRow = h.elements.find(e => e.id === 'x-art-refresh-button');
  assert.equal(refreshRow.checked, true, 'refresh button setting defaults on');
  h.toggle(refreshRow, false);
  assert.equal(h.store.data.get('refreshButton'), false, 'page panel can turn the refresh button off');
  h.toggle(refreshRow, true);

  h.trigger.emit('click');
  assert.equal(h.panel.hidden, false);
  assert.ok(h.tiles().every(t => t.children[0].src.includes('/art/thumbs/')), 'opening the panel loads thumbnails');
  assert.equal(h.enabled.focused, true, 'focus moves into the panel');
  h.doc.emit('keydown', { key: 'Escape' });
  assert.equal(h.panel.hidden, true);
  assert.ok(source.includes('Lucide image icon') && source.includes('<svg aria-hidden='), 'local accessible SVG icon');
}

async function storageSync() {
  const h = await harness({}, { artwork: 'monet-1899.jpg' });
  h.flushIdle();
  await resolveLast(h);
  const loads = h.images.length;
  await tick();
  assert.equal(h.images.length, loads, 'own storage writes echo back without reloading');
  h.store.external({ artwork: 'bruegel-1565.jpg' });
  await tick();
  assert.equal(h.images.length, loads + 1, 'a choice made in the popup reaches the open tab');
  await resolveLast(h);
  assert.equal(h.current(), 9);
  h.store.external({ mode: 'night' });
  await tick(); h.flushFrames();
  await resolveLast(h);
  assert.ok(DARK.includes(h.current()), 'a popup mode change switches the tab to a dark work');
  h.store.external({ pageButton: false });
  await tick(); h.flushFrames();
  assert.equal(h.trigger.hidden, true, 'popup can hide the page button');
  h.store.external({ pageButton: true });
  await tick(); h.flushFrames();
  assert.equal(h.trigger.hidden, false);
  h.setSurface('rgb(0, 0, 0)'); h.observers[0].fn(); h.flushFrames();
  assert.equal(h.store.data.get('xDark'), true, 'the page reports X theme for the popup');
}

async function postRoutes() {
  const post = '/NousResearch/status/2118822925445050435';
  const h = await harness({}, { artwork: 'monet-1899.jpg' });
  const background = h.elements.find(e => e.id === 'x-home-art');
  const panes = background.children.map(p => p.children[0]);
  h.flushIdle(); await resolveLast(h);
  const loads = h.images.length;
  for (const route of [post, post + '/photo/1', post + '/video/1', '/i/web/status/123', '/home']) {
    h.navigate(route); h.flushFrames();
    assert.equal(background.hidden, false, `background stays visible on ${route}`);
    assert.equal(h.trigger.hidden, false, 'post settings stay accessible');
    assert.equal(h.images.length, loads, 'navigation reuses decoded artwork');
    assert.ok(panes.every(p => p.src.endsWith('/monet-1899.jpg')));
  }
  h.navigate(post); h.flushFrames();
  h.removeColumn(); h.flushFrames();
  assert.equal(background.hidden, true, 'hide while X replaces its primary column');
  h.replaceColumn(); h.flushFrames();
  assert.equal(background.hidden, false, 'post column mount restores background');
  assert.equal(h.images.length, loads, 'column replacement does not reload art');
  h.trigger.emit('click');
  h.navigate('/messages'); h.flushFrames();
  assert.equal(background.hidden, true, 'unrelated routes remain undecorated');
  assert.equal(h.panel.hidden, true);
  h.navigate(post); h.flushFrames();
  h.store.external({ artwork: 'bruegel-1565.jpg', dayArtwork: 'bruegel-1565.jpg' });
  await tick(); await resolveLast(h);
  assert.ok(panes.every(p => p.src.endsWith('/bruegel-1565.jpg')), 'popup changes reach both post sides');
  h.store.external({ mode: 'night' });
  await tick(); h.flushFrames(); await resolveLast(h);
  assert.equal(background.dataset.night, 'true', 'post follows shared night mode');
  assert.equal(panes[0].src, panes[1].src);
  h.toggle(h.auto, true); h.setNow(300000); h.fireTimer();
  assert.equal(h.idle.size, 1, 'idle auto rotation also runs on post detail');
  h.flushIdle(); await resolveLast(h);
  assert.equal(panes[0].src, panes[1].src);
  h.store.external({ artwork: 'off' }); await tick(); h.flushFrames();
  assert.equal(background.hidden, true, 'background off propagates on post detail');

  const direct = await harness({}, { artwork: 'rembrandt-mill.jpg', mode: 'night' }, post);
  direct.flushIdle(); await resolveLast(direct);
  const directBackground = direct.elements.find(e => e.id === 'x-home-art');
  assert.equal(directBackground.hidden, false, 'direct post link loads the stored artwork');
  assert.equal(directBackground.dataset.night, 'true');
  assert.ok(directBackground.children.every(p => p.children[0].src.endsWith('/rembrandt-mill.jpg')));
}

async function migration() {
  const legacy = await harness({ 'x-home-refresh:artwork:v1': '4' });
  legacy.flushIdle(); legacy.flushFrames();
  assert.equal(legacy.images.length, 0, '1.6 off preference remains off');
  assert.equal(legacy.enabled.checked, false);
  assert.equal(legacy.store.data.get('artwork'), 'off');

  const v19 = await harness({
    'x-home-refresh:artwork:v2': 'rembrandt-mill.jpg',
    'x-home-refresh:art-mode:v1': 'night',
    'x-home-refresh:art-auto:v1': 'true',
    'x-home-refresh:art-day:v1': 'monet-1899.jpg',
  });
  assert.equal(v19.store.data.get('artwork'), 'rembrandt-mill.jpg', '1.9 localStorage preferences are copied');
  assert.equal(v19.store.data.get('mode'), 'night');
  assert.equal(v19.store.data.get('autoRandom'), true);
  assert.equal(v19.store.data.get('dayArtwork'), 'monet-1899.jpg');
  assert.equal(v19.auto.checked, true);

  const done = await harness({ 'x-home-refresh:artwork:v2': 'monet-1899.jpg' }, { artwork: 'bruegel-1565.jpg' });
  assert.equal(done.store.data.get('artwork'), 'bruegel-1565.jpg', 'migration runs only once');
}

async function themes() {
  const race = await harness();
  race.flushIdle();
  const initial = race.images[0];
  race.tile(8).emit('click');
  await resolveLast(race);
  initial.resolve();
  await tick();
  assert.equal(race.current(), 8, 'old load cannot overwrite new selection');

  const theme = await harness({}, { artwork: 'van-gogh-1889.jpg' });
  theme.flushIdle();
  await resolveLast(theme);
  assert.equal(theme.panel.hidden, true, 'settings are collapsed initially');
  theme.setMode('night');
  await resolveLast(theme);
  assert.equal(theme.current(), LAST, 'night switches to the default dark scene');
  assert.deepEqual(theme.visible().sort((a, b) => a - b), DARK, 'night gallery shows only the dark works');
  for (let n = 0; n < 8; n++) {
    theme.random.emit('click');
    await resolveLast(theme);
    assert.ok(DARK.includes(theme.current()), 'night random stays in dark pool');
  }
  theme.steps[1].emit('click');
  await resolveLast(theme);
  assert.ok(DARK.includes(theme.current()), 'night next stays in dark pool');
  theme.setMode('day');
  await resolveLast(theme);
  assert.equal(theme.current(), 8, 'day restores previous painting');
  theme.setMode('auto');
  theme.setSurface('rgb(0, 0, 0)'); theme.observers[0].fn(); theme.flushFrames();
  await resolveLast(theme);
  assert.ok(DARK.includes(theme.current()), 'auto follows X dark theme');

  const off = await harness({}, { artwork: 'off', mode: 'night' });
  off.flushIdle();
  assert.equal(off.images.length, 0, 'night does not re-enable disabled art');

  const modeRace = await harness();
  modeRace.flushIdle();
  const oldLoad = modeRace.images[0];
  modeRace.setMode('night');
  await resolveLast(modeRace);
  oldLoad.resolve();
  await tick();
  assert.equal(modeRace.current(), LAST, 'late day decode cannot overwrite night');
}

async function popup() {
  const { elements, El } = dom();
  const store = chromeStore({ artwork: 'van-gogh-1889.jpg', xDark: false });
  const body = new El('body');
  const ctx = {
    document: { body, createElement: t => new El(t) },
    chrome: { runtime: { getURL: p => 'chrome-extension://test/' + p }, storage: store.api },
    matchMedia: () => ({ matches: false }), queueMicrotask, Math, Object, Promise,
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const code of [...shared, read('popup.js')]) vm.runInContext(code, ctx);
  await tick();
  const find = test => elements.find(test);
  const pressed = () => Number(elements.find(e => e.className === 'x-art-tile' && e.attributes['aria-pressed'] === 'true').dataset.index);
  assert.equal(pressed(), 8, 'popup shows the stored work');
  assert.ok(elements.filter(e => e.className === 'x-art-tile').every(t => t.children[0].src.includes('/art/thumbs/')));
  const night = find(e => e.name === 'x-art-mode' && e.value === 'night');
  night.checked = true; night.emit('change');
  assert.equal(store.data.get('mode'), 'night');
  assert.equal(store.data.get('artwork'), 'qu-ding-summer.jpg', 'popup picks a dark work itself, with no X tab open');
  find(e => e.className === 'x-art-tile' && e.dataset.index === '11').emit('click');
  assert.equal(store.data.get('nightArtwork'), 'rembrandt-mill.jpg', 'popup choice is remembered for night');
  const enabled = find(e => e.id === 'x-art-enabled');
  find(e => e.id === 'x-art-auto').checked = true; find(e => e.id === 'x-art-auto').emit('change');
  enabled.checked = false; enabled.emit('change');
  assert.equal(store.data.get('artwork'), 'off');
  assert.equal(store.data.get('autoRandom'), false, 'switching off in the popup also stops automatic changes');
  const refreshRow = find(e => e.id === 'x-art-refresh-button');
  assert.equal(refreshRow.checked, true);
  refreshRow.checked = false; refreshRow.emit('change');
  assert.equal(store.data.get('refreshButton'), false, 'popup can turn the refresh button off');
  const pageButton = find(e => e.id === 'x-art-page-button');
  pageButton.checked = false; pageButton.emit('change');
  assert.equal(store.data.get('pageButton'), false);
  store.external({ artwork: 'el-greco-1600.jpg' });
  await tick();
  assert.equal(pressed(), 10, 'popup follows changes made on the page');
}

(async () => {
  await contentScript();
  await storageSync();
  await postRoutes();
  await migration();
  await themes();
  await popup();
  console.log('PASS: home/post navigation, direct post links and shared preferences; 22 works in a region-grouped gallery; lazy thumbnails; previous/next order and wrap; on/off switch restores last work; chrome.storage sync with popup both ways; page and refresh button toggles; 1.6 and 1.9 preference migration; night pool for gallery, random and next; X theme following and reporting; day restoration; collapsed controls; Escape dismiss; mode race; lazy loading; synchronized sides; no immediate repeat; idle/hidden/input guards; no work on timeline-height updates; stale-image race; popup mode switch without an X tab.');
})().catch(e => { console.error(e); process.exit(1); });
