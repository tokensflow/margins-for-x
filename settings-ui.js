// The settings panel shown on X and in the toolbar popup. Callers own the state and pass actions in.
globalThis.xHomeArt.refreshRow = onChange => ({
  id: 'x-art-refresh-button', text: '显示刷新帖子按钮', hint: 'X 首页底部的「↻ 刷新帖子」', onChange,
});
globalThis.xHomeArt.createSettings = (doc, { getURL, actions, extraRows = [] }) => {
  const { artworks, regions, inPool } = globalThis.xHomeArt;
  const el = (tag, className, text) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const switchRow = (id, text, hint, onChange) => {
    const input = el('input', 'x-art-switch');
    input.type = 'checkbox';
    input.id = id;
    input.setAttribute('role', 'switch');
    input.addEventListener('change', () => onChange(input.checked));
    const label = el('label', 'x-art-row-label', text);
    label.htmlFor = id;
    const textBox = el('div');
    textBox.append(label);
    if (hint) textBox.append(el('p', 'x-art-hint', hint));
    const row = el('div', 'x-art-row');
    row.append(textBox, input);
    return { row, input };
  };

  const root = el('div', 'x-art-settings');
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', '古画设置');

  const enabled = el('input', 'x-art-switch');
  enabled.type = 'checkbox';
  enabled.id = 'x-art-enabled';
  enabled.setAttribute('role', 'switch');
  enabled.addEventListener('change', () => actions.setEnabled(enabled.checked));
  const title = el('label', 'x-art-title', '古画背景');
  title.htmlFor = enabled.id;
  const header = el('div', 'x-art-header');
  header.append(title, enabled);

  const modeGroup = el('div', 'x-art-segmented');
  modeGroup.setAttribute('role', 'radiogroup');
  modeGroup.setAttribute('aria-label', '背景明暗模式');
  const modeInputs = [['auto', '跟随 X'], ['day', '日间'], ['night', '夜间']].map(([value, text]) => {
    const option = el('label');
    const input = el('input');
    input.type = 'radio';
    input.name = 'x-art-mode';
    input.value = value;
    input.addEventListener('change', () => actions.setMode(value));
    option.append(input, el('span', '', text));
    modeGroup.append(option);
    return input;
  });
  const modeField = el('div', 'x-art-field');
  modeField.append(el('span', 'x-art-label', '明暗'), modeGroup);

  const currentName = el('p', 'x-art-current');
  const currentMeta = el('p', 'x-art-hint');
  const gallery = el('div', 'x-art-gallery');
  const tiles = [];
  const groups = regions.map(region => {
    const heading = el('p', 'x-art-region', region);
    const grid = el('div', 'x-art-grid');
    for (const [index, art] of artworks.entries()) {
      if (art.region !== region) continue;
      const tile = el('button', 'x-art-tile');
      tile.type = 'button';
      tile.dataset.index = String(index);
      tile.title = `${art.name} · ${art.year}`;
      tile.setAttribute('aria-label', tile.title);
      const img = el('img');
      img.alt = '';
      img.decoding = 'async';
      img.draggable = false;
      tile.append(img);
      tile.addEventListener('click', () => actions.choose(index));
      grid.append(tile);
      tiles[index] = { tile, img };
    }
    gallery.append(heading, grid);
    return { heading, grid, region };
  });
  const nightHint = el('p', 'x-art-hint', `夜间仅列出 ${artworks.filter(art => art.night).length} 幅深色作品`);
  const artField = el('div', 'x-art-field');
  artField.append(el('span', 'x-art-label', '作品'), currentName, currentMeta, gallery, nightHint);

  const nav = el('div', 'x-art-nav');
  const navButton = (text, className, onClick) => {
    const button = el('button', className, text);
    button.type = 'button';
    button.addEventListener('click', onClick);
    nav.append(button);
    return button;
  };
  navButton('上一幅', 'x-art-step', () => actions.step(-1)).setAttribute('aria-label', '上一幅作品');
  navButton('随机换一幅', 'x-art-random', () => actions.random());
  navButton('下一幅', 'x-art-step', () => actions.step(1)).setAttribute('aria-label', '下一幅作品');
  const auto = switchRow('x-art-auto', '每 5 分钟自动换画', '仅在首页或帖子详情空闲时切换', on => actions.setAuto(on));

  const choiceSection = el('div', 'x-art-section');
  choiceSection.append(modeField, artField);
  const changeSection = el('div', 'x-art-section');
  changeSection.append(nav, auto.row);
  root.append(header, choiceSection, changeSection);
  const extras = extraRows.map(({ id, text, hint, onChange }) => switchRow(id, text, hint, onChange));
  if (extras.length) {
    const extraSection = el('div', 'x-art-section');
    extraSection.append(...extras.map(extra => extra.row));
    root.append(extraSection);
  }

  let thumbsLoaded = false;
  return {
    root,
    focus: () => enabled.focus(),
    // Thumbnails load the first time the panel opens, never with the page.
    loadThumbs() {
      if (thumbsLoaded) return;
      thumbsLoaded = true;
      for (const [index, { img }] of tiles.entries()) img.src = getURL(`art/thumbs/${artworks[index].file}`);
    },
    // state: { selected, shown, mode, night, auto, extras: [bool] }. "shown" is the work the
    // gallery marks while the background is off: the one switching it on restores.
    render({ selected, shown, mode, night, auto: autoOn, extras: extraValues = [] }) {
      const on = selected < artworks.length;
      root.dataset.night = String(night);
      root.dataset.off = String(!on);
      enabled.checked = on;
      for (const input of modeInputs) input.checked = input.value === mode;
      const art = artworks[shown];
      currentName.textContent = art.name;
      currentMeta.textContent = `${art.region} · ${art.year}`;
      for (const [index, { tile }] of tiles.entries()) {
        tile.hidden = !inPool(index, night);
        tile.setAttribute('aria-pressed', String(index === shown));
      }
      for (const group of groups) {
        group.heading.hidden = group.grid.hidden = !artworks.some((a, i) => a.region === group.region && inPool(i, night));
      }
      nightHint.hidden = !night;
      auto.input.checked = autoOn;
      for (const [i, value] of extraValues.entries()) extras[i].input.checked = value;
    },
  };
};
