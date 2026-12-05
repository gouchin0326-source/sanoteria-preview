(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriCraftSave = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  var SAVE_KEY = 'tsukimori_craft_save_v1';

  // 1号台「月時計の工房」お宝コレクション（全12種・4レア度）
  var TREASURE_ITEMS = [
    { id: 'brass_gear',     name: '真鍮の歯車',       rarity: 'common', label: 'コモン',       col: '#9fe2ff', icon: '⚙', desc: '月時計の秒針を刻む精密な真鍮歯車。' },
    { id: 'stardust_vial',  name: '星くずの小瓶',     rarity: 'common', label: 'コモン',       col: '#9fe2ff', icon: '✦', desc: '夜空の光を閉じ込めた小さなガラス瓶。' },
    { id: 'moon_key',       name: '銀色の小さな鍵',   rarity: 'common', label: 'コモン',       col: '#9fe2ff', icon: '🗝', desc: '工房の引き出しを開ける古びた銀の鍵。' },
    { id: 'crescent_pin',   name: '三日月のピン',     rarity: 'common', label: 'コモン',       col: '#9fe2ff', icon: '☽', desc: '歯車の仕切りに使われる特製の留め具。' },
    { id: 'meteor_vane',    name: '流れ星の風見鶏',   rarity: 'rare',   label: 'レア',         col: '#7affc8', icon: '☄', desc: '流れ星レールの風向きを知らせる真鍮の羽。' },
    { id: 'silver_watch',   name: '銀の懐中時計',     rarity: 'rare',   label: 'レア',         col: '#7affc8', icon: '⏱', desc: 'ふたを開けると静かな時報が響く懐中時計。' },
    { id: 'moon_compass',   name: '月光のコンパス',   rarity: 'rare',   label: 'レア',         col: '#7affc8', icon: '🧭', desc: 'いつでも祭壇の方角を指し示す羅針盤。' },
    { id: 'prism_lens',     name: '星光のプリズム',   rarity: 'rare',   label: 'レア',         col: '#7affc8', icon: '◈', desc: 'ランプの光を七色に広げる結晶レンズ。' },
    { id: 'star_orrery',    name: '星詠みの天球儀',   rarity: 'sr',     label: 'スーパーレア', col: '#ffd866', icon: '🪐', desc: '月の満ち欠けを完全再現する精密天球儀。' },
    { id: 'magnet_core',    name: '月光磁力コア',     rarity: 'sr',     label: 'スーパーレア', col: '#ffd866', icon: '🧲', desc: '銀玉を一瞬だけ空中に留める希少な磁石核。' },
    { id: 'gold_pendulum',  name: '黄金の振り子',     rarity: 'sr',     label: 'スーパーレア', col: '#ffd866', icon: '⚖', desc: 'どんな揺れでも均衡を保つ黄金の振り子。' },
    { id: 'chronos_crown',  name: '月時計の秘宝鍵',   rarity: 'relic',  label: '月の秘宝',     col: '#ff82c8', icon: '👑', desc: '伝説の時計職人が遺した、止まった時を動かす秘宝。' }
  ];

  function defaultSave() {
    return {
      v: 1,
      highScore: 0,
      bestShards: 0,
      totalShards: 0,
      altarHits: 0,
      bestCombo: 0,
      cabinetTheme: 0,
      items: {},
      settings: {
        sound: true,
        nodFlip: true,
        haptics: true,
        sensitivity: 1.0
      }
    };
  }

  function createSaveStore(storageOverride) {
    var mem = defaultSave();
    function getStorage() {
      if (storageOverride) return storageOverride;
      try { return (typeof window !== 'undefined' && window.localStorage) ? window.localStorage : null; } catch (_) { return null; }
    }
    function load() {
      var st = getStorage();
      var base = defaultSave();
      if (!st) return Object.assign(base, mem, { items: Object.assign({}, mem.items || {}), settings: Object.assign(base.settings, mem.settings || {}) });
      try {
        var raw = st.getItem(SAVE_KEY);
        if (!raw) return base;
        var parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return base;
        mem = Object.assign(base, parsed, {
          items: Object.assign({}, parsed.items || {}),
          settings: Object.assign(base.settings, parsed.settings || {})
        });
        return mem;
      } catch (_) {
        return base;
      }
    }
    function save(data) {
      var base = defaultSave();
      mem = Object.assign(base, data || {}, {
        items: Object.assign({}, (data && data.items) || {}),
        settings: Object.assign(base.settings, (data && data.settings) || {})
      });
      var st = getStorage();
      if (st) { try { st.setItem(SAVE_KEY, JSON.stringify(mem)); } catch (_) {} }
      return mem;
    }
    function clear() {
      mem = defaultSave();
      var st = getStorage();
      if (st) { try { st.removeItem(SAVE_KEY); } catch (_) {} }
      return mem;
    }
    return { load: load, save: save, clear: clear, defaultSave: defaultSave };
  }

  function registerItems(saveData, itemList) {
    if (!saveData) return [];
    if (!saveData.items || typeof saveData.items !== 'object') saveData.items = {};
    var newly = [];
    var arr = itemList || [];
    for (var i = 0; i < arr.length; i++) {
      var id = typeof arr[i] === 'string' ? arr[i] : (arr[i] && arr[i].id);
      if (!id) continue;
      var prev = saveData.items[id] || 0;
      saveData.items[id] = prev + 1;
      if (prev === 0) newly.push(id);
    }
    return newly;
  }

  function getCollectionStats(saveData) {
    var map = (saveData && saveData.items) || {};
    var owned = 0, totalCount = 0, relicCount = 0;
    for (var i = 0; i < TREASURE_ITEMS.length; i++) {
      var c = map[TREASURE_ITEMS[i].id] || 0;
      if (c > 0) {
        owned++;
        totalCount += c;
        if (TREASURE_ITEMS[i].rarity === 'relic') relicCount++;
      }
    }
    return {
      owned: owned,
      total: TREASURE_ITEMS.length,
      totalCount: totalCount,
      rate: Math.round((owned / TREASURE_ITEMS.length) * 100),
      relicCount: relicCount
    };
  }

  // お宝コレクション棚の専用ギャラリー描画（キャラなし・高級展示ケース）
  function renderCollectionShelf(ctx, w, h, shelfState, time, saveData) {
    if (!ctx) return;
    var stats = getCollectionStats(saveData);
    var map = (saveData && saveData.items) || {};
    var sel = ((shelfState && shelfState.idx) || 0) % TREASURE_ITEMS.length;
    if (sel < 0) sel += TREASURE_ITEMS.length;
    var cur = TREASURE_ITEMS[sel];
    var curOwned = (map[cur.id] || 0) > 0;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#050c20');
    bg.addColorStop(0.55, '#0d1d44');
    bg.addColorStop(1, '#040917');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 星空
    for (var si = 0; si < 24; si++) {
      var sx = ((si * 137) % 100) / 100 * w;
      var sy = ((si * 73) % 90) / 100 * h;
      ctx.fillStyle = 'rgba(220, 240, 255, ' + (0.18 + 0.42 * Math.abs(Math.sin(time * 1.8 + si))).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(sx, sy, 1.5, 0, Math.PI * 2); ctx.fill();
    }

    var cardW = Math.min(w - 28, 480);
    var cx = w * 0.5;
    var topY = Math.max(46, h * 0.08);

    // ヘッダー
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe588';
    ctx.font = '900 18px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText('✦ 月時計のお宝コレクション棚 ✦', cx, topY);
    ctx.fillStyle = '#9fe2ff';
    ctx.font = '800 12px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText('収集率 ' + stats.owned + ' / ' + stats.total + ' (' + stats.rate + '%)  ·  累計獲得 ' + stats.totalCount + '個  ·  祭壇点灯 ' + ((saveData && saveData.altarHits) || 0) + '回', cx, topY + 24);

    // 4x3 展示グリッド
    var cols = 4, rows = 3;
    var gap = 10;
    var gridX = cx - cardW * 0.5;
    var gridY = topY + 46;
    var cellW = (cardW - gap * (cols - 1)) / cols;
    var cellH = Math.min(82, Math.max(62, (h - gridY - 220) / rows));

    for (var i = 0; i < TREASURE_ITEMS.length; i++) {
      var it = TREASURE_ITEMS[i];
      var cnt = map[it.id] || 0;
      var has = cnt > 0;
      var gx = gridX + (i % cols) * (cellW + gap);
      var gy = gridY + Math.floor(i / cols) * (cellH + gap);
      var isSel = i === sel;

      ctx.fillStyle = has ? 'rgba(18, 34, 72, 0.92)' : 'rgba(8, 16, 36, 0.72)';
      ctx.strokeStyle = isSel ? '#ffffff' : (has ? it.col : 'rgba(255,255,255,0.14)');
      ctx.lineWidth = isSel ? 2.6 : (has ? 1.6 : 1.0);
      ctx.beginPath();
      ctx.roundRect(gx, gy, cellW, cellH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = has ? '#ffffff' : 'rgba(255,255,255,0.22)';
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillText(has ? it.icon : '?', gx + cellW * 0.5, gy + cellH * 0.38);

      ctx.fillStyle = has ? it.col : 'rgba(255,255,255,0.32)';
      ctx.font = '800 9.5px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      ctx.fillText(has ? it.name : '未発見', gx + cellW * 0.5, gy + cellH * 0.74);

      if (cnt > 1) {
        ctx.fillStyle = '#ffe588';
        ctx.font = '900 9px system-ui, sans-serif';
        ctx.fillText('×' + cnt, gx + cellW - 14, gy + 12);
      }
    }

    // 選択中お宝の詳細カード
    var detailY = gridY + rows * (cellH + gap) + 12;
    var detailH = 104;
    ctx.fillStyle = 'rgba(8, 18, 44, 0.94)';
    ctx.strokeStyle = curOwned ? cur.col : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(gridX, detailY, cardW, detailH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = curOwned ? cur.col : '#88a8cc';
    ctx.font = '900 15px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(curOwned ? (cur.icon + '  ' + cur.name + '  [' + cur.label + ']') : ('?  未発見のお宝  [' + cur.label + ']'), cx, detailY + 30);

    ctx.fillStyle = '#d8f0ff';
    ctx.font = '700 12.5px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(curOwned ? cur.desc : '月の祭壇を灯し、3段宝箱棚から見つけよう！', cx, detailY + 62);

    ctx.fillStyle = 'rgba(255, 232, 140, 0.75)';
    ctx.font = '800 10.5px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText('◀ ▶ ボタンで次のお宝を見る', cx, detailY + 86);
    ctx.restore();
  }

  return {
    SAVE_KEY: SAVE_KEY,
    TREASURE_ITEMS: TREASURE_ITEMS,
    createSaveStore: createSaveStore,
    registerItems: registerItems,
    getCollectionStats: getCollectionStats,
    renderCollectionShelf: renderCollectionShelf
  };
}));
