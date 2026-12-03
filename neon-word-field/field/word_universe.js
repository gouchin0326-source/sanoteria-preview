(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonWordUniverse = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 真の3D空間ワードフィールド「NEON WORD FIELD」純粋コア
  // ・常に最大6方向の広い放射状オーブ（角度60°ずつ）→ 顔のわずかな動きでも外さない＆迷わない
  // ・2モード切替：
  //     1) poetic : ✨ ことばの星海（自由創作・やわらかな表現・きもち紡ぎ）
  //     2) daily  : 💬 つたえる（日常・しんどい時のサポート・返事）
  // ・連想オートブルーム：言葉を選ぶと、次に続けやすい6語が自動で周囲に開花
  // ・2段階文字リング（🔤 文字から紡ぐ）：行リング→5文字特大展開＋予測語
  // ・誤爆ゼロ設計：オーブ選択は「下書きに追加」のみ。読み上げは明示操作(explicit)以外100%禁止。

  var STORAGE_KEY = 'neon_word_field_v1';

  // 2モード × 6星座（各6語）
  var CONSTELLATIONS = {
    poetic: [
      { id: 'sky', icon: '🌙', label: 'ひかり・空', color: '#8ad8ff', words: ['やわらかな光', '星がゆれる', '静かな夜', '朝やけの風', '雲のむこう', 'まどろみの海'] },
      { id: 'heart', icon: '🌸', label: 'こころ・色', color: '#ff9cc8', words: ['ほっとする', 'うれしいな', 'すこし切ない', 'やさしい気持ち', 'いまを味わう', 'ありがとう'] },
      { id: 'flow', icon: '🌊', label: 'ながれ・風', color: '#6fffe0', words: ['ゆっくり進もう', 'そっと深呼吸', '風にまかせて', '遠くを見つめる', '波の音がする', 'ここがすき'] },
      { id: 'echo', icon: '🫧', label: 'そっと・余韻', color: '#ffd984', words: ['また明日ね', 'それでいいよ', 'きみに届けたい', '少し休もうか', '大丈夫だよ', 'そばにいるよ'] },
      { id: 'kana', icon: '🔤', label: '文字から紡ぐ', color: '#c4a8ff', kind: 'kana' },
      { id: 'mine', icon: '⭐', label: 'わたしのことば', color: '#ffe599', kind: 'mine' }
    ],
    daily: [
      { id: 'body', icon: '💧', label: 'からだ・体調', color: '#7de3ff', words: ['いたい', 'つかれた', 'みずをください', 'さむい', 'あつい', 'やすみたい'] },
      { id: 'help', icon: '🏠', label: 'おねがい', color: '#ffd984', words: ['ちょっと待って', 'てつだって', 'もういちど言って', 'メモに書いて', 'ここがわからない', 'トイレに行きたい'] },
      { id: 'reply', icon: '💬', label: 'へんじ・挨拶', color: '#7dffcf', words: ['はい', 'いいえ', 'ありがとう', 'わかりました', 'だいじょうぶ', 'すみません'] },
      { id: 'mood', icon: '💗', label: 'いまのきもち', color: '#ff9cc8', words: ['しんどい', 'ほっとした', 'たすかった', 'ゆっくり話したい', '静かにしたい', 'うれしい'] },
      { id: 'kana', icon: '🔤', label: '文字から紡ぐ', color: '#c4a8ff', kind: 'kana' },
      { id: 'mine', icon: '⭐', label: 'よく使う', color: '#ffe599', kind: 'mine' }
    ]
  };

  // 連想オートブルーム辞書（言葉を選ぶと次に続けやすい6語が自動で周囲に開花！）
  var ASSOCIATIONS = {
    // 自由創作（poetic）連想
    'やわらかな光': ['が包んでくれる', 'のなかで', 'を眺めていたい', 'ありがとう', 'そっと深呼吸', '静かな夜'],
    '星がゆれる': ['空の下で', '静かな夜', 'きみに届けたい', 'ほっとする', 'また明日ね', 'ここがすき'],
    '静かな夜': ['にそっと', 'ほっとする', '星がゆれる', '少し休もうか', 'ありがとう', 'また明日ね'],
    'ほっとする': ['時間だね', 'ありがとう', 'やさしい気持ち', 'ここがすき', '大丈夫だよ', 'ゆっくり進もう'],
    'すこし切ない': ['けれど大丈夫', 'そっと深呼吸', '少し休もうか', 'そばにいるよ', 'やわらかな光', 'それでいいよ'],
    'ゆっくり進もう': ['あせらなくていい', 'それでいいよ', '大丈夫だよ', 'そっと深呼吸', 'また明日ね', 'ありがとう'],
    'きみに届けたい': ['ありがとう', '大丈夫だよ', 'うれしいな', 'やさしい気持ち', 'そばにいるよ', 'また明日ね'],
    // 日常サポート（daily）連想
    'いたい': ['あたま', 'おなか', 'のど', 'とても', 'すこし', 'くすり'],
    'つかれた': ['すこし休みたい', 'すわりたい', 'みずをください', '静かにしたい', 'だいじょうぶ', 'ありがとう'],
    'みずをください': ['すこし', 'あたたかいもの', 'つめたいもの', 'ありがとう', 'すみません', 'だいじょうぶ'],
    'ちょっと待って': ['ください', 'すこし考えます', 'メモに書いて', 'ゆっくり話したい', 'ありがとう', 'だいじょうぶ'],
    'てつだって': ['ください', 'ここです', 'すこしだけ', 'ありがとう', 'すみません', '助かります'],
    'しんどい': ['すこし休みたい', '静かにしたい', 'みずをください', 'てつだって', 'すこし待って', 'ありがとう'],
    'ありがとう': ['助かりました', 'うれしいです', 'またお願いします', 'だいじょうぶです', 'ほっとした', 'またね']
  };

  // 2段階文字リング（6方向×2ページ → 選んだ行の5文字が特大で広がる）
  var KANA_PAGES = [
    [
      { label: 'あ行', chars: ['あ', 'い', 'う', 'え', 'お'] },
      { label: 'か行', chars: ['か', 'き', 'く', 'け', 'こ'] },
      { label: 'さ行', chars: ['さ', 'し', 'す', 'せ', 'そ'] },
      { label: 'た行', chars: ['た', 'ち', 'つ', 'て', 'と'] },
      { label: 'な行', chars: ['な', 'に', 'ぬ', 'ね', 'の'] },
      { label: 'は〜わ ▸', nextPage: 1 }
    ],
    [
      { label: 'は行', chars: ['は', 'ひ', 'ふ', 'へ', 'ほ'] },
      { label: 'ま行', chars: ['ま', 'み', 'む', 'め', 'も'] },
      { label: 'や行', chars: ['や', 'ゆ', 'よ', 'ー', '、'] },
      { label: 'ら行', chars: ['ら', 'り', 'る', 'れ', 'ろ'] },
      { label: 'わ行', chars: ['わ', 'を', 'ん', '！', '？'] },
      { label: '◂ あ〜な', nextPage: 0 }
    ]
  ];

  // 濁点・半濁点・小文字サイクル
  var DAKUTEN_MAP = {
    'か': 'が', 'が': 'か', 'き': 'ぎ', 'ぎ': 'き', 'く': 'ぐ', 'ぐ': 'く', 'け': 'げ', 'げ': 'け', 'こ': 'ご', 'ご': 'こ',
    'さ': 'ざ', 'ざ': 'さ', 'し': 'じ', 'じ': 'し', 'す': 'ず', 'ず': 'す', 'せ': 'ぜ', 'ぜ': 'せ', 'そ': 'ぞ', 'ぞ': 'そ',
    'た': 'だ', 'だ': 'た', 'ち': 'ぢ', 'ぢ': 'ち', 'つ': 'っ', 'っ': 'づ', 'づ': 'つ', 'て': 'で', 'で': 'て', 'と': 'ど', 'ど': 'と',
    'は': 'ば', 'ば': 'ぱ', 'ぱ': 'は', 'ひ': 'び', 'び': 'ぴ', 'ぴ': 'ひ', 'ふ': 'ぶ', 'ぶ': 'ぷ', 'ぷ': 'ふ',
    'へ': 'べ', 'べ': 'ぺ', 'ぺ': 'へ', 'ほ': 'ぼ', 'ぼ': 'ぽ', 'ぽ': 'ほ',
    'あ': 'ぁ', 'ぁ': 'あ', 'い': 'ぃ', 'ぃ': 'い', 'う': 'ぅ', 'ぅ': 'う', 'え': 'ぇ', 'ぇ': 'え', 'お': 'ぉ', 'ぉ': 'お',
    'や': 'ゃ', 'ゃ': 'や', 'ゆ': 'ゅ', 'ゅ': 'ゆ', 'よ': 'ょ', 'ょ': 'よ'
  };

  // 軽量オフライン予測辞書（1〜2文字から即座に候補を提示）
  var PREDICT_DICT = [
    'ありがとう', 'あたまがいたい', 'あたたかい', 'あした', 'あいたい',
    'いたい', 'いいえ', 'いま', 'いっしょに', 'いってきます',
    'うれしい', 'うみ', 'うつくしい', 'うなずく',
    'おねがいします', 'おなかがいたい', 'おやすみ', 'おはよう', 'おみず',
    'かぜ', 'かなしい', 'からだ', 'かえる', 'かわいい',
    'きもち', 'きこえない', 'きれい', 'きょう', 'きゅうけい',
    'くすり', 'くも', 'くるしい', 'ください',
    'こころ', 'ここ', 'ことば', 'こんや', 'こんにちは',
    'さむい', 'さみしい', 'ありがとう', 'しずかに', 'しんどい', 'しんこきゅう',
    'すこし', 'すみません', 'すき', 'すわりたい',
    'そら', 'そっと', 'それでいいよ', 'そばにいるよ',
    'だいじょうぶ', 'たすけて', 'たのしい', 'ただいま',
    'ちょっとまって', 'ちいさな', 'つかれた', 'つめたい', 'つたえたい',
    'てつだって', 'てんき', 'といれ', 'とても', 'とどけたい',
    'なみ', 'なにか', 'なぜ', 'ねる', 'ねむい', 'のどがかわいた', 'のどがいたい',
    'はい', 'はなし', 'ひかり', 'ひとやすみ', 'びょういん',
    'ほっとした', 'ほし', 'ほんとうに',
    'またあした', 'まって', 'みずをください', 'みえる', 'みんな',
    'むりしないで', 'めがね', 'めもにかいて', 'もういちど', 'もう少し',
    'やさしい', 'やすみたい', 'ゆっくり', 'ゆめ', 'よろしく',
    'わかりました', 'わからない', 'わすれた', 'わたしの'
  ];

  var DEFAULT_MINE = ['ありがとうございます', 'すこし待ってください', 'いま、ほっとしています', 'ゆっくり話したいです'];

  function defaultPrefs() {
    return {
      mode: 'poetic',
      fontSize: 'normal',       // 'normal' | 'large' | 'xlarge'
      highContrast: false,
      dwellMs: 850,             // 600 | 850 | 1250 | 0 (0=滞留OFF)
      chimeOn: true,
      sensitivity: 1.0,
      myPhrases: DEFAULT_MINE.slice()
    };
  }

  function loadPrefs(store) {
    var s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!s) return defaultPrefs();
    try {
      var raw = s.getItem(STORAGE_KEY);
      if (!raw) return defaultPrefs();
      var p = JSON.parse(raw);
      var out = Object.assign(defaultPrefs(), p || {});
      if (!Array.isArray(out.myPhrases) || out.myPhrases.length === 0) out.myPhrases = DEFAULT_MINE.slice();
      return out;
    } catch (_) {
      return defaultPrefs();
    }
  }

  function savePrefs(prefs, store) {
    var s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!s) return;
    try { s.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (_) {}
  }

  function wipePrefs(store) {
    var s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (s) { try { s.removeItem(STORAGE_KEY); } catch (_) {} }
    return defaultPrefs();
  }

  function createUniverse(opts) {
    opts = opts || {};
    var prefs = loadPrefs(opts.store);
    var state = {
      mode: prefs.mode === 'daily' ? 'daily' : 'poetic',
      // 階層: 'root' | 'cluster' | 'assoc' | 'kana_rows' | 'kana_chars' | 'mine'
      view: 'root',
      clusterId: null,
      assocWord: null,
      kanaPage: 0,
      kanaRow: null,
      tokens: [],        // 紡いだことばの配列（表示ドラフトのみ・自動読み上げ禁止）
      kanaBuffer: '',    // 自由文字リングで入力中の一時バッファ
      historyStack: [],  // パンくず・戻る用スタック
      myPhrases: prefs.myPhrases.slice()
    };

    function getDraftText() {
      var base = state.tokens.join('');
      return base + state.kanaBuffer;
    }

    function getPredictions() {
      if (!state.kanaBuffer) return [];
      var q = state.kanaBuffer;
      var hits = [];
      for (var i = 0; i < PREDICT_DICT.length; i++) {
        if (PREDICT_DICT[i].indexOf(q) === 0 && PREDICT_DICT[i] !== q) {
          hits.push(PREDICT_DICT[i]);
          if (hits.length >= 4) break;
        }
      }
      return hits;
    }

    function getBreadcrumb() {
      var rootName = state.mode === 'poetic' ? '✨ ことばの星海' : '💬 つたえる';
      if (state.view === 'root') return rootName;
      if (state.view === 'cluster') {
        var c = CONSTELLATIONS[state.mode].find(function (x) { return x.id === state.clusterId; });
        return rootName + ' › ' + (c ? c.icon + ' ' + c.label : '');
      }
      if (state.view === 'assoc') return rootName + ' › 「' + state.assocWord + '」につづくことば';
      if (state.view === 'kana_rows') return rootName + ' › 🔤 文字から紡ぐ（行をえらぶ）';
      if (state.view === 'kana_chars') return rootName + ' › 🔤 ' + (state.kanaRow ? state.kanaRow.label : '');
      if (state.view === 'mine') return rootName + ' › ⭐ わたしのことば';
      return rootName;
    }

    // 常に最大6個の大きく選びやすいオーブを返す
    function getOrbs() {
      if (state.view === 'root') {
        return CONSTELLATIONS[state.mode].map(function (c) {
          return { id: c.id, icon: c.icon, label: c.label, color: c.color, kind: c.kind || 'cluster' };
        });
      }
      if (state.view === 'cluster') {
        var cl = CONSTELLATIONS[state.mode].find(function (x) { return x.id === state.clusterId; });
        var list = cl ? cl.words : [];
        return list.slice(0, 6).map(function (w, i) {
          return { id: 'w_' + i, icon: '', label: w, color: cl.color, kind: 'word', word: w };
        });
      }
      if (state.view === 'assoc') {
        var nexts = ASSOCIATIONS[state.assocWord] || CONSTELLATIONS[state.mode][1].words;
        return nexts.slice(0, 6).map(function (w, i) {
          return { id: 'a_' + i, icon: '✦', label: w, color: '#9ee8ff', kind: 'word', word: w };
        });
      }
      if (state.view === 'kana_rows') {
        return KANA_PAGES[state.kanaPage].map(function (r, i) {
          return {
            id: 'kr_' + i,
            icon: typeof r.nextPage === 'number' ? '↻' : '',
            label: r.label,
            color: typeof r.nextPage === 'number' ? '#ffd984' : '#c4a8ff',
            kind: typeof r.nextPage === 'number' ? 'kana_page' : 'kana_row',
            nextPage: r.nextPage,
            row: r
          };
        });
      }
      if (state.view === 'kana_chars' && state.kanaRow) {
        var orbs = state.kanaRow.chars.map(function (ch, i) {
          return { id: 'kc_' + i, icon: '', label: ch, color: '#d2bdff', kind: 'kana_char', ch: ch };
        });
        orbs.push({ id: 'kc_mod', icon: '゛゜', label: 'にごり・小', color: '#ffd984', kind: 'kana_dakuten' });
        return orbs;
      }
      if (state.view === 'mine') {
        return state.myPhrases.slice(0, 6).map(function (w, i) {
          return { id: 'm_' + i, icon: '⭐', label: w, color: '#ffe599', kind: 'word', word: w };
        });
      }
      return [];
    }

    function pushHistory() {
      state.historyStack.push({
        view: state.view,
        clusterId: state.clusterId,
        assocWord: state.assocWord,
        kanaPage: state.kanaPage,
        kanaRow: state.kanaRow
      });
      if (state.historyStack.length > 16) state.historyStack.shift();
    }

    function goBack() {
      if (state.historyStack.length > 0) {
        var prev = state.historyStack.pop();
        state.view = prev.view;
        state.clusterId = prev.clusterId;
        state.assocWord = prev.assocWord;
        state.kanaPage = prev.kanaPage;
        state.kanaRow = prev.kanaRow;
        return true;
      }
      if (state.view !== 'root') {
        state.view = 'root';
        state.clusterId = null;
        state.assocWord = null;
        return true;
      }
      return false;
    }

    function goRoot() {
      state.historyStack = [];
      state.view = 'root';
      state.clusterId = null;
      state.assocWord = null;
      state.kanaRow = null;
    }

    function setMode(m) {
      if (m !== 'poetic' && m !== 'daily') return;
      state.mode = m;
      goRoot();
    }

    // オーブ選択（純粋に「選ぶ・紡ぐ」のみ。読み上げフラグは絶対に立てない！）
    function selectOrb(orb) {
      if (!orb) return { action: 'none', autoSpeak: false };
      if (orb.kind === 'cluster') {
        pushHistory();
        state.view = 'cluster';
        state.clusterId = orb.id;
        return { action: 'dive', autoSpeak: false };
      }
      if (orb.kind === 'kana') {
        pushHistory();
        state.view = 'kana_rows';
        state.kanaPage = 0;
        return { action: 'dive', autoSpeak: false };
      }
      if (orb.kind === 'mine') {
        pushHistory();
        state.view = 'mine';
        return { action: 'dive', autoSpeak: false };
      }
      if (orb.kind === 'kana_page') {
        state.kanaPage = orb.nextPage;
        return { action: 'dive', autoSpeak: false };
      }
      if (orb.kind === 'kana_row') {
        pushHistory();
        state.view = 'kana_chars';
        state.kanaRow = orb.row;
        return { action: 'dive', autoSpeak: false };
      }
      if (orb.kind === 'kana_char') {
        state.kanaBuffer += orb.ch;
        return { action: 'weave', word: orb.ch, autoSpeak: false };
      }
      if (orb.kind === 'kana_dakuten') {
        if (state.kanaBuffer.length > 0) {
          var last = state.kanaBuffer.slice(-1);
          if (DAKUTEN_MAP[last]) {
            state.kanaBuffer = state.kanaBuffer.slice(0, -1) + DAKUTEN_MAP[last];
            return { action: 'weave', word: DAKUTEN_MAP[last], autoSpeak: false };
          }
        }
        return { action: 'none', autoSpeak: false };
      }
      if (orb.kind === 'word') {
        if (state.kanaBuffer) {
          state.tokens.push(state.kanaBuffer);
          state.kanaBuffer = '';
        }
        state.tokens.push(orb.word);
        // 連想語があれば自動で次の6語を開花！
        if (ASSOCIATIONS[orb.word]) {
          pushHistory();
          state.view = 'assoc';
          state.assocWord = orb.word;
        }
        return { action: 'weave', word: orb.word, autoSpeak: false };
      }
      return { action: 'none', autoSpeak: false };
    }

    function applyPrediction(word) {
      if (!word) return { action: 'none', autoSpeak: false };
      state.kanaBuffer = '';
      state.tokens.push(word);
      if (ASSOCIATIONS[word]) {
        pushHistory();
        state.view = 'assoc';
        state.assocWord = word;
      } else {
        state.view = 'root';
      }
      return { action: 'weave', word: word, autoSpeak: false };
    }

    function undoLast() {
      if (state.kanaBuffer.length > 0) {
        state.kanaBuffer = state.kanaBuffer.slice(0, -1);
        return true;
      }
      if (state.tokens.length > 0) {
        state.tokens.pop();
        return true;
      }
      return false;
    }

    function clearDraft() {
      state.tokens = [];
      state.kanaBuffer = '';
      goRoot();
    }

    function saveCurrentToMine(store) {
      var text = getDraftText().trim();
      if (!text || text.length > 30) return false;
      if (state.myPhrases.indexOf(text) >= 0) return false;
      state.myPhrases.unshift(text);
      if (state.myPhrases.length > 6) state.myPhrases.pop();
      var p = loadPrefs(store);
      p.myPhrases = state.myPhrases.slice();
      savePrefs(p, store);
      return true;
    }

    // 放射状6方向（0..5）の座標角度から最も近いオーブを判定（広い60°セクターで顔操作でも外さない！）
    function hitRadialOrb(steerX, steerY, deadzone) {
      var r = Math.hypot(steerX, steerY);
      if (r < (deadzone || 0.24)) return -1;
      // 0:上左(-120°), 1:上右(-60°), 2:右(0°), 3:下右(60°), 4:下左(120°), 5:左(180°)
      var deg = Math.atan2(-steerY, steerX) * (180 / Math.PI); // 画面Y下向き基準
      var norm = (deg + 360) % 360;
      if (norm >= 330 || norm < 30) return 2;   // 右
      if (norm >= 30 && norm < 90) return 3;    // 下右
      if (norm >= 90 && norm < 150) return 4;   // 下左
      if (norm >= 150 && norm < 210) return 5;  // 左
      if (norm >= 210 && norm < 270) return 0;  // 上左
      return 1;                                 // 上右
    }

    return {
      state: state,
      getOrbs: getOrbs,
      getDraftText: getDraftText,
      getPredictions: getPredictions,
      getBreadcrumb: getBreadcrumb,
      setMode: setMode,
      selectOrb: selectOrb,
      applyPrediction: applyPrediction,
      goBack: goBack,
      goRoot: goRoot,
      undoLast: undoLast,
      clearDraft: clearDraft,
      saveCurrentToMine: saveCurrentToMine,
      hitRadialOrb: hitRadialOrb
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    CONSTELLATIONS: CONSTELLATIONS,
    ASSOCIATIONS: ASSOCIATIONS,
    defaultPrefs: defaultPrefs,
    loadPrefs: loadPrefs,
    savePrefs: savePrefs,
    wipePrefs: wipePrefs,
    createUniverse: createUniverse
  };
}));
