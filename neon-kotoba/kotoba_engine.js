(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonKotobaEngine = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON KOTOBA コアエンジン（AIモデル0・完全オフライン・日本語10行コード爆速予測＋1フリック＋2語自動連鎖）
  // 濁点・半濁点・小文字・伸ばし棒を自動で元の行へ吸収し、2〜3手の行タップ／1筆スワイプで日常語を即出現させる。

  var ROWS = [
    { key: 'a', label: 'あ', flicks: ['あ', 'い', 'う', 'え', 'お'] },
    { key: 'k', label: 'か', flicks: ['か', 'き', 'く', 'け', 'こ'] },
    { key: 's', label: 'さ', flicks: ['さ', 'し', 'す', 'せ', 'そ'] },
    { key: 't', label: 'た', flicks: ['た', 'ち', 'つ', 'て', 'と'] },
    { key: 'n', label: 'な', flicks: ['な', 'に', 'ぬ', 'ね', 'の'] },
    { key: 'h', label: 'は', flicks: ['は', 'ひ', 'ふ', 'へ', 'ほ'] },
    { key: 'm', label: 'ま', flicks: ['ま', 'み', 'む', 'め', 'も'] },
    { key: 'y', label: 'や', flicks: ['や', 'ゃ', 'ゆ', 'ょ', 'よ'] },
    { key: 'r', label: 'ら', flicks: ['ら', 'り', 'る', 'れ', 'ろ'] },
    { key: 'w', label: 'わ', flicks: ['わ', 'を', 'ん', 'ー', 'っ'] }
  ];

  // ひらがな→行コード対応表（濁音・半濁音・小文字すべて吸収）
  var CHAR_TO_ROW = {};
  (function initRowMap() {
    var groups = {
      a: 'あいうえおぁぃぅぇぉゔ',
      k: 'かきくけこがぎぐげご',
      s: 'さしすせそざじずぜぞ',
      t: 'たちつてとだぢづでどっ',
      n: 'なにぬねの',
      h: 'はひふへほばびぶべぼぱぴぷぺぽ',
      m: 'まみむめも',
      y: 'やゆよゃゅょ',
      r: 'らりるれろ',
      w: 'わをんゎ'
    };
    Object.keys(groups).forEach(function (k) {
      var s = groups[k];
      for (var i = 0; i < s.length; i++) CHAR_TO_ROW[s[i]] = k;
    });
  }());

  // 1タップ ゛゜小 変換サイクル
  var MOD_CYCLE = {
    'あ': 'ぁ', 'ぁ': 'あ', 'い': 'ぃ', 'ぃ': 'い', 'う': 'ぅ', 'ぅ': 'ゔ', 'ゔ': 'う', 'え': 'ぇ', 'ぇ': 'え', 'お': 'ぉ', 'ぉ': 'お',
    'か': 'が', 'が': 'か', 'き': 'ぎ', 'ぎ': 'き', 'く': 'ぐ', 'ぐ': 'く', 'け': 'げ', 'げ': 'け', 'こ': 'ご', 'ご': 'こ',
    'さ': 'ざ', 'ざ': 'さ', 'し': 'じ', 'じ': 'し', 'す': 'ず', 'ず': 'す', 'せ': 'ぜ', 'ぜ': 'せ', 'そ': 'ぞ', 'ぞ': 'そ',
    'た': 'だ', 'だ': 'た', 'ち': 'ぢ', 'ぢ': 'ち', 'つ': 'っ', 'っ': 'づ', 'づ': 'つ', 'て': 'で', 'で': 'て', 'と': 'ど', 'ど': 'と',
    'は': 'ば', 'ば': 'ぱ', 'ぱ': 'は', 'ひ': 'び', 'び': 'ぴ', 'ぴ': 'ひ', 'ふ': 'ぶ', 'ぶ': 'ぷ', 'ぷ': 'ふ', 'へ': 'べ', 'べ': 'ぺ', 'ぺ': 'へ', 'ほ': 'ぼ', 'ぼ': 'ぽ', 'ぽ': 'ほ',
    'や': 'ゃ', 'ゃ': 'や', 'ゆ': 'ゅ', 'ゅ': 'ゆ', 'よ': 'ょ', 'ょ': 'よ'
  };

  function toHiragana(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var cp = str.charCodeAt(i);
      if (cp >= 0x30a1 && cp <= 0x30f6) out += String.fromCharCode(cp - 0x60);
      else out += str[i];
    }
    return out;
  }

  function cleanText(v, maxLen) {
    if (typeof v !== 'string') return '';
    var lim = maxLen || 40;
    var out = '';
    for (var ch of v) {
      var cp = ch.codePointAt(0);
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      if (out.length + ch.length > lim) break;
      out += (cp < 32 || (cp >= 127 && cp < 160)) ? ' ' : ch;
    }
    return out.trim();
  }

  function charToRow(ch) {
    var h = toHiragana(ch || '');
    return CHAR_TO_ROW[h] || '';
  }

  // 文字列を行コード配列へ変換（伸ばし棒・記号・空白を飛ばし、拗音・促音も縮約版を同時生成）
  function buildCodeForms(reading) {
    var h = toHiragana(reading || '');
    var full = '';
    var compact = '';
    var hiraChars = [];
    var compactHira = [];
    for (var i = 0; i < h.length; i++) {
      var ch = h[i];
      if (ch === 'ー' || ch === ' ' || ch === '　' || ch === '？' || ch === '！' || ch === '・') continue;
      var r = CHAR_TO_ROW[ch];
      if (!r) continue;
      full += r;
      hiraChars.push(ch);
      if (ch !== 'っ' && ch !== 'ゃ' && ch !== 'ゅ' && ch !== 'ょ' && ch !== 'ぁ' && ch !== 'ぃ' && ch !== 'ぅ' && ch !== 'ぇ' && ch !== 'ぉ') {
        compact += r;
        compactHira.push(ch);
      }
    }
    return { full: full, compact: compact, hira: hiraChars, compactHira: compactHira };
  }

  // 日常語コンパクト辞書 [id, 表示, 読み, 発話, slot, tone, basePrior]
  var RAW_DICT = [
    // 最優先トップ候補（1タップ即発話＆行コードでも最上位）
    ['itai', 'いたい', 'いたい', 'いたい です', 'pain', 'alert', 9.5],
    ['mizu', 'みず', 'みず', 'おみず を ください', 'drink', 'normal', 9.2],
    ['toire', 'トイレ', 'といれ', 'トイレ に いきたい です', 'care', 'normal', 9.0],
    ['arigatou', 'ありがとう', 'ありがとう', 'ありがとう', 'feel_good', 'calm', 8.8],
    ['atsui', 'あつい', 'あつい', 'あつい です', 'temp', 'normal', 8.4],
    ['samui', 'さむい', 'さむい', 'さむい です', 'temp', 'normal', 8.2],
    ['anatawa', 'あなたは どう？', 'あなたはどう', 'あなたは どう ですか？', 'social', 'calm', 8.1],
    ['yonde', 'よんで', 'よんで', 'よんで います。きて ください', 'urgent', 'alert', 8.5],
    ['hai', 'はい', 'はい', 'はい', 'reply', 'calm', 8.6],
    ['iie', 'いいえ', 'いいえ', 'いいえ', 'reply', 'normal', 8.3],

    // からだ・体調
    ['kurushii', 'くるしい', 'くるしい', 'くるしい です', 'pain', 'alert', 7.8],
    ['kayui', 'かゆい', 'かゆい', 'かゆい です', 'pain', 'normal', 7.4],
    ['shibireru', 'しびれる', 'しびれる', 'しびれます', 'pain', 'normal', 5.8],
    ['tsukareta', 'つかれた', 'つかれた', 'つかれました', 'feel_hard', 'normal', 6.8],
    ['nemui', 'ねむい', 'ねむい', 'ねむい です', 'care', 'calm', 6.6],
    ['memai', 'めまい', 'めまい', 'めまい が します', 'pain', 'alert', 5.8],
    ['hakike', 'はきけ', 'はきけ', 'きもちが わるい です', 'pain', 'alert', 6.0],
    ['samuke', 'さむけ', 'さむけ', 'さむけ が します', 'temp', 'alert', 5.5],
    ['seki', 'せき', 'せき', 'せき が でます', 'pain', 'normal', 5.4],
    ['tan', 'たんを とって', 'たんをとって', 'たんを とって ください', 'care', 'alert', 7.4],
    ['muki', 'むきを かえて', 'むきをかえて', 'からだの むきを かえて ください', 'care', 'normal', 7.5],
    ['kusuri', 'くすり', 'くすり', 'くすり を おねがい します', 'object_wear', 'normal', 6.8],
    ['omutsu', 'おむつ', 'おむつ', 'おむつ を みて ください', 'care', 'normal', 6.0],

    // 部位（単体でも、いたい/かゆい の続き2手目でも即出る）
    ['atama', 'あたま', 'あたま', 'あたま です', 'bodypart', 'normal', 7.2],
    ['onaka', 'おなか', 'おなか', 'おなか です', 'bodypart', 'normal', 7.4],
    ['nodo', 'のど', 'のど', 'のど です', 'bodypart', 'normal', 7.0],
    ['senaka', 'せなか', 'せなか', 'せなか です', 'bodypart', 'normal', 7.0],
    ['koshi', 'こし', 'こし', 'こし です', 'bodypart', 'normal', 6.6],
    ['kata', 'かた', 'かた', 'かた です', 'bodypart', 'normal', 6.4],
    ['kubi', 'くび', 'くび', 'くび です', 'bodypart', 'normal', 6.3],
    ['mune', 'むね', 'むね', 'むね です', 'bodypart', 'normal', 6.4],
    ['ashi', 'あし', 'あし', 'あし です', 'bodypart', 'normal', 6.8],
    ['te', 'て', 'て', 'て です', 'bodypart', 'normal', 6.5],
    ['me', 'め', 'め', 'め です', 'bodypart', 'normal', 6.2],
    ['mimi', 'みみ', 'みみ', 'みみ です', 'bodypart', 'normal', 5.8],
    ['ha', 'は', 'は', 'は です', 'bodypart', 'normal', 5.4],
    ['kuchi', 'くち', 'くち', 'くち です', 'bodypart', 'normal', 5.6],

    // のみもの・たべもの
    ['ocha', 'おちゃ', 'おちゃ', 'おちゃ を ください', 'drink', 'normal', 7.6],
    ['coffee', 'コーヒー', 'こーひー', 'コーヒー を のみたい です', 'drink', 'normal', 7.2],
    ['juice', 'ジュース', 'じゅーす', 'ジュース を ください', 'drink', 'normal', 6.4],
    ['oyu', 'おゆ', 'おゆ', 'あたたかい おゆ を ください', 'drink', 'normal', 6.2],
    ['milk', 'ぎゅうにゅう', 'ぎゅうにゅう', 'ぎゅうにゅう を ください', 'drink', 'normal', 5.5],
    ['koori', 'こおり', 'こおり', 'こおり を ください', 'drink', 'normal', 5.4],
    ['gohan', 'ごはん', 'ごはん', 'ごはん に したい です', 'food', 'normal', 7.2],
    ['pan', 'パン', 'ぱん', 'パン を たべたい です', 'food', 'normal', 6.2],
    ['okayu', 'おかゆ', 'おかゆ', 'おかゆ を おねがい します', 'food', 'normal', 5.8],
    ['soup', 'スープ', 'すーぷ', 'スープ を のみたい です', 'food', 'normal', 6.0],
    ['misoshiru', 'みそしる', 'みそしる', 'みそしる が のみたい です', 'food', 'normal', 5.8],
    ['udon', 'うどん', 'うどん', 'うどん が たべたい です', 'food', 'normal', 5.6],
    ['ramen', 'ラーメン', 'らーめん', 'ラーメン が たべたい です', 'food', 'normal', 5.5],
    ['mikan', 'みかん', 'みかん', 'みかん が たべたい です', 'food', 'normal', 6.2],
    ['ringo', 'りんご', 'りんご', 'りんご が たべたい です', 'food', 'normal', 5.8],
    ['banana', 'バナナ', 'ばなな', 'バナナ が たべたい です', 'food', 'normal', 5.6],
    ['ice', 'アイス', 'あいす', 'アイス が たべたい です', 'food', 'normal', 6.1],
    ['purin', 'プリン', 'ぷりん', 'プリン が たべたい です', 'food', 'normal', 5.9],
    ['okashi', 'おかし', 'おかし', 'おかし が たべたい です', 'food', 'normal', 6.0],
    ['tabetai', 'たべたい', 'たべたい', 'なにか たべたい です', 'want', 'normal', 7.0],
    ['nomitai', 'のみたい', 'のみたい', 'なにか のみたい です', 'want', 'normal', 7.1],
    ['oishii', 'おいしい', 'おいしい', 'おいしい です', 'feel_good', 'calm', 7.0],
    ['ippai', 'おなかいっぱい', 'おなかいっぱい', 'おなか いっぱい です', 'care', 'calm', 6.2],

    // へや・身の回り（めがね・カーテン・まくら・テレビ… 2タップ行コードで即登場！）
    ['megane', 'めがね', 'めがね', 'めがね を おねがい します', 'object_wear', 'normal', 8.0],
    ['makura', 'まくら', 'まくら', 'まくら を なおして ください', 'bedding', 'normal', 7.6],
    ['futon', 'ふとん', 'ふとん', 'ふとん を みて ください', 'bedding', 'normal', 7.4],
    ['moufu', 'もうふ', 'もうふ', 'もうふ を おねがい します', 'bedding', 'normal', 6.8],
    ['curtain', 'カーテン', 'かーてん', 'カーテン を おねがい します', 'object_open', 'normal', 7.7],
    ['mado', 'まど', 'まど', 'まど を おねがい します', 'object_open', 'normal', 7.2],
    ['door', 'ドア', 'どあ', 'ドア を おねがい します', 'object_open', 'normal', 7.0],
    ['akari', 'あかり', 'あかり', 'あかり を おねがい します', 'object_power', 'normal', 7.2],
    ['denki', 'でんき', 'でんき', 'でんき を おねがい します', 'object_power', 'normal', 7.3],
    ['aircon', 'エアコン', 'えあこん', 'エアコン を ちょうせい して ください', 'object_power', 'normal', 7.5],
    ['senpuki', 'せんぷうき', 'せんぷうき', 'せんぷうき を おねがい します', 'object_power', 'normal', 6.0],
    ['tv', 'テレビ', 'てれび', 'テレビ を おねがい します', 'object_power', 'normal', 7.8],
    ['remocon', 'リモコン', 'りもこん', 'リモコン を とって ください', 'object_wear', 'normal', 6.8],
    ['channel', 'チャンネル', 'ちゃんねる', 'チャンネル を かえて ください', 'object_power', 'normal', 6.6],
    ['radio', 'ラジオ', 'らじお', 'ラジオ を つけたい です', 'object_power', 'normal', 5.8],
    ['sumaho', 'スマホ', 'すまほ', 'スマホ を とって ください', 'object_wear', 'normal', 7.4],
    ['juuden', 'じゅうでん', 'じゅうでん', 'じゅうでん して ください', 'object_wear', 'normal', 6.6],
    ['tissue', 'ティッシュ', 'てぃっしゅ', 'ティッシュ を ください', 'object_wear', 'normal', 7.5],
    ['taoru', 'タオル', 'たおる', 'タオル を ください', 'object_wear', 'normal', 7.1],
    ['kutsushita', 'くつした', 'くつした', 'くつした を おねがい します', 'object_wear', 'normal', 6.4],
    ['fuku', 'ふく', 'ふく', 'ふく を きがえたい です', 'object_wear', 'normal', 6.2],
    ['pajama', 'パジャマ', 'ぱじゃま', 'パジャマ を おねがい します', 'object_wear', 'normal', 5.9],
    ['uwagi', 'うわぎ', 'うわぎ', 'うわぎ を ください', 'object_wear', 'normal', 5.8],
    ['bed', 'ベッド', 'べっど', 'ベッド の たかさを かえて ください', 'bedding', 'normal', 7.2],
    ['isu', 'いす', 'いす', 'いす に すわりたい です', 'bedding', 'normal', 6.2],
    ['kurumaisu', 'くるまいす', 'くるまいす', 'くるまいす に のりたい です', 'bedding', 'normal', 7.2],
    ['tokei', 'とけい', 'とけい', 'いま なんじ ですか？', 'object_wear', 'normal', 6.5],
    ['kagami', 'かがみ', 'かがみ', 'かがみ を みたいです', 'object_wear', 'normal', 5.7],
    ['mask', 'マスク', 'ますく', 'マスク を ください', 'object_wear', 'normal', 6.2],
    ['hon', 'ほん', 'ほん', 'ほん を よみたい です', 'object_wear', 'normal', 6.3],
    ['ongaku', 'おんがく', 'おんがく', 'おんがく を ききたい です', 'object_power', 'calm', 6.8],
    ['shashin', 'しゃしん', 'しゃしん', 'しゃしん を みたいです', 'object_wear', 'calm', 6.1],
    ['ofuro', 'おふろ', 'おふろ', 'おふろ に はいりたい です', 'care', 'normal', 6.6],
    ['hamigaki', 'はみがき', 'はみがき', 'はみがき を したい です', 'care', 'normal', 6.4],
    ['kao', 'かおを あらう', 'かおをあらう', 'かお を あらいたい です', 'care', 'normal', 5.8],
    ['tsume', 'つめきり', 'つめきり', 'つめ を きって ください', 'object_wear', 'normal', 5.4],

    // 動作・調整・依頼
    ['akete', 'あけて', 'あけて', 'あけて ください', 'action', 'normal', 7.0],
    ['shimete', 'しめて', 'しめて', 'しめて ください', 'action', 'normal', 6.8],
    ['tsukete', 'つけて', 'つけて', 'つけて ください', 'action', 'normal', 6.8],
    ['keshite', 'けして', 'けして', 'けして ください', 'action', 'normal', 6.7],
    ['totte', 'とって', 'とって', 'とって ください', 'action', 'normal', 6.9],
    ['fuite', 'ふいて', 'ふいて', 'ふいて ください', 'action', 'normal', 6.6],
    ['naoshite', 'なおして', 'なおして', 'なおして ください', 'action', 'normal', 6.7],
    ['kaete', 'かえて', 'かえて', 'かえて ください', 'action', 'normal', 6.4],
    ['agete', 'あげて', 'あげて', 'あげて ください', 'action', 'normal', 6.3],
    ['sagete', 'さげて', 'さげて', 'さげて ください', 'action', 'normal', 6.2],
    ['okoshite', 'おこして', 'おこして', 'からだ を おこして ください', 'action', 'normal', 6.6],
    ['nekasete', 'ねかせて', 'ねかせて', 'よこ に なります', 'action', 'normal', 6.4],
    ['matte', 'まって', 'まって', 'すこし まって ください', 'fix', 'normal', 7.1],
    ['yamete', 'やめて', 'やめて', 'やめて ください', 'fix', 'alert', 7.6],
    ['chigau', 'ちがう', 'ちがう', 'ちがいます', 'fix', 'normal', 7.6],
    ['mouichido', 'もういちど', 'もういちど', 'もういちど おねがい します', 'fix', 'normal', 7.2],
    ['motto', 'もっと', 'もっと', 'もっと おねがい します', 'fix', 'normal', 6.9],
    ['sukoshi', 'すこし', 'すこし', 'すこし だけ おねがい します', 'fix', 'normal', 6.6],
    ['yukkuri', 'ゆっくり', 'ゆっくり', 'ゆっくり おねがい します', 'fix', 'calm', 6.6],
    ['atode', 'あとで', 'あとで', 'あとで おねがい します', 'fix', 'calm', 7.0],
    ['wakaranai', 'わからない', 'わからない', 'わかりません', 'fix', 'normal', 7.0],
    ['netai', 'ねたい', 'ねたい', 'やすみたい、ねたい です', 'care', 'calm', 7.4],
    ['yasumitai', 'やすみたい', 'やすみたい', 'すこし やすみたい です', 'care', 'calm', 7.0],
    ['soto', 'そとに いきたい', 'そとにいきたい', 'そと に いきたい です', 'want', 'calm', 6.4],
    ['sanpo', 'さんぽ', 'さんぽ', 'さんぽ に いきたい です', 'want', 'calm', 6.2],

    // きもち・つながり・あいさつ
    ['ureshii', 'うれしい', 'うれしい', 'うれしい です', 'feel_good', 'calm', 7.6],
    ['daisuki', 'だいすき', 'だいすき', 'だいすき です', 'feel_good', 'calm', 7.2],
    ['tanoshii', 'たのしい', 'たのしい', 'たのしい です', 'feel_good', 'calm', 7.0],
    ['tanoshikatta', 'たのしかった', 'たのしかった', 'たのしかった です', 'feel_good', 'calm', 7.1],
    ['anshin', 'あんしん', 'あんしん', 'あんしん しました', 'feel_good', 'calm', 6.4],
    ['samishii', 'さみしい', 'さみしい', 'さみしい です', 'feel_hard', 'alert', 7.4],
    ['kowai', 'こわい', 'こわい', 'こわい です', 'feel_hard', 'alert', 7.3],
    ['iyada', 'いやだ', 'いやだ', 'いや です', 'feel_hard', 'alert', 7.2],
    ['tsurai', 'つらい', 'つらい', 'つらい です', 'feel_hard', 'alert', 7.1],
    ['kanashii', 'かなしい', 'かなしい', 'かなしい です', 'feel_hard', 'alert', 6.5],
    ['gomenne', 'ごめんね', 'ごめんね', 'ごめんね', 'social', 'calm', 7.1],
    ['daijoubu', 'だいじょうぶ', 'だいじょうぶ', 'だいじょうぶ です', 'social', 'calm', 7.6],
    ['sobani', 'そばに いて', 'そばにいて', 'そばに いて ください', 'social', 'calm', 7.4],
    ['hanashi', 'はなしを きいて', 'はなしをきいて', 'はなしを きいて ください', 'social', 'calm', 7.2],
    ['aitai', 'あいたい', 'あいたい', 'あいたい です', 'social', 'calm', 7.0],
    ['ohayou', 'おはよう', 'おはよう', 'おはよう ございます', 'greet', 'calm', 7.3],
    ['konnichiwa', 'こんにちは', 'こんにちは', 'こんにちは', 'greet', 'calm', 7.0],
    ['konbanwa', 'こんばんは', 'こんばんは', 'こんばんは', 'greet', 'calm', 6.4],
    ['oyasumi', 'おやすみ', 'おやすみ', 'おやすみ なさい', 'greet', 'calm', 7.3],
    ['matane', 'またね', 'またね', 'またね', 'greet', 'calm', 7.0],
    ['otsukare', 'おつかれさま', 'おつかれさま', 'おつかれさま です', 'greet', 'calm', 6.8],
    ['okaasan', 'おかあさん', 'おかあさん', 'おかあさん を よんで ください', 'person', 'calm', 6.8],
    ['otousan', 'おとうさん', 'おとうさん', 'おとうさん を よんで ください', 'person', 'calm', 6.7],
    ['kazoku', 'かぞく', 'かぞく', 'かぞく に あいたい です', 'person', 'calm', 6.6],
    ['sensei', 'せんせい', 'せんせい', 'せんせい を よんで ください', 'person', 'calm', 6.8],
    ['kangoshi', 'かんごしさん', 'かんごしさん', 'かんごしさん を よんで ください', 'person', 'calm', 6.5],
    ['helper', 'ヘルパーさん', 'へるぱーさん', 'ヘルパーさん を よんで ください', 'person', 'calm', 6.3]
  ];

  // 2語自動連鎖（選んだ語の slot から「続きの候補」を即座に手前へ展開し、2タップで自然な文を完成！）
  var FOLLOWUPS = {
    pain: [
      { label: 'あたま', combine: function (w) { return 'あたま が ' + w.label + ' です'; } },
      { label: 'おなか', combine: function (w) { return 'おなか が ' + w.label + ' です'; } },
      { label: 'のど', combine: function (w) { return 'のど が ' + w.label + ' です'; } },
      { label: 'せなか', combine: function (w) { return 'せなか が ' + w.label + ' です'; } },
      { label: 'こし・あし', combine: function (w) { return 'こし や あし が ' + w.label + ' です'; } },
      { label: 'とても つよく', combine: function (w) { return 'とても ' + w.label + ' です'; } }
    ],
    bodypart: [
      { label: 'いたい', combine: function (w) { return w.label + ' が いたい です'; } },
      { label: 'かゆい', combine: function (w) { return w.label + ' が かゆい です'; } },
      { label: 'しびれる', combine: function (w) { return w.label + ' が しびれます'; } },
      { label: 'さすって', combine: function (w) { return w.label + ' を さすって ください'; } },
      { label: 'ひやして', combine: function (w) { return w.label + ' を ひやして ください'; } },
      { label: 'あたためて', combine: function (w) { return w.label + ' を あたためて ください'; } }
    ],
    object_open: [
      { label: 'あけて', combine: function (w) { return w.label + ' を あけて ください'; } },
      { label: 'しめて', combine: function (w) { return w.label + ' を しめて ください'; } },
      { label: 'すこし あけて', combine: function (w) { return w.label + ' を すこし あけて ください'; } },
      { label: 'ぜんぶ あけて', combine: function (w) { return w.label + ' を ぜんぶ あけて ください'; } }
    ],
    object_power: [
      { label: 'つけて', combine: function (w) { return w.label + ' を つけて ください'; } },
      { label: 'けして', combine: function (w) { return w.label + ' を けして ください'; } },
      { label: 'おと 大きく', combine: function (w) { return w.label + ' の おと を 大きく して ください'; } },
      { label: 'おと 小さく', combine: function (w) { return w.label + ' の おと を 小さく して ください'; } },
      { label: 'かえて', combine: function (w) { return w.label + ' を かえて ください'; } }
    ],
    object_wear: [
      { label: 'とって', combine: function (w) { return w.label + ' を とって ください'; } },
      { label: 'ふいて', combine: function (w) { return w.label + ' を ふいて ください'; } },
      { label: 'かけて・つけて', combine: function (w) { return w.label + ' を かけて ください'; } },
      { label: 'はずして', combine: function (w) { return w.label + ' を はずして ください'; } },
      { label: 'どこ？', combine: function (w) { return w.label + ' は どこ ですか？'; } }
    ],
    bedding: [
      { label: 'なおして', combine: function (w) { return w.label + ' を なおして ください'; } },
      { label: 'かけて', combine: function (w) { return w.label + ' を かけて ください'; } },
      { label: 'とって', combine: function (w) { return w.label + ' を とって ください'; } },
      { label: 'あげて', combine: function (w) { return w.label + ' を あげて ください'; } },
      { label: 'さげて', combine: function (w) { return w.label + ' を さげて ください'; } }
    ],
    drink: [
      { label: 'つめたい', combine: function (w) { return 'つめたい ' + w.label + ' を ください'; } },
      { label: 'あたたかい', combine: function (w) { return 'あたたかい ' + w.label + ' を ください'; } },
      { label: 'すこし だけ', combine: function (w) { return w.label + ' を すこし ください'; } },
      { label: 'ストローで', combine: function (w) { return w.label + ' を ストロー で のみたい です'; } }
    ],
    food: [
      { label: 'たべたい', combine: function (w) { return w.label + ' を たべたい です'; } },
      { label: 'すこし だけ', combine: function (w) { return w.label + ' を すこし だけ ください'; } },
      { label: 'おいしかった', combine: function (w) { return w.label + ' おいしかった です'; } },
      { label: 'もう だいじょうぶ', combine: function (w) { return w.label + ' は もう だいじょうぶ です'; } }
    ],
    feel_hard: [
      { label: 'とても', combine: function (w) { return 'とても ' + w.label + ' です'; } },
      { label: 'すこし', combine: function (w) { return 'すこし ' + w.label + ' です'; } },
      { label: 'そばに いて', combine: function (w) { return w.label + ' から、そばに いて ください'; } },
      { label: 'はなしを きいて', combine: function (w) { return w.label + ' から、はなしを きいて ください'; } }
    ],
    feel_good: [
      { label: 'とても', combine: function (w) { return 'とても ' + w.label + ' です'; } },
      { label: 'ありがとう', combine: function (w) { return w.label + ' です。ありがとう'; } },
      { label: 'あなたは どう？', combine: function (w) { return w.label + ' です。あなたは どう ですか？'; } }
    ],
    temp: [
      { label: 'とても', combine: function (w) { return 'とても ' + w.label + ' です'; } },
      { label: 'エアコン かえて', combine: function (w) { return w.label + ' から、エアコン を かえて ください'; } },
      { label: 'ふとん かえて', combine: function (w) { return w.label + ' から、ふとん を かえて ください'; } },
      { label: 'まど あけて', combine: function (w) { return w.label + ' から、まど を あけて ください'; } }
    ],
    person: [
      { label: 'よんで', combine: function (w) { return w.label + ' を よんで ください'; } },
      { label: 'ありがとう', combine: function (w) { return w.label + '、ありがとう'; } },
      { label: 'あいたい', combine: function (w) { return w.label + ' に あいたい です'; } },
      { label: 'でんわ したい', combine: function (w) { return w.label + ' に でんわ したい です'; } }
    ]
  };

  function makeEntry(arr) {
    var forms = buildCodeForms(arr[2]);
    return {
      id: arr[0],
      label: arr[1],
      reading: arr[2],
      speak: arr[3],
      slot: arr[4] || 'general',
      tone: arr[5] || 'normal',
      prior: arr[6] || 5.0,
      code: forms.full,
      compact: forms.compact,
      hira: forms.hira,
      compactHira: forms.compactHira,
      custom: false
    };
  }

  function timeBucketOf(hour) {
    var h = typeof hour === 'number' && Number.isFinite(hour) ? hour : new Date().getHours();
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 17) return 'day';
    if (h >= 17 && h < 22) return 'evening';
    return 'night';
  }

  function createEngine(initial) {
    initial = initial || {};
    var baseDict = RAW_DICT.map(makeEntry);
    var customDict = [];
    if (Array.isArray(initial.customWords)) {
      initial.customWords.slice(0, 120).forEach(function (cw) {
        if (!cw || !cw.label) return;
        var label = cleanText(cw.label, 30);
        var reading = cleanText(cw.reading || label, 30);
        if (!label) return;
        var e = makeEntry([cw.id || ('c_' + customDict.length), label, reading, cw.speak || label, 'general', 'calm', 7.5]);
        e.custom = true;
        customDict.push(e);
      });
    }

    var stats = {
      counts: Object.assign({}, (initial.stats && initial.stats.counts) || {}),
      byTime: {
        morning: Object.assign({}, (initial.stats && initial.stats.byTime && initial.stats.byTime.morning) || {}),
        day: Object.assign({}, (initial.stats && initial.stats.byTime && initial.stats.byTime.day) || {}),
        evening: Object.assign({}, (initial.stats && initial.stats.byTime && initial.stats.byTime.evening) || {}),
        night: Object.assign({}, (initial.stats && initial.stats.byTime && initial.stats.byTime.night) || {})
      },
      after: Object.assign({}, (initial.stats && initial.stats.after) || {})
    };

    var tokens = []; // [{ kind: 'row'|'exact', row: 'm', ch?: 'め', label: 'ま'|'め' }]
    var lastWordId = null;
    var activeFollowupWord = null;
    var lastSpoken = null;
    var pendingLearnSnapshot = null;

    function allEntries() {
      return customDict.concat(baseDict);
    }

    function scoreEntry(e, hour, prevId) {
      var bucket = timeBucketOf(hour);
      var cAll = stats.counts[e.id] || 0;
      var cTime = (stats.byTime[bucket] && stats.byTime[bucket][e.id]) || 0;
      var cAfter = (prevId && stats.after[prevId] && stats.after[prevId][e.id]) || 0;
      var timeBoost = (bucket === 'morning' && e.id === 'ohayou') ? 2.5
        : (bucket === 'night' && (e.id === 'oyasumi' || e.id === 'netai')) ? 2.5 : 0;
      return e.prior + cAll * 1.4 + cTime * 2.0 + cAfter * 2.4 + timeBoost;
    }

    // ハイブリッド一致判定：行コード（row）と直接フリック文字（exact）の混在に完全対応
    function matchForm(codeStr, hiraArr, queryTokens) {
      if (queryTokens.length > codeStr.length) return false;
      for (var i = 0; i < queryTokens.length; i++) {
        var qt = queryTokens[i];
        if (qt.kind === 'exact') {
          if (hiraArr[i] !== toHiragana(qt.ch)) return false;
        } else {
          if (codeStr[i] !== qt.row) return false;
        }
      }
      return true;
    }

    function predict(opts) {
      opts = opts || {};
      var hour = opts.hour;
      var limit = opts.limit || 6;
      var list = allEntries();

      if (tokens.length === 0) {
        return list.slice().sort(function (a, b) {
          return scoreEntry(b, hour, lastWordId) - scoreEntry(a, hour, lastWordId);
        }).slice(0, limit);
      }

      var hits = [];
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        var mFull = matchForm(e.code, e.hira, tokens);
        var mComp = !mFull && matchForm(e.compact, e.compactHira, tokens);
        if (!mFull && !mComp) continue;
        var exactLen = (mFull && e.code.length === tokens.length) || (mComp && e.compact.length === tokens.length);
        var s = scoreEntry(e, hour, lastWordId) + (exactLen ? 3.5 : 0) - Math.abs(e.code.length - tokens.length) * 0.22;
        hits.push({ entry: e, score: s });
      }
      hits.sort(function (a, b) { return b.score - a.score; });
      return hits.slice(0, limit).map(function (h) { return h.entry; });
    }

    function pushRow(rowKey) {
      var r = ROWS.find(function (x) { return x.key === rowKey; });
      if (!r) return false;
      activeFollowupWord = null;
      tokens.push({ kind: 'row', row: r.key, label: r.label });
      return true;
    }

    function pushExact(ch) {
      var clean = cleanText(ch, 2);
      if (!clean) return false;
      activeFollowupWord = null;
      var rk = charToRow(clean);
      tokens.push({ kind: 'exact', row: rk, ch: clean, label: clean });
      return true;
    }

    // 末尾の直接入力文字を ゛゜小 へ1タップ循環変換
    function cycleLastModifier() {
      if (!tokens.length) return false;
      var last = tokens[tokens.length - 1];
      if (last.kind !== 'exact') {
        // 行コードだった場合、その行の代表文字（あ段）をexact化して濁点へ
        var r = ROWS.find(function (x) { return x.key === last.row; });
        if (!r || !MOD_CYCLE[r.flicks[0]]) return false;
        var next0 = MOD_CYCLE[r.flicks[0]];
        last.kind = 'exact';
        last.ch = next0;
        last.label = next0;
        return true;
      }
      var next = MOD_CYCLE[last.ch];
      if (!next) return false;
      last.ch = next;
      last.label = next;
      return true;
    }

    function backspace() {
      if (tokens.length) {
        tokens.pop();
        return true;
      }
      if (activeFollowupWord) {
        activeFollowupWord = null;
        return true;
      }
      return false;
    }

    function clearInput() {
      tokens = [];
      activeFollowupWord = null;
    }

    function getExactText() {
      if (!tokens.length) return '';
      var allExact = tokens.every(function (t) { return t.kind === 'exact'; });
      return allExact ? tokens.map(function (t) { return t.ch; }).join('') : '';
    }

    function getBufferDisplay() {
      return tokens.map(function (t) { return t.kind === 'exact' ? t.ch : (t.label + '行'); }).join(' → ');
    }

    function learnWord(wordId, hour) {
      var bucket = timeBucketOf(hour);
      pendingLearnSnapshot = {
        wordId: wordId,
        bucket: bucket,
        prevId: lastWordId,
        prevCount: stats.counts[wordId] || 0,
        prevTimeCount: stats.byTime[bucket][wordId] || 0,
        prevAfterCount: (lastWordId && stats.after[lastWordId] && stats.after[lastWordId][wordId]) || 0
      };
      stats.counts[wordId] = (stats.counts[wordId] || 0) + 1;
      stats.byTime[bucket][wordId] = (stats.byTime[bucket][wordId] || 0) + 1;
      if (lastWordId && lastWordId !== wordId) {
        if (!stats.after[lastWordId]) stats.after[lastWordId] = {};
        stats.after[lastWordId][wordId] = (stats.after[lastWordId][wordId] || 0) + 1;
      }
      lastWordId = wordId;
    }

    // 「ちがう」で直前の学習を完全に取り消す（間違いから絶対学ばない）
    function undoLastLearn() {
      if (!pendingLearnSnapshot) return false;
      var s = pendingLearnSnapshot;
      stats.counts[s.wordId] = s.prevCount;
      stats.byTime[s.bucket][s.wordId] = s.prevTimeCount;
      if (s.prevId && stats.after[s.prevId]) {
        stats.after[s.prevId][s.wordId] = s.prevAfterCount;
      }
      lastWordId = s.prevId;
      pendingLearnSnapshot = null;
      return true;
    }

    function selectWord(wordId, opts) {
      opts = opts || {};
      var entry = allEntries().find(function (e) { return e.id === wordId; });
      if (!entry) return null;
      var steps = tokens.length + 1;
      var traditionalSteps = Math.max(steps, entry.reading.length * 2 + 2);
      learnWord(entry.id, opts.hour);
      tokens = [];
      activeFollowupWord = FOLLOWUPS[entry.slot] ? entry : null;
      lastSpoken = {
        id: entry.id,
        label: entry.label,
        speak: entry.speak,
        tone: entry.tone,
        steps: steps,
        savedSteps: Math.max(0, traditionalSteps - steps),
        hasFollowups: !!activeFollowupWord
      };
      return Object.assign({}, lastSpoken);
    }

    function getFollowups() {
      if (!activeFollowupWord) return [];
      var list = FOLLOWUPS[activeFollowupWord.slot] || [];
      return list.map(function (f, idx) {
        return {
          index: idx,
          label: f.label,
          preview: f.combine(activeFollowupWord)
        };
      });
    }

    function selectFollowup(index) {
      if (!activeFollowupWord) return null;
      var list = FOLLOWUPS[activeFollowupWord.slot] || [];
      var item = list[index];
      if (!item) return null;
      var combined = item.combine(activeFollowupWord);
      var baseSteps = (lastSpoken && lastSpoken.steps) ? lastSpoken.steps : 1;
      var totalSteps = baseSteps + 1;
      var traditionalSteps = Math.max(totalSteps, combined.replace(/\s+/g, '').length * 2 + 2);
      var tone = activeFollowupWord.tone;
      activeFollowupWord = null;
      lastSpoken = {
        id: 'chain_' + Date.now(),
        label: combined,
        speak: combined,
        tone: tone,
        steps: totalSteps,
        savedSteps: Math.max(0, traditionalSteps - totalSteps),
        hasFollowups: false
      };
      return Object.assign({}, lastSpoken);
    }

    // 辞書にない自由語をそのまま発話＋個人辞書へ自動学習（次回から2タップ行コードで出る！）
    function speakCustom(text, opts) {
      opts = opts || {};
      var clean = cleanText(text || getExactText(), 30);
      if (!clean) return null;
      var steps = Math.max(1, tokens.length + 1);
      var existing = allEntries().find(function (e) { return e.label === clean || e.reading === toHiragana(clean); });
      var entry = existing;
      if (!entry) {
        entry = makeEntry(['c_' + Date.now() + '_' + customDict.length, clean, toHiragana(clean), clean, 'general', 'calm', 7.8]);
        entry.custom = true;
        customDict.unshift(entry);
        if (customDict.length > 120) customDict.length = 120;
      }
      learnWord(entry.id, opts.hour);
      tokens = [];
      activeFollowupWord = null;
      lastSpoken = {
        id: entry.id,
        label: clean,
        speak: clean,
        tone: 'calm',
        steps: steps,
        savedSteps: Math.max(0, clean.length * 2 - steps),
        hasFollowups: false,
        learnedCustom: !existing
      };
      return Object.assign({}, lastSpoken);
    }

    function exportAll() {
      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        customWords: customDict.map(function (e) { return { id: e.id, label: e.label, reading: e.reading, speak: e.speak }; }),
        stats: stats
      };
    }

    function importAll(data) {
      if (!data || typeof data !== 'object') return false;
      if (Array.isArray(data.customWords)) {
        customDict = [];
        data.customWords.slice(0, 120).forEach(function (cw) {
          if (!cw || !cw.label) return;
          var label = cleanText(cw.label, 30);
          if (!label) return;
          var e = makeEntry([cw.id || ('c_' + customDict.length), label, cleanText(cw.reading || label, 30), cw.speak || label, 'general', 'calm', 7.5]);
          e.custom = true;
          customDict.push(e);
        });
      }
      if (data.stats && typeof data.stats === 'object') {
        stats = {
          counts: Object.assign({}, data.stats.counts || {}),
          byTime: {
            morning: Object.assign({}, (data.stats.byTime && data.stats.byTime.morning) || {}),
            day: Object.assign({}, (data.stats.byTime && data.stats.byTime.day) || {}),
            evening: Object.assign({}, (data.stats.byTime && data.stats.byTime.evening) || {}),
            night: Object.assign({}, (data.stats.byTime && data.stats.byTime.night) || {})
          },
          after: Object.assign({}, data.stats.after || {})
        };
      }
      return true;
    }

    function clearMemory() {
      customDict = [];
      stats = { counts: {}, byTime: { morning: {}, day: {}, evening: {}, night: {} }, after: {} };
      tokens = [];
      lastWordId = null;
      activeFollowupWord = null;
      lastSpoken = null;
      pendingLearnSnapshot = null;
    }

    return {
      ROWS: ROWS,
      allEntries: allEntries,
      predict: predict,
      pushRow: pushRow,
      pushExact: pushExact,
      cycleLastModifier: cycleLastModifier,
      backspace: backspace,
      clearInput: clearInput,
      getTokens: function () { return tokens.slice(); },
      getExactText: getExactText,
      getBufferDisplay: getBufferDisplay,
      selectWord: selectWord,
      getFollowups: getFollowups,
      selectFollowup: selectFollowup,
      speakCustom: speakCustom,
      undoLastLearn: undoLastLearn,
      getLastSpoken: function () { return lastSpoken ? Object.assign({}, lastSpoken) : null; },
      exportAll: exportAll,
      importAll: importAll,
      clearMemory: clearMemory
    };
  }

  return {
    ROWS: ROWS,
    toHiragana: toHiragana,
    charToRow: charToRow,
    buildCodeForms: buildCodeForms,
    createEngine: createEngine
  };
}));
