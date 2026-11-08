// Toolbar popup: the same settings as the page panel. It writes chrome.storage.local, and every
// open X home or post tab applies the change through storage.onChanged.
(() => {
  const A = globalThis.xHomeArt;
  let prefs = { artwork: A.artworks[0].file, autoRandom: false, mode: 'auto', pageButton: true, refreshButton: true };
  const set = values => {
    Object.assign(prefs, values);
    render();
    chrome.storage.local.set(values);
  };
  // X reports its theme from the page; before any X tab has, fall back to the system theme.
  const xDark = () => prefs.xDark ?? matchMedia('(prefers-color-scheme: dark)').matches;
  const night = (mode = prefs.mode) => A.isNight(mode, xDark());
  const remembered = () => ({ day: prefs.dayArtwork, night: prefs.nightArtwork });
  const selected = () => Math.max(0, A.indexOf(prefs.artwork));
  const shown = () => A.inPool(selected(), night()) ? selected() : A.preferred(remembered(), night());
  const choose = index => {
    const file = A.artworks[index].file;
    set({ artwork: file, [night() ? 'nightArtwork' : 'dayArtwork']: file });
  };

  const ui = A.createSettings(document, {
    getURL: path => chrome.runtime.getURL(path),
    actions: {
      setEnabled: on => on ? choose(A.preferred(remembered(), night())) : set({ artwork: 'off', autoRandom: false }),
      setMode(mode) {
        const values = { mode };
        // Same switch the page makes, so the popup is right even with no X tab open.
        if (night(mode) !== night() && prefs.artwork !== 'off') {
          values.artwork = A.artworks[A.forTheme(selected(), remembered(), night(mode))].file;
        }
        set(values);
      },
      choose,
      random: () => choose(A.random(shown(), night())),
      step: direction => choose(A.step(shown(), night(), direction)),
      setAuto(on) {
        set({ autoRandom: on });
        if (on && prefs.artwork === 'off') choose(A.random(-1, night()));
      },
    },
    extraRows: [A.refreshRow(on => set({ refreshButton: on })), {
      id: 'x-art-page-button',
      text: '在首页和帖子详情显示设置按钮',
      hint: '关闭后只从工具栏打开设置',
      onChange: on => set({ pageButton: on }),
    }],
  });
  function render() {
    ui.render({
      selected: A.indexOf(prefs.artwork) < 0 ? 0 : A.indexOf(prefs.artwork),
      shown: shown(),
      mode: prefs.mode,
      night: night(),
      auto: prefs.autoRandom === true,
      extras: [prefs.refreshButton !== false, prefs.pageButton !== false],
    });
  }
  document.body.append(ui.root);
  chrome.storage.local.get(null).then(stored => {
    Object.assign(prefs, stored);
    render();
    ui.loadThumbs();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [key, { newValue }] of Object.entries(changes)) prefs[key] = newValue;
    render();
  });
  render();
})();
