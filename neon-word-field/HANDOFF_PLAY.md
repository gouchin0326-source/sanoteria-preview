# NEON WORD FIELD — やわらかな3Dことば空間（Google Play リリース土台）

## 1. コンセプト（自由創作 × やわらか空間 × 日常サポート × 誤爆ゼロ）
平面グリッドを捨て、**WebGL2 HDR 鏡面星海**の中で **最大6方向の大きな光オーブ（角度60°）** から言葉を紡ぐ、アクセシビリティ最優先の3Dワードフィールド基盤です。

- **2モード1タップ切替**
  - `✨ 星海（自由創作・きもち紡ぎ）`：やわらかな桜×星海空間で、詩的・感情表現を連想オートブルームで自由に紡ぐ。
  - `💬 つたえる（日常・サポート）`：落ち着いた月光ラグーン空間で、体調・お願い・返事・きもちを2〜3手で素早く伝える。
- **読み上げ誤爆を「構造的にゼロ」にする設計**
  - オーブ選択は**下書き光帯へ静かに積むだけ（自動読み上げ100%禁止）**。
  - 普通の瞬き（0.1〜0.25秒）は100%無視し、顔カメラ決定は**滞留リング充填（0.6〜1.25秒／OFF選択可）または意図的な長閉じ（0.62秒以上）**のみ。
  - 伝えるアクションは下部に分離：`👁 相手に見せる`（特大表示＋**180°対面反転**＋1タップ即隠す）と `🔊 声でよむ`（明示操作時のみ発声）。
- **アクセシビリティ完備（♿ みやすさ・操作設定）**
  - 文字サイズ3段階（標準／大きめ／特大）、高コントラスト表示、滞留速度4段階、パンくず＋「← もどる」、キーボード（1〜6 / Esc / Backspace / Enter）完全対応。
- **統一空間インプット土台（PR #50 / #52 と完全共通）**
  - `core/spatial_input.js` / `core/face_hybrid.js` / `core/hand_hybrid.js` / `core/control_profiles.js` を搭載。Claude Code の Android APK 化時に `window.NeonLocalMediaPipeAdapter` / `window.NeonLocalHandAdapter` / `window.NeonNativeHaptics` をそのまま接続可能。

## 2. 検証コマンド
```bash
node samples/neon-word-field/test_neon_word_field.cjs
node samples/neon-word-field/build_catalog.cjs --check
```
