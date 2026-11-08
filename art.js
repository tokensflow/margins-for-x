(() => {
  const { artworks, OFF, indexOf, preferred, forTheme, random: randomIndex, step: stepIndex } = globalThis.xHomeArt;
  // X uses client-side navigation between the feed and a post. Keep the same artwork
  // on both routes, including direct post links and their photo/video views.
  const supportsArtwork = () => /^\/(?:home|(?:[^/]+|i\/web)\/status\/\d+(?:\/(?:photo|video)\/\d+)?)\/?$/.test(location.pathname);
  const store = values => chrome.storage.local.set(values).catch(() => { /* optional */ });

  // Preferences live in chrome.storage.local so the toolbar popup shares them. Versions up to 1.9
  // kept them in x.com's localStorage; copy those once, and leave the old keys untouched.
  function migrate(stored) {
    if (stored.artwork !== undefined) return stored;
    const prefs = { artwork: artworks[0].file };
    try {
      const saved = localStorage.getItem('x-home-refresh:artwork:v2');
      if (saved === 'off' || indexOf(saved) >= 0) prefs.artwork = saved;
      else if (!saved) {
        // In 1.6, index 4 meant OFF. Do not turn it into the fifth painting.
        const legacy = Number(localStorage.getItem('x-home-refresh:artwork:v1'));
        if (legacy === 4) prefs.artwork = 'off';
        else if (Number.isInteger(legacy) && legacy >= 0 && legacy < 4) prefs.artwork = artworks[legacy].file;
      }
      prefs.autoRandom = localStorage.getItem('x-home-refresh:art-auto:v1') === 'true';
      const savedMode = localStorage.getItem('x-home-refresh:art-mode:v1');
      if (savedMode) prefs.mode = savedMode;
      const day = localStorage.getItem('x-home-refresh:art-day:v1');
      const night = localStorage.getItem('x-home-refresh:art-night:v1');
      if (day) prefs.dayArtwork = day;
      if (night) prefs.nightArtwork = night;
    } catch { /* A blocked preference store must not prevent the background. */ }
    store(prefs);
    return { ...stored, ...prefs };
  }

  chrome.storage.local.get(null).catch(() => ({})).then(stored => start(migrate(stored)));

  function start(prefs) {
    let selected = Math.max(0, indexOf(prefs.artwork));
    let autoEnabled = prefs.autoRandom === true && selected !== OFF;
    let mode = ['auto', 'day', 'night'].includes(prefs.mode) ? prefs.mode : 'auto';
    let pageButton = prefs.pageButton !== false;
    let refreshButton = prefs.refreshButton !== false;
    let storedXDark = prefs.xDark;
    let night;
    const remembered = { day: prefs.dayArtwork ?? null, night: prefs.nightArtwork ?? null };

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

    const shownIndex = () => selected !== OFF ? selected : preferred(remembered, night === true);
    const actions = {
      setEnabled(on) {
        if (on) chooseArtwork(preferred(remembered, night));
        else {
          // Turning the background off also stops automatic changes.
          autoEnabled = false;
          store({ autoRandom: false });
          chooseArtwork(OFF);
        }
        scheduleAuto();
      },
      setMode(next) {
        mode = next;
        store({ mode });
        syncTheme();
        render();
        schedule();
      },
      choose(index) { chooseArtwork(index); scheduleAuto(); },
      random() { chooseArtwork(randomIndex(selected, night)); scheduleAuto(); },
      step(direction) { chooseArtwork(stepIndex(shownIndex(), night, direction)); scheduleAuto(); },
      setAuto(on) {
        autoEnabled = on;
        store({ autoRandom: on });
        if (on && selected === OFF) chooseArtwork(randomIndex(selected, night));
        scheduleAuto();
        render();
      },
    };
    const ui = globalThis.xHomeArt.createSettings(document, {
      getURL: path => chrome.runtime.getURL(path),
      actions,
      extraRows: [globalThis.xHomeArt.refreshRow(on => store({ refreshButton: on }))],
    });
    const controls = ui.root;
    controls.id = 'x-home-art-controls';
    controls.hidden = true;
    const render = () => ui.render({
      selected, shown: shownIndex(), mode, night: night === true, auto: autoEnabled, extras: [refreshButton],
    });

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
      supportsArtwork() && performance.now() - lastInput >= 15000;

    function saveChoice() {
      const art = artworks[selected];
      const values = { artwork: art?.file ?? 'off' };
      if (art) {
        remembered[night ? 'night' : 'day'] = art.file;
        values[night ? 'nightArtwork' : 'dayArtwork'] = art.file;
      }
      store(values);
    }
    function syncTheme(surface = getComputedStyle(document.body).backgroundColor) {
      const rgb = surface.match(/[\d.]+/g)?.slice(0, 3).map(Number);
      const xDark = rgb?.length === 3 && (rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722) < 128;
      // The popup cannot see X's theme, so the page reports it.
      if (xDark !== storedXDark) store({ xDark: storedXDark = xDark });
      const nextNight = mode === 'night' || (mode === 'auto' && xDark);
      if (nextNight === night) return;
      if (night === undefined && artworks[selected] && !artworks[selected].night && !remembered.day) {
        remembered.day = artworks[selected].file;
        store({ dayArtwork: remembered.day });
      }
      const wasInitialized = night !== undefined;
      night = nextNight;
      for (const node of [background, trigger]) node.dataset.night = String(night);
      if (selected === OFF) return render();
      const next = forTheme(selected, remembered, night, wasInitialized);
      // Theme switches invalidate even a pending old-mode image decode.
      if (imageGeneration) chooseArtwork(next);
      else { selected = next; render(); }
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
          if (canAutoChange()) await chooseArtwork(randomIndex(selected, night), true);
          scheduleAuto();
        });
      }, delay);
    }

    function updateLayout() {
      frame = 0;
      if (!supportsArtwork()) {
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
        controls.style.width = `${Math.min(320, width - right - 40)}px`;
        trigger.style.left = `${right + 20}px`;
        lastGeometry = geometry;
      }
      background.hidden = !imageReady || selected === OFF || left + width - right < 48;
      // Keep all controls out of the original timeline and mobile navigation. The popup can
      // also hide the page button entirely.
      trigger.hidden = !pageButton || width - right < 250;
      if (trigger.hidden) closePanel();
      controls.hidden = !panelOpen || trigger.hidden;
    }

    async function chooseArtwork(index = selected, automatic = false) {
      const generation = ++imageGeneration;
      if (index === OFF) {
        selected = index;
        saveChoice();
        render();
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
        saveChoice();
        render();
        imageReady = true;
      } catch {
        if (generation !== imageGeneration) return;
        render();
      }
      schedule();
    }

    // Changes from the toolbar popup or another X tab. This tab's own writes echo back here too;
    // they match the current state and are ignored.
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const value = key => changes[key].newValue;
      if (changes.dayArtwork) remembered.day = value('dayArtwork') ?? null;
      if (changes.nightArtwork) remembered.night = value('nightArtwork') ?? null;
      if (changes.xDark) storedXDark = value('xDark');
      if (changes.pageButton) { pageButton = value('pageButton') !== false; schedule(); }
      if (changes.refreshButton) { refreshButton = value('refreshButton') !== false; render(); }
      if (changes.autoRandom && (value('autoRandom') === true) !== autoEnabled) {
        autoEnabled = value('autoRandom') === true;
        scheduleAuto();
        render();
      }
      if (changes.mode && value('mode') !== mode && ['auto', 'day', 'night'].includes(value('mode'))) {
        mode = value('mode');
        syncTheme();
        render();
        schedule();
      }
      if (changes.artwork) {
        const index = indexOf(value('artwork'));
        if (index >= 0 && index !== selected) chooseArtwork(index);
      }
    });
    trigger.addEventListener('click', () => {
      panelOpen = !panelOpen;
      controls.hidden = !panelOpen;
      trigger.setAttribute('aria-expanded', String(panelOpen));
      if (panelOpen) { ui.loadThumbs(); ui.focus(); }
    });
    document.addEventListener('pointerdown', event => {
      if (panelOpen && !controls.contains(event.target) && !trigger.contains(event.target)) closePanel();
    }, { passive: true });
    document.addEventListener('keydown', event => {
      if (panelOpen && event.key === 'Escape') { closePanel(); trigger.focus(); }
    });
    window.addEventListener('resize', schedule, { passive: true });
    window.navigation.addEventListener('currententrychange', schedule);
    const themeObserver = new MutationObserver(schedule);
    themeObserver.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
    // Only reacquire the column when X mounts or replaces it, never scan posts.
    new MutationObserver(() => {
      if (!column?.isConnected && supportsArtwork()) schedule();
    }).observe(document.getElementById('react-root') ?? document.body, { childList: true, subtree: true });
    // Load only the selected artwork. No gallery prefetching and no refresh hook.
    syncTheme();
    render();
    requestIdleCallback(() => {
      // A manual selection may already have started while the initial idle job waited.
      if (!imageGeneration) chooseArtwork();
    }, { timeout: 2000 });
    scheduleAuto();
    schedule();
  }
})();
