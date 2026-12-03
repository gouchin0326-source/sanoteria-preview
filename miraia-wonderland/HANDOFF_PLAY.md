# MIRAIA: 不思議の鏡 — Flagship Google Play App Foundation Handoff

Gemini (Neon) が `MIRAIA（仮称）アプリ基本設計書 v2.0` と人間中心設計（HCD）に基づき構築した、**1分間ハンズフリー体験「現代の不思議の鏡」**のフラッグシップ土台です。

## 1. 設計の核（Claude Code / Codex での調整時も守るべき原則）

- **動画を見るようにスマホを持つだけで反応**：`core/face_muscle.js` がAIモデル0・128×80輝度のみで、数ミリの頭動き `(dx, dy, dz, roll)` と顔筋 `(smile, browUp, frown, jawOpen, blinkL/R, winkL/R)` を照明不変で探知。生カメラ映像は画面に一切出さず「鏡の魔法」を保つ。
- **操作を強制しない・こころをほっこりさせる1分体験**：スコア・ゲームオーバー・失敗音はゼロ。なにもしなくても心地よく、ふっと笑ったりまばたきすると世界がやさしく花開く。
- **邪魔をしない人間中心UI**：体験中は上端3pxの光のラインと極小の `?` のみ。カメラON時はタッチ用ボタンも隠して完全ハンズフリー。カメラOFF時は指先なぞり＋控えめな3感情ボタンで同等の体験を提供。

## 2. ディレクトリ構成

```text
samples/miraia-wonderland/
├── index.html                  # 厳格CSP / 鏡の入り口・3秒対面・極小ワールドUI・標本瓶＆図鑑・Playプライバシー
├── style.css                   # 絵本調ダーク鏡デザイン・邪魔しないウィスパーUI・Safe-Area対応
├── core/
│   ├── face_muscle.js          # AIモデル0・照明不変10軸マイクロ表情＆顔筋エンジン（将来MediaPipe差し替え口と同一出力）
│   ├── fps_scaler.js           # 実機60fps維持 動的DPRスケーラー（0.65x〜2.0x）
│   ├── wonder_audio.js         # ルピの可愛いチャープ擬似ボイス・水琴・ハープ・標本瓶「チャリン」音
│   ├── memory_jar.js           # 訪問記憶・発見図鑑・光のしずく標本瓶・ルピの小物5種（生体情報0・1タップ初期化）
│   └── lupi_guide.js           # 白ウサギ案内役「ルピ」60fpsプロシージャル描画（耳スプリング物理＆表情共鳴）
├── worlds/
│   └── wonder_worlds.js        # 1ワールド＝プラグイン構造（初期5ワールド内蔵・20ワールドへそのまま量産可能）
├── ui/
│   └── app.js                  # 入り口→自動ゼロ点3秒対面→うさぎ穴ワープ→60秒ワールド→Before/After帰還ループ
├── test_miraia_wonderland.cjs  # 10軸顔筋・陰性対照・5ワールド60秒・標本瓶・Play準拠 自動試験
└── build_catalog.cjs           # ランタイム全9ファイルの SHA-256 カタログ生成・検証
```

## 3. Claude Code / Codex への拡張ポイント

1. **ワールド量産（5種 → 20種）**
   - `worlds/wonder_worlds.js` の `WORLDS` 配列と `render()` / `onGentleGesture()` に新ワールドを追加するだけで図鑑・標本瓶・ルピの会話が自動連動。
2. **Phase 2: MediaPipe 52ブレンドシェイプ差し替え（任意）**
   - `core/face_muscle.js` の出力オブジェクト `{ dx, dy, dz, roll, smile, browUp, frown, jawOpen, blinkL, blinkR, eyesClosed, blinkPulse, winkL, winkR, warmth, calm, wonder }` と同じ形を返すアダプタを差し込むだけで、ルピも全ワールドも1行も変えずに超精密52ブレンドシェイプへ昇格可能（超軽量モードとの自動フォールバックも容易）。
3. **Capacitor Android APK 化（Google Play提出）**
   - そのまま `webDir` に配置可能。`CAMERA` 権限＋`camera.front android:required="false"` を付与し、WebView の `onPermissionRequest` で `RESOURCE_VIDEO_CAPTURE` を許可。

## 統一空間インプット土台（PR #52 `NEON PRISM MACH` と完全共通契約）
- `core/control_profiles.js`, `core/face_hybrid.js`, `core/hand_hybrid.js`, `core/spatial_input.js` を同梱済み。
- **Claude Code ネイティブ注入フック**：
  - `window.NeonLocalMediaPipeAdapter`（ローカル MediaPipe Face 52表情 → 自動昇格）
  - `window.NeonLocalHandAdapter`（ローカル MediaPipe Hands 21関節 → 顔滑空＋グー溜め/パー開花/押し出し/指くるくるを同時連動）
  - `window.NeonNativeHaptics`（Android ネイティブ振動）
- **カメラなし通常操作**：ドラッグ旋回・タップまばたき・長押しほほえみ開花・フリックウィンク・2本指ピンチ接近・下部ワンタップ感情ボタンで100%完結動作。
