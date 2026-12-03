# NEON PRISM MACH — Google Play 市場投入ハンドオフ資料

## 1. コンセプト（超音速 × 空間パズルアトラクション）
`NEON SKY STREAM` の **WebGL2 92ステップ系 HDR レイマーチング＆マルチパス・ガウシアンブルーム** のスピード感に、直感3秒で理解できる **「3連カラーチェーン＋巨大シャッターゲート＋瞬き共鳴シフト」** を融合した空間型アトラクション基盤です。

- **4空間ワールド（60秒ライドで15秒ごとにシームレス展開）**
  1. `⚡ シアン渓谷・マッハ回廊`（鏡面リバー＋ネオン地層脈）
  2. `🌌 オーロラ雲海・ハイパードライブ`（発光雲海＋3Dオーロラカーテン）
  3. `🌇 紅鏡の夕焼け海峡`（黄金・紅のサンセット＋鏡面海）
  4. `❄️ 氷晶オービタル・トンネル`（ファセット氷晶渓谷＋プリズム光柱）
- **空間パズル・コア**
  - **わずかな顔の傾き / タッチスライド**：左・中・右の3レーンへ磁気アシスト滑空。
  - **同色3連鎖（MACH CHAIN BLAST）**：音速衝撃波リング歪み＋マッハ急加速（最大 Mach 4.8）＋和音爆発＋スコア倍率アップ。
  - **巨大カラーロック・ゲート（GATE SHATTER）**：ドック同色（または OVERDRIVE 中）で突破すると巨大ゲートが大粉砕。
  - **共鳴シフト（RESONANCE WAVE）**：瞬き／笑顔／画面タップで前方クリスタル群を自分のドック色（空なら虹ワイルド）へ強制変換。

## 2. ハイブリッド顔エンジン契約（Claude Code / Codex 接続口）
- `core/face_hybrid.js`（全ジャンル共通コア）を搭載済み。
- Android APK 側でローカル完結 MediaPipe WASM を `window.NeonLocalMediaPipeAdapter` として注入すると自動で **52ブレンドシェイプモード (`HYBRID · MP52`)** に切り替わります。
- 未注入・非対応時は通信ゼロの 10軸マイクロ顔筋数式エンジン (`FACE · MICRO10`) → カメラ拒否時はタッチ操作 (`TOUCH`) へ無停止自動フォールバックします。

## 3. Android APK / AAB 化（PR #45 `WebViewAssetLoader` 方式）
- 外部通信ゼロ（`connect-src 'none'`）、`INTERNET` 権限不要、`CAMERA` 権限のみ任意要求。
- 生体情報・カメラ画像の保存ゼロ（`localStorage` にはスコア・感度・解放オーラのみ保存）。
- `visibilitychange` / `pagehide` でカメラトラックと Web Audio を即時停止。

## 4. 検証コマンド
```bash
node samples/neon-mach-puzzle/test_neon_mach_puzzle.cjs
node samples/neon-mach-puzzle/build_catalog.cjs --check
```
