# NEON PRISM MACH — 3AI協働（Neon × Claude Code × Codex）市場投入ハンドオフ資料

## 1. アーキテクチャ概要（WebGL2 HDR × 統一空間インプット土台）
本サンプルは **WebGL2 HDR 4空間レイマーチング＋音速衝撃波コンポジット** と、全ジャンルへそのまま横展開できる **統一空間インプット・ハブ（`core/spatial_input.js`）** を備えた Google Play 市場投入の基準土台です。

```
[4入力モダリティ]                         [統一出力 60fps]               [WebGL2 空間ゲーム]
  📷 顔   (core/face_hybrid.js)  ──┐                                 ┌─ NEON PRISM MACH
  ✋ 手   (core/hand_hybrid.js)  ──┼─► core/spatial_input.js ────────┼─ MIRAIA 不思議の鏡
  👆 指   (Rich Touch + Flick)   ──┤   { steerX/Y/Z, roll, swipeX/Y, └─ NEON MIRROR MARBLE
  📱 傾き (Gyro Tilt)            ──┘     pinch, actionPulse, holdCharge, expression }
                 ▲
                 └─ core/control_profiles.js（Codex 数値チューニング専用データ層）
```

---

## 2. 3AIの強み分担＆そのまま使える接続契約

### A. Neon（実装済み土台）
- **WebGL2 4空間レイマーチング＆HDRブルーム＆音速衝撃波**（`gl/mach_shader.js`, `gl/mach_renderer.js`・自動解像度スケール `0.46〜0.86`）
- **空間パズル・コア**（`game/puzzle_engine.js`）：同色3連鎖 `MACH CHAIN BLAST`、巨大ゲート大粉砕 `GATE SHATTER`、瞬き/タップ `RESONANCE SHIFT`、フリック/空中スワイプ `360° SONIC BARREL ROLL`、2本指ピンチ/長押し `HYPER-WARP FOV`
- **統一空間インプット・ハブ**（`core/spatial_input.js`, `core/hand_hybrid.js`, `core/face_hybrid.js`, `core/control_profiles.js`）

### B. Claude Code 向け接続口（Android APK / AAB・ネイティブ統合）
PR #45（`android/sky-stream-lite`）の `WebViewAssetLoader`（`INTERNET` 権限ゼロ・完全オフライン）でラップする際、以下の3つのグローバルフックを注入するだけで全機能がネイティブ最高精度へ自動昇格します（未注入時は自動で0モデル／Webフォールバック）：

1. **`window.NeonLocalMediaPipeAdapter`**（ローカル MediaPipe Face 52ブレンドシェイプ）
   - `lock(frameObj)`, `detect(videoEl, tMs) -> { pose: { yaw, pitch, dz, roll }, blendshapes: { eyeBlinkLeft, eyeBlinkRight, mouthSmileLeft, ... } }`
2. **`window.NeonLocalHandAdapter`**（ローカル MediaPipe Hands 21関節）
   - `detect(videoEl, tMs) -> { x, y, z, palmSpan, roll, pinch, openness, tipX, tipY, twoHandSpan, confidence }`
   - ※ `core/hand_hybrid.js` 側で自動的に **18fps 間引き解析 → 60fps スプリング補間**＋以下を統一イベント化：
     - `depthZ`（`palmSpan` 基準キャリブレーションによるカメラ相対距離 `-1..+1`）
     - `charge` / `burstPulse`（グー溜め → パー解放の爆発パルス）
     - `pushPulse`（手前からカメラ方向への素早い押し出し）
     - `spinDelta` / `spinDir`（人差し指先 `tipX/tipY` のくるくる回転角＆方向）
     - `palmStop`（パー静止0.4秒で時間スロー／空間静止）
     - `swipeX` / `swipeY`（上下左右スワイプ）、`pinch`（つまみ）、`twoHandSpan`（両手広げ）
3. **`window.NeonNativeHaptics`**（Android `Vibrator` / `VibrationEffect`）
   - `trigger(kind)`（`kind`: `'prism' | 'chain' | 'shatter' | 'resonance' | 'roll'`）

### C. Codex 向けチューニング＆量産領域（映像コード非接触）
- **`core/control_profiles.js`**: `face / hand / touch / gyro` ごとの `deadzone`, `expo`, `gainX/Y`, `smoothHz`, `throttleFps`, `swipeVelThresh`, `flickMinPx` を純粋データで分離済み。自動テストを回しながら感度カーブや誤爆防止閾値を安全に最適化可能。
- **`game/puzzle_engine.js`**: パズル波フォーメーション（現在8種）の拡張、難易度カーブ、60秒ライドのスコアバランス・自動クリア検証の拡充。

---

## 3. Google Play コンプライアンス＆検証コマンド
- **完全オフライン**：`connect-src 'none'`、`INTERNET` 権限不要、外部CDN・外部音声ゼロ。
- **生体情報保存ゼロ**：カメラ映像（顔・手）は非表示メモリ解析のみで保存・送信ゼロ。`visibilitychange` / `pagehide` で即時停止。
- **非医療エンターテインメント開示**をアプリ内プライバシー画面へ明記済み。

```bash
node samples/neon-mach-puzzle/test_neon_mach_puzzle.cjs
node samples/neon-mach-puzzle/build_catalog.cjs --check
```
