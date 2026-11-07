// Shared by the X content script and the toolbar popup: artwork data and the rules for choosing one.
globalThis.xHomeArt = (() => {
  const artworks = [
    { file: 'wang-hui-1713.jpg', region: '中国', name: '王翚 · 仿巨然燕文贵山水图（局部）', year: '1713', layout: 'panorama' },
    { file: 'constable-1816.jpg', region: '欧洲', name: '康斯太勃尔 · 埃塞克斯的威文霍公园', year: '1816', layout: 'panorama' },
    { file: 'wang-hui-1693.jpg', region: '中国', name: '王翚 · 山水', year: '1693', layout: 'scroll' },
    { file: 'monet-1899.jpg', region: '欧洲', name: '莫奈 · 日本桥', year: '1899', layout: 'panorama' },
    { file: 'ni-zan-1363.jpg', region: '中国', name: '倪瓒 · 江渚风林图', year: '1363', layout: 'scroll' },
    { file: 'dong-1630.jpg', region: '中国', name: '董其昌 · 山水图册（选页）', year: '1630', layout: 'scroll' },
    { file: 'dong-1611.jpg', region: '中国', name: '董其昌 · 荆溪招隐图', year: '1611', layout: 'panorama' },
    { file: 'gong-xian-1680s.jpg', region: '中国', name: '龚贤 · 山水图册（选页）', year: '1680年代', layout: 'panorama' },
    { file: 'van-gogh-1889.jpg', region: '欧洲', name: '梵高 · 柏树麦田', year: '1889', layout: 'panorama' },
    { file: 'bruegel-1565.jpg', region: '欧洲', name: '老勃鲁盖尔 · 收割者', year: '1565', layout: 'panorama' },
    { file: 'el-greco-1600.jpg', region: '欧洲', name: '埃尔·格列柯 · 托莱多风景', year: '约1599–1600', layout: 'scroll', night: true },
    { file: 'rembrandt-mill.jpg', region: '欧洲', name: '伦勃朗 · 磨坊', year: '1645–1648', layout: 'panorama', night: true },
    { file: 'van-der-neer-moonlight.jpg', region: '欧洲', name: '范德内尔 · 月光下的桥', year: '约1648–1650', layout: 'panorama', night: true },
    { file: 'dong-yuan-riverbank.jpg', region: '中国', name: '传董源 · 溪岸图', year: '五代南唐', layout: 'scroll', night: true },
    { file: 'wang-meng-retreat.jpg', region: '中国', name: '王蒙 · 素庵图', year: '约1370', layout: 'scroll', night: true },
    { file: 'shen-wen-joint.jpg', region: '中国', name: '沈周、文徵明 · 合璧山水图（局部）', year: '约1509、1546', layout: 'panorama' },
    { file: 'guo-xi-1080.jpg', region: '中国', name: '郭熙 · 树色平远图', year: '约1080', layout: 'scroll' },
    { file: 'turner-1835.jpg', region: '欧洲', name: '透纳 · 从安康圣母教堂门廊眺望威尼斯', year: '约1835', layout: 'panorama' },
    { file: 'wintry-forest.jpg', region: '中国', name: '佚名（旧传李成） · 寒林策驴图（局部）', year: '12世纪初', layout: 'panorama', night: true },
    { file: 'corot-1870.jpg', region: '欧洲', name: '柯罗 · 阿夫赖城', year: '1870', layout: 'panorama', night: true },
    { file: 'friedrich-moon.jpg', region: '欧洲', name: '弗里德里希 · 两人观月', year: '约1825–1830', layout: 'scroll', night: true },
    // Keep last: the default night work when none has been chosen yet (OFF - 1).
    { file: 'qu-ding-summer.jpg', region: '中国', name: '传屈鼎 · 夏山图', year: '约1050', layout: 'panorama', night: true },
  ];
  const OFF = artworks.length;
  const regions = ['中国', '欧洲'];
  // Gallery and previous/next order: grouped by region, then in list order.
  const order = regions.flatMap(region => artworks.flatMap((art, i) => art.region === region ? [i] : []));
  const inPool = (index, night) => index >= 0 && index < OFF && (!night || artworks[index].night === true);
  const indexOf = file => file === 'off' ? OFF : artworks.findIndex(art => art.file === file);
  const isNight = (mode, xDark) => mode === 'night' || (mode === 'auto' && xDark === true);
  // The work to show when the background is switched on: the last one seen in this mode.
  function preferred(remembered, night) {
    const saved = indexOf(remembered[night ? 'night' : 'day']);
    return inPool(saved, night) ? saved : night ? OFF - 1 : 0;
  }
  // The work to switch to when day/night changes while the background is on.
  function forTheme(selected, remembered, night, initialized = true) {
    const saved = indexOf(remembered[night ? 'night' : 'day']);
    if (inPool(saved, night)) return saved;
    if (night && !artworks[selected].night) return OFF - 1;
    if (!night && initialized) return 0;
    return selected;
  }
  function random(selected, night) {
    const candidates = order.filter(i => i !== selected && inPool(i, night));
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  function step(selected, night, direction) {
    const pool = order.filter(i => inPool(i, night));
    const at = pool.indexOf(selected);
    if (at < 0) return pool[direction > 0 ? 0 : pool.length - 1];
    return pool[(at + direction + pool.length) % pool.length];
  }
  return { artworks, OFF, regions, order, inPool, indexOf, isNight, preferred, forTheme, random, step };
})();
