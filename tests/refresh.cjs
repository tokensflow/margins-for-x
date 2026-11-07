const vm = require('node:vm');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const source = fs.readFileSync(require('node:path').join(__dirname, '../refresh.js'), 'utf8');
function setup() {
  let listeners = {};
  let column;
  let homeClicks = 0;
  let timers = [];
  const button = { isConnected: false, setAttribute() {}, addEventListener(name, fn) { listeners[name] = fn; }, remove() { this.isConnected = false; } };
  const home = { click() { homeClicks++; } };
  const document = { createElement: () => button, body: { append(node) { node.isConnected = true; } }, querySelector(sel) { return sel.includes('primaryColumn') ? column : home; } };
  const location = { pathname: '/home' };
  let route;
  vm.runInNewContext(source, { document, location, window: { setTimeout(fn) { timers.push(fn); }, navigation: { addEventListener(_, fn) { route = fn; } } } });
  const control = (text, article = false) => ({ isConnected: true, textContent: text, clicks: 0, disabled: false, closest() { return article ? {} : null; }, getAttribute() { return null; }, click() { this.clicks++; } });
  const setColumn = controls => { column = { controls, tab: {}, contains(node) { return this.controls.includes(node); }, querySelectorAll() { return this.controls; }, querySelector() { return this.tab; } }; };
  return { button, listeners, control, setColumn, homeClicks: () => homeClicks, route(path) { location.pathname = path; route(); } };
}
{
  const t = setup();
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
  const t = setup();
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
  const t = setup();
  const stale = t.control('显示 35 帖子');
  t.setColumn([stale]);
  t.listeners.focus();
  stale.isConnected = false;
  t.setColumn([]);
  t.listeners.click();
  assert.equal(stale.clicks, 0);
  assert.equal(t.homeClicks(), 1);
}
console.log('Passed: non-first-cell target, ignore article controls, stale cache, timeline replacement, SPA route and fallback.');
