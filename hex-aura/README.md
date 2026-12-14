# HEX AURA — Web 本体（Freeze Zone）

360°ゴールドバーグ多面体 `FREQ=4`（150個の六角宝石枠＋12個の五角形星核＝162セル）を、タッチ・HB（顔＋距離ダイブ＋タッチ同時）・手・顔・傾きの5入力で回して合体進化→遠近ダイブ＆極軸共鳴で解放する完全オフライン Web アプリ本体です。

## 構成

| ファイル | 役割 |
|---|---|
| `index.html` | 厳格 CSP (`connect-src 'none'`) 付きの画面骨格（日本語／英語切替・プライバシー表示内蔵・HB入力ボタン） |
| `styles.css` | 外部 CDN ゼロの独自スタイル（360×640dp 対応・最小 44〜48px タッチ領域・内側ダイブ強調） |
| `engine/math3d.js` | クォータニオン回転・ゴールドバーグ多面体 `FREQ=4`（150六角＋12五角・対蹠点ペア） |
| `engine/stages.js` | 宝石カラーパレット＋全8惑星のステージ定義・ライティング設定（`validateStage` / `registerStage` 拡張口） |
| `engine/game.js` | ゲーム本体（`stages.js` 駆動・滑らかな球面スライド物理・遠近ダイブ表裏貫通＆裏コア CRIT ×2・指先磁力・Lv3/★4 極軸共鳴・最大×8コンボ・最大4波ドミノ連鎖・SUPERパー） |
| `render/renderer.js` | WebGL2 優先（WebGL1/Canvas2D 自動フォールバック）二重オーロラ・ダイブワープ・爆発ブルームシェーダー＋3D軌道星屑＋3D押し出し結晶描画（60fps 動的品質調整） |
| `audio/synth.js` | Web Audio API 合成音（8惑星別4スケール・ダイブワープ・シールド反射・極軸共鳴・外部音源ゼロ・裏回し時即停止） |
| `input/input_hub.js` | 差し替え可能なオフライン入力ハブ（標準 `InputFrame` 契約・`registerProvider` 拡張口・適応平滑化・NaN 防火壁・異常時自動フォールバック） |
| `input/vision_core.js` | 純メモリ 96×72 ローカル視覚核（YCbCr＋正規化 RGB 二重判定・暗所/逆光/電球色の適応露光補正・顔/手同時分離・`reset()` 即時ゼロ消去） |
| `input/sensors.js` | `InputHub`＋`VisionCore` 上の組込プロバイダ（HB 顔回転＋距離ダイブ＋副手パー同時対応・手・顔・傾き・信頼度出力） |
| `main.js` | UI・1:1ダイレクト回転＋離脱フリック・ピンチ／ホイールダイブ・カメラ事前同意・信頼度ドット・ライフサイクル即停止 |
| `build_catalog.cjs` / `catalog.json` | ランタイム全ファイルの SHA-256 目録（Android ビルド時に照合） |

## 検証コマンド

```bash
node apps/hex-aura/web/build_catalog.cjs --check
```
