(function () {
  'use strict';
  const BASE = 'https://gamcore.com';
  const feeds = {
    popular: '/best', games: '/games', html: '/html_games', flash: '/flash',
    chinese: '/chinese', hentai: '/hentai_games', rpg: '/rpg_maker',
  };
  const fail = () => Park.error('PARSE', '加载失败');
  function pageOf(value) {
    const page = Number(value || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw Park.error('CONFIG', '访问受限');
    return page;
  }
  function idOf(value) {
    const id = String(value || '');
    if (!/^[a-z0-9_]{1,150}$/i.test(id)) throw Park.error('NOT_FOUND', '内容不存在');
    return id;
  }
  function siteUrl(value) {
    if (!value) return '';
    try {
      const url = new URL(value, BASE);
      return url.protocol === 'https:' && url.hostname === 'gamcore.com' && !url.port && !url.username && !url.password ? url.href : '';
    } catch (_) { return ''; }
  }
  function gameUrl(value) {
    try {
      const url = new URL(value, BASE);
      return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
        (url.hostname === 'fgn.cdn.serverable.com' || url.hostname.endsWith('.fgn.cdn.serverable.com')) ? url.href : '';
    } catch (_) { return ''; }
  }
  const meta = (doc, name) => doc.querySelector(`meta[${name}]`)?.getAttribute('content')?.trim() || '';
  const text = node => (node?.textContent || '').trim();
  function items(doc) {
    return [...doc.querySelectorAll('.all_items .item')].map(row => {
      const a = row.querySelector('h3 a[href^="/games/"]');
      const match = /^\/games\/([a-z0-9_]+)$/i.exec(a?.getAttribute('href') || '');
      if (!match || !text(a)) return null;
      const image = row.querySelector('.image img[src]');
      return {id: match[1], title: text(a), subtitle: text(row.querySelector('.text p')),
        cover: siteUrl(image?.getAttribute('src') || ''), mediaKind: 'game', contentDomain: 'onlineGame'};
    }).filter(Boolean);
  }
  function results(doc, page) {
    if (!doc.querySelector('.all_items')) throw fail();
    const rows = items(doc);
    if (!rows.length) throw fail();
    const hasNext = [...doc.querySelectorAll('a[href]')].some(a => {
      try { return new URL(a.getAttribute('href'), BASE).searchParams.get('page') === String(page + 1); }
      catch (_) { return false; }
    });
    return {items: rows, page, hasNext};
  }
  // 原站 /search 页面受 Anubis 工作量验证保护，站内联想使用的全量标题表不受限制。
  // 搜索按原站联想规则做标题子串匹配，表按日缓存，与原站的日期缓存参数一致。
  const SEARCH_PAGE_SIZE = 30;
  let titleIndex = null;
  async function titles(source) {
    const day = new Date().toISOString().slice(0, 10);
    if (titleIndex?.day === day) return titleIndex.entries;
    const response = source.http.ensureOk(await source.http.get(BASE + '/ajax/search_tokens.js'));
    if (!siteUrl(response.url || BASE) || response.body.length > 8 * 1024 * 1024) throw fail();
    const match = /^\s*var\s+t\s*=\s*(\[[\s\S]*\])\s*;?\s*$/.exec(response.body);
    if (!match) throw fail();
    let rows;
    try { rows = JSON.parse(match[1].replace(/\\'/g, "'")); } catch (_) { throw fail(); }
    if (!Array.isArray(rows)) throw fail();
    const entries = [];
    for (const row of rows) {
      if (!Array.isArray(row) || typeof row[0] !== 'string' || typeof row[1] !== 'string') continue;
      const title = Park.html.unescape(row[1]).trim();
      if (/^[a-z0-9_]{1,150}$/i.test(row[0]) && title) entries.push({id: row[0], title, key: title.toUpperCase()});
    }
    if (!entries.length) throw fail();
    // 表按上架先后排列，倒序后新作在前。
    entries.reverse();
    titleIndex = {day, entries};
    return entries;
  }
  function coverOf(id) {
    // 字母开头的作品封面固定位于 /f/v/<首字母>/<id>.webp；少量数字开头的旧作品路径不同，不猜测。
    return /^[a-z]/i.test(id) ? siteUrl(`/f/v/${id[0].toLowerCase()}/${id}.webp`) : '';
  }
  Park.register({
    key: 'gamcore', name: 'Gamcore', version: '0.0.4', minAppVersion: '0.13.0',
    type: 'game', category: 'onlineGame', color: '#F5681B',
    description: '在线 HTML 与 Flash 游戏，支持分类和搜索', homepage: BASE, language: 'multi',
    domains: ['gamcore.com'], network: {mode: 'auto', vpnHint: true},
    linkPatterns: ['https?://(?:www\\.)?gamcore\\.com/games/([a-z0-9_]+)'],
    idPattern: '^([a-z0-9_]+)$', idExample: 'orbeffect',
    defaultFeed: 'popular',
    feeds: [
      {key: 'popular', label: '热门'}, {key: 'games', label: '全部'},
      {key: 'html', label: 'HTML'}, {key: 'flash', label: 'Flash'},
      {key: 'chinese', label: '中文'}, {key: 'hentai', label: 'Hentai'},
      {key: 'rpg', label: 'RPG Maker'},
    ],
    i18n: {
      'zh-Hant': {'在线 HTML 与 Flash 游戏，支持分类和搜索': '線上 HTML 與 Flash 遊戲，支援分類和搜尋'},
      ja: {'在线 HTML 与 Flash 游戏，支持分类和搜索': 'HTML と Flash のオンラインゲーム、カテゴリと検索に対応'},
      ko: {'在线 HTML 与 Flash 游戏，支持分类和搜索': 'HTML 및 Flash 온라인 게임, 분류와 검색 지원'},
      en: {'在线 HTML 与 Flash 游戏，支持分类和搜索': 'Online HTML and Flash games with categories and search'},
      es: {'在线 HTML 与 Flash 游戏，支持分类和搜索': 'Juegos HTML y Flash en línea con categorías y búsqueda'},
      ru: {'在线 HTML 与 Flash 游戏，支持分类和搜索': 'Онлайн-игры HTML и Flash с категориями и поиском'},
      ar: {'在线 HTML 与 Flash 游戏，支持分类和搜索': 'ألعاب HTML وFlash عبر الإنترنت مع تصنيفات وبحث'},
    },
    async document(url) {
      const response = this.http.ensureOk(await this.http.get(url));
      if (!siteUrl(response.url || url)) throw fail();
      return Park.html.parse(response.body);
    },
    async feed(key, {page = 1} = {}) {
      page = pageOf(page);
      if (!Object.hasOwn(feeds, key)) throw Park.error('CONFIG', '访问受限');
      const url = new URL(feeds[key], BASE);
      if (page > 1) url.searchParams.set('page', page);
      return results(await this.document(url.href), page);
    },
    async search({keyword, page = 1} = {}) {
      page = pageOf(page);
      const q = String(keyword || '').trim();
      if (!q || q.length > 200) throw Park.error('CONFIG', '访问受限');
      const needle = q.toUpperCase();
      const matches = (await titles(this)).filter(entry => entry.key.includes(needle));
      const start = (page - 1) * SEARCH_PAGE_SIZE;
      const items = matches.slice(start, start + SEARCH_PAGE_SIZE).map(entry => ({
        id: entry.id, title: entry.title, cover: coverOf(entry.id), mediaKind: 'game', contentDomain: 'onlineGame',
      }));
      return {items, page, hasNext: start + SEARCH_PAGE_SIZE < matches.length};
    },
    async detail(value, preview) {
      const id = idOf(value), url = BASE + '/games/' + id;
      const doc = await this.document(url);
      const title = text(doc.querySelector('h1')) || meta(doc, 'property="og:title"');
      if (!title || !doc.querySelector('#game')) throw fail();
      const cover = preview?.id === id && preview.cover ? siteUrl(preview.cover) : '';
      return {id, title, url, cover, description: meta(doc, 'itemprop="description"'),
        mediaKind: 'game', contentDomain: 'onlineGame'};
    },
    async onlineGame(value) {
      const id = idOf(value), doc = await this.document(BASE + '/games/' + id);
      const iframe = doc.querySelector('#game iframe#nf_game');
      const frame = gameUrl(iframe?.getAttribute('src') || '') || gameUrl(iframe?.getAttribute('data-src') || '');
      if (frame) return {kind: 'html', url: frame, resourceDomains: ['fgn.cdn.serverable.com']};
      const scripts = [...doc.querySelectorAll('#game script')];
      const swf = scripts.map(script => /player\.load\(["']([^"']+\.swf(?:\?[^"']*)?)["']\)/i.exec(script.textContent || '')?.[1]).find(Boolean);
      const ruffle = scripts.map(script => script.getAttribute('src')).find(src => /\/ruffle[^/]*\/ruffle\.js(?:\?|$)/i.test(src || ''));
      const url = gameUrl(swf || ''), player = gameUrl(ruffle || '');
      if (url && player) return {kind: 'flash', url, player};
      throw Park.error('UNSUPPORTED', '该游戏暂不支持，请在原站打开');
    },
  });
})();
