(() => {
  const artworks = [
    { file: 'wang-hui-1713.jpg', name: '王翚 · 仿巨然燕文贵山水图（局部）', year: '1713', layout: 'panorama' },
    { file: 'constable-1816.jpg', name: '康斯太勃尔 · 埃塞克斯的威文霍公园', year: '1816', layout: 'panorama' },
    { file: 'wang-hui-1693.jpg', name: '王翚 · 山水', year: '1693', layout: 'scroll' },
    { file: 'monet-1899.jpg', name: '莫奈 · 日本桥', year: '1899', layout: 'panorama' },
    { file: 'ni-zan-1363.jpg', name: '倪瓒 · 江渚风林图', year: '1363', layout: 'scroll' },
    { file: 'dong-1630.jpg', name: '董其昌 · 山水图册（选页）', year: '1630', layout: 'scroll' },
    { file: 'dong-1611.jpg', name: '董其昌 · 荆溪招隐图', year: '1611', layout: 'panorama' },
    { file: 'gong-xian-1680s.jpg', name: '龚贤 · 山水图册（选页）', year: '1680年代', layout: 'panorama' },
    { file: 'van-gogh-1889.jpg', name: '梵高 · 柏树麦田', year: '1889', layout: 'panorama' },
    { file: 'bruegel-1565.jpg', name: '老勃鲁盖尔 · 收割者', year: '1565', layout: 'panorama' },
    { file: 'el-greco-1600.jpg', name: '埃尔·格列柯 · 托莱多风景', year: '约1599–1600', layout: 'scroll', night: true },
    { file: 'rembrandt-mill.jpg', name: '伦勃朗 · 磨坊', year: '1645–1648', layout: 'panorama', night: true },
    { file: 'van-der-neer-moonlight.jpg', name: '范德内尔 · 月光下的桥', year: '约1648–1650', layout: 'panorama', night: true },
    { file: 'dong-yuan-riverbank.jpg', name: '传董源 · 溪岸图', year: '五代南唐', layout: 'scroll', night: true },
    { file: 'wang-meng-retreat.jpg', name: '王蒙 · 素庵图', year: '约1370', layout: 'scroll', night: true },
    { file: 'qu-ding-summer.jpg', name: '传屈鼎 · 夏山图', year: '约1050', layout: 'panorama', night: true },
  ];
  const key = 'x-home-refresh:artwork:v2';
  const autoKey = 'x-home-refresh:art-auto:v1';
  const modeKey = 'x-home-refresh:art-mode:v1';
  const dayKey = 'x-home-refresh:art-day:v1';
  const nightKey = 'x-home-refresh:art-night:v1';
  let selected = 0;
  let autoEnabled = false;
  let mode = 'auto';
  let night;
  const remembered = {};
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'off') selected = artworks.length;
    else if (saved) {
      const index = artworks.findIndex(art => art.file === saved);
      if (index >= 0) selected = index;
    } else {
      // In 1.6, index 4 meant OFF. Do not turn it into the fifth painting.
      const legacy = Number(localStorage.getItem('x-home-refresh:artwork:v1'));
      if (legacy === 4) selected = artworks.length;
      else if (Number.isInteger(legacy) && legacy >= 0 && legacy < 4) selected = legacy;
    }
    autoEnabled = localStorage.getItem(autoKey) === 'true' && selected !== artworks.length;
    const savedMode = localStorage.getItem(modeKey);
    if (['auto', 'day', 'night'].includes(savedMode)) mode = savedMode;
    remembered.day = localStorage.getItem(dayKey);
    remembered.night = localStorage.getItem(nightKey);
  } catch { /* A blocked preference store must not prevent the background. */ }

  const background = document.createElement('div');
  background.id = 'x-home-art';
  background.hidden = true;
  background.setAttribute('aria-hidden', 'true');
  const panes = ['left', 'right'].map(side => {
    const pane = document.createElement('div');
    pane.className = `x-home-art-pane x-home-art-${side}`;
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    pane.append(img);
    background.append(pane);
    return img;
  });
  document.body.prepend(background);

  const controls = document.createElement('div');
  controls.id = 'x-home-art-controls';
  controls.hidden = true;
  controls.setAttribute('role', 'region');
  controls.setAttribute('aria-label', '古画设置');
  const trigger = document.createElement('button');
  trigger.id = 'x-home-art-trigger';
  trigger.type = 'button';
  // Lucide image icon, vendored SVG and license in icons/. No runtime download.
  trigger.innerHTML = `<svg aria-hidden="true" focusable="false"
  xmlns="http://www.w3.org/2000/svg"
  width="24"
  height="24"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
  <circle cx="9" cy="9" r="2" />
  <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
</svg>`;
  trigger.title = '古画设置';
  trigger.hidden = true;
  trigger.setAttribute('aria-label', '古画设置');
  trigger.setAttribute('aria-controls', controls.id);
  trigger.setAttribute('aria-expanded', 'false');
  let panelOpen = false;
  function closePanel() {
    panelOpen = false;
    controls.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  }
  const caption = document.createElement('span');
  caption.textContent = '古画背景';
  const modeSelect = document.createElement('select');
  modeSelect.setAttribute('aria-label', '背景明暗模式');
  for (const [value, text] of [['auto', '跟随 X 主题'], ['day', '日间背景'], ['night', '夜间背景']]) {
    modeSelect.add(new Option(text, value));
  }
  modeSelect.value = mode;
  const select = document.createElement('select');
  select.setAttribute('aria-label', '古画背景');
  for (const [index, art] of artworks.entries()) {
    select.add(new Option(`${art.name} · ${art.year}`, String(index)));
  }
  select.add(new Option('关闭古画背景', String(artworks.length)));
  select.value = String(selected);
  const actions = document.createElement('div');
  actions.className = 'x-art-actions';
  const randomButton = document.createElement('button');
  randomButton.type = 'button';
  randomButton.textContent = '随机换一幅';
  const autoLabel = document.createElement('label');
  const autoCheckbox = document.createElement('input');
  autoCheckbox.type = 'checkbox';
  autoCheckbox.checked = autoEnabled;
  autoLabel.append(autoCheckbox, document.createTextNode('每 5 分钟随机'));
  actions.append(randomButton, autoLabel);
  controls.append(caption, modeSelect, select, actions);
  document.body.append(controls, trigger);

  let column;
  let frame = 0;
  let imageReady = false;
  let imageGeneration = 0;
  let lastGeometry = '';
  let lastSurface = '';
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(updateLayout);
  };
  const observedWidths = new WeakMap();
  const resize = new ResizeObserver(entries => {
    // Timeline height changes on every refresh. Only width changes need layout work.
    let changed = false;
    for (const entry of entries) {
      const width = entry.contentRect.width;
      if (observedWidths.get(entry.target) !== width) changed = true;
      observedWidths.set(entry.target, width);
    }
    if (changed) schedule();
  });
  let autoTimer;
  let idleJob;
  let lastInput = performance.now();
  const noteInput = () => { lastInput = performance.now(); };
  for (const event of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
    document.addEventListener(event, noteInput, { capture: true, passive: true });
  }
  const canAutoChange = () => autoEnabled && !document.hidden &&
    /^\/home\/?$/.test(location.pathname) && performance.now() - lastInput >= 15000;

  function saveChoice() {
    try {
      localStorage.setItem(key, artworks[selected]?.file ?? 'off');
      if (artworks[selected]) {
        remembered[night ? 'night' : 'day'] = artworks[selected].file;
        localStorage.setItem(night ? nightKey : dayKey, artworks[selected].file);
      }
    } catch { /* optional */ }
  }
  function randomIndex() {
    const candidates = artworks.map((art, index) => ({ art, index }))
      .filter(({ art, index }) => index !== selected && (!night || art.night));
    return candidates[Math.floor(Math.random() * candidates.length)].index;
  }
  function syncTheme(surface = getComputedStyle(document.body).backgroundColor) {
    const rgb = surface.match(/[\d.]+/g)?.slice(0, 3).map(Number);
    const xDark = rgb?.length === 3 && (rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722) < 128;
    const nextNight = mode === 'night' || (mode === 'auto' && xDark);
    if (nextNight === night) return;
    if (night === undefined && artworks[selected] && !artworks[selected].night && !remembered.day) {
      remembered.day = artworks[selected].file;
      try { localStorage.setItem(dayKey, remembered.day); } catch { /* optional */ }
    }
    const wasInitialized = night !== undefined;
    night = nextNight;
    for (const el of [background, controls, trigger]) el.dataset.night = String(night);
    for (let i = 0; i < artworks.length; i++) {
      select.options[i].hidden = select.options[i].disabled = night && !artworks[i].night;
    }
    if (selected === artworks.length) return;
    const saved = artworks.findIndex(art => art.file === remembered[night ? 'night' : 'day']);
    let next = selected;
    if (saved >= 0 && (!night || artworks[saved].night)) next = saved;
    else if (night && !artworks[selected].night) next = artworks.length - 1;
    else if (!night && wasInitialized) next = 0;
    // Theme switches invalidate even a pending old-mode image decode.
    if (imageGeneration) chooseArtwork(next);
    else { selected = next; select.value = String(next); }
  }
  function scheduleAuto(delay = 300000) {
    clearTimeout(autoTimer);
    if (idleJob !== undefined) cancelIdleCallback(idleJob);
    idleJob = undefined;
    if (!autoEnabled) return;
    autoTimer = setTimeout(() => {
      if (!canAutoChange()) return scheduleAuto(30000);
      idleJob = requestIdleCallback(async () => {
        idleJob = undefined;
        if (canAutoChange()) await chooseArtwork(randomIndex(), true);
        scheduleAuto();
      });
    }, delay);
  }

  function updateLayout() {
    frame = 0;
    if (!/^\/home\/?$/.test(location.pathname)) {
      background.hidden = trigger.hidden = true;
      closePanel();
      return;
    }
    if (!column?.isConnected) {
      resize.disconnect();
      column = document.querySelector('[data-testid="primaryColumn"]');
      if (column) {
        resize.observe(column);
        if (column.parentElement) resize.observe(column.parentElement);
      }
    }
    if (!column) {
      background.hidden = trigger.hidden = true;
      closePanel();
      return;
    }
    const bounds = column.getBoundingClientRect();
    const surface = getComputedStyle(document.body).backgroundColor;
    syncTheme(surface);
    if (surface !== lastSurface) {
      background.style.setProperty('--art-surface', surface);
      lastSurface = surface;
    }
    const width = document.documentElement.clientWidth;
    const left = Math.max(0, Math.min(width, bounds.left));
    const right = Math.max(left, Math.min(width, bounds.right));
    const geometry = `${left}:${right}:${width}`;
    if (geometry !== lastGeometry) {
      background.style.setProperty('--art-left', `${left}px`);
      background.style.setProperty('--art-right', `${right}px`);
      controls.style.left = `${right + 20}px`;
      controls.style.width = `${Math.min(290, width - right - 40)}px`;
      trigger.style.left = `${right + 20}px`;
      lastGeometry = geometry;
    }
    background.hidden = !imageReady || selected === artworks.length || left + width - right < 48;
    // Keep all controls out of the original timeline and mobile navigation.
    trigger.hidden = width - right < 250;
    if (trigger.hidden) closePanel();
    controls.hidden = !panelOpen || trigger.hidden;
  }

  async function chooseArtwork(index = selected, automatic = false) {
    const generation = ++imageGeneration;
    if (index === artworks.length) {
      selected = index;
      saveChoice();
      imageReady = false;
      schedule();
      return;
    }
    const art = artworks[index];
    const url = chrome.runtime.getURL(`art/${art.file}`);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      if (generation !== imageGeneration) return;
      // A click or scroll during decoding takes priority over automatic decoration.
      if (automatic && !canAutoChange()) return;
      background.dataset.layout = art.layout;
      for (const pane of panes) pane.src = url;
      selected = index;
      select.value = String(selected);
      saveChoice();
      imageReady = true;
      select.title = `${art.name} · ${art.year}`;
    } catch {
      if (generation !== imageGeneration) return;
      select.value = String(selected);
      select.title = '图片未能加载，请再选一次';
    }
    schedule();
  }

  select.addEventListener('change', () => {
    const index = Number(select.value);
    if (index === artworks.length) {
      autoEnabled = autoCheckbox.checked = false;
      try { localStorage.setItem(autoKey, 'false'); } catch { /* optional */ }
    }
    chooseArtwork(index);
    scheduleAuto();
  });
  trigger.addEventListener('click', () => {
    panelOpen = !panelOpen;
    controls.hidden = !panelOpen;
    trigger.setAttribute('aria-expanded', String(panelOpen));
    if (panelOpen) modeSelect.focus();
  });
  document.addEventListener('pointerdown', event => {
    if (panelOpen && !controls.contains(event.target) && !trigger.contains(event.target)) closePanel();
  }, { passive: true });
  document.addEventListener('keydown', event => {
    if (panelOpen && event.key === 'Escape') { closePanel(); trigger.focus(); }
  });
  modeSelect.addEventListener('change', () => {
    mode = modeSelect.value;
    try { localStorage.setItem(modeKey, mode); } catch { /* optional */ }
    syncTheme();
    schedule();
  });
  randomButton.addEventListener('click', () => {
    chooseArtwork(randomIndex());
    scheduleAuto();
  });
  autoCheckbox.addEventListener('change', () => {
    autoEnabled = autoCheckbox.checked;
    try { localStorage.setItem(autoKey, String(autoEnabled)); } catch { /* optional */ }
    if (autoEnabled && selected === artworks.length) chooseArtwork(randomIndex());
    scheduleAuto();
  });
  window.addEventListener('resize', schedule, { passive: true });
  window.navigation.addEventListener('currententrychange', schedule);
  const themeObserver = new MutationObserver(schedule);
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
  // Only reacquire the column when X mounts or replaces it, never scan posts.
  new MutationObserver(() => {
    if (!column?.isConnected && /^\/home\/?$/.test(location.pathname)) schedule();
  }).observe(document.getElementById('react-root') ?? document.body, { childList: true, subtree: true });
  // Load only the selected artwork. No gallery prefetching and no refresh hook.
  syncTheme();
  requestIdleCallback(() => {
    // A manual selection may already have started while the initial idle job waited.
    if (!imageGeneration) chooseArtwork();
  }, { timeout: 2000 });
  scheduleAuto();
  schedule();
})();
