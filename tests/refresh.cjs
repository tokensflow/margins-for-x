const vm = require('node:vm');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const source = fs.readFileSync(require('node:path').join(__dirname, '../refresh.js'), 'utf8');
(async () => {
const tick = async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); };
async function setup(stored = {}) {
  let listeners = {};
  let column;
  let homeClicks = 0;
  let timers = [];
  const button = { isConnected: false, setAttribute() {}, addEventListener(name, fn) { listeners[name] = fn; }, remove() { this.isConnected = false; } };
  const home = { click() { homeClicks++; } };
  const document = { createElement: () => button, body: { append(node) { node.isConnected = true; } }, querySelector(sel) { return sel.includes('primaryColumn') ? column : home; } };
  const location = { pathname: '/home' };
  let route;
  const storageListeners = [];
  const chrome = { storage: { local: { get: async () => stored }, onChanged: { addListener: fn => storageListeners.push(fn) } } };
  vm.runInNewContext(source, { document, location, chrome, window: { setTimeout(fn) { timers.push(fn); }, navigation: { addEventListener(_, fn) { route = fn; } } } });
  await tick();
  const control = (text, article = false) => ({ isConnected: true, textContent: text, clicks: 0, disabled: false, closest() { return article ? {} : null; }, getAttribute() { return null; }, click() { this.clicks++; } });
  const setColumn = controls => { column = { controls, tab: {}, contains(node) { return this.controls.includes(node); }, querySelectorAll() { return this.controls; }, querySelector() { return this.tab; } }; };
  const setting = value => { for (const fn of storageListeners) fn({ refreshButton: { newValue: value } }, 'local'); };
  return { button, listeners, control, setColumn, setting, homeClicks: () => homeClicks, route(path) { location.pathname = path; route(); } };
}
{
  const t = await setup();
  const unrelated = t.control('主页');
  const embedded = t.control('显示 35 帖子', true);
  const pending = t.control('显示 35 帖子');
  t.setColumn([unrelated, embedded, pending]);
  t.listeners.click();
  assert.equal(pending.clicks, 1);
  assert.equal(embedded.clicks, 0);
  assert.equal(t.homeClicks(), 0);
}
{
  const t = await setup();
  const old = t.control('显示 35 帖子');
  t.setColumn([old]);
  t.listeners.pointerenter();
  const current = t.control('Show 12 new posts');
  t.setColumn([current]);
  t.listeners.click();
  assert.equal(old.clicks, 0);
  assert.equal(current.clicks, 1);
  t.route('/explore');
  assert.equal(t.button.isConnected, false);
  t.listeners.click();
  assert.equal(current.clicks, 1);
  t.route('/home');
  assert.equal(t.button.isConnected, true);
}
{
  const t = await setup();
  const stale = t.control('显示 35 帖子');
  t.setColumn([stale]);
  t.listeners.focus();
  stale.isConnected = false;
  t.setColumn([]);
  t.listeners.click();
  assert.equal(stale.clicks, 0);
  assert.equal(t.homeClicks(), 1);
}
{
  const t = await setup();
  assert.equal(t.button.isConnected, true, 'shown by default');
  t.setting(false);
  assert.equal(t.button.isConnected, false, 'settings can hide the button');
  t.route('/explore');
  t.route('/home');
  assert.equal(t.button.isConnected, false, 'stays hidden across SPA navigation');
  t.setting(true);
  assert.equal(t.button.isConnected, true, 'switching it back on restores it');
}
{
  const t = await setup({ refreshButton: false });
  assert.equal(t.button.isConnected, false, 'a saved off setting applies on load');
}
console.log('Passed: non-first-cell target, ignore article controls, stale cache, timeline replacement, SPA route and fallback, refresh button setting.');
})().catch(e => { console.error(e); process.exit(1); });
