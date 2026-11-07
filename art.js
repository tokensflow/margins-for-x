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
    { file: 'el-greco-1600.jpg', name: '埃尔·格列柯 · 托莱多风景', year: '约1599–1600', layout: 'scroll' },
    { file: 'rembrandt-mill.jpg', name: '伦勃朗 · 磨坊', year: '1645–1648', layout: 'panorama' },
  ];
  const key = 'x-home-refresh:artwork:v2';
  const autoKey = 'x-home-refresh:art-auto:v1';
  let selected = 0;
  let autoEnabled = false;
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
  const caption = document.createElement('span');
  caption.textContent = '古画背景';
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
  controls.append(caption, select, actions);
  document.body.append(controls);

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
    try { localStorage.setItem(key, artworks[selected]?.file ?? 'off'); } catch { /* optional */ }
  }
  function randomIndex() {
    // Sample all other works uniformly, avoiding an immediate repeat.
    const index = Math.floor(Math.random() * (artworks.length - (selected < artworks.length ? 1 : 0)));
    return selected < artworks.length && index >= selected ? index + 1 : index;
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
      background.hidden = controls.hidden = true;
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
      background.hidden = controls.hidden = true;
      return;
    }
    const bounds = column.getBoundingClientRect();
    const surface = getComputedStyle(document.body).backgroundColor;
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
      lastGeometry = geometry;
    }
    background.hidden = !imageReady || selected === artworks.length || left + width - right < 48;
    // Keep all controls out of the original timeline and mobile navigation.
    controls.hidden = width - right < 250;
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
  requestIdleCallback(() => {
    // A manual selection may already have started while the initial idle job waited.
    if (!imageGeneration) chooseArtwork();
  }, { timeout: 2000 });
  scheduleAuto();
  schedule();
})();
