# NEON SANCTUARY CORE — 5ジャンル「聖域の黄金パターン」ライブラリ

**1つの共通聖域コア（`sanctuary_core.js`・約 7 KB）＋ 5 ジャンルの世界観シェーダー（各 1.5〜4.5 KB）＝ 合計わずか ~26 KB** で、全ジャンルの最高峰 WebGL2 HDR 土台を「絶対に汚れない Read-Only 聖域」として提供するライブラリです。

## 8本の神経契約（Layer 1 Uniforms）
すべての Layer 2 アプリ（ゲーム・パズル・癒やし・TASUKE 等）は、聖域ファイルを 1 行も編集せず、以下の 8 つの数値だけを渡します：
- `lookX, lookY`（視線・顔傾き・指1本 `-1..+1`）
- `boost`（加速・集中 `0..1`）
- `warmth`（ほほえみ・温もり `0..1`）
- `phase`（時間帯・季節サイクル `0..4`）
- `pulse`（衝撃波・開花・タップ波紋 `0..1`）
- `depth`（奥行きダイブ・接近 `0..1`）
- `time`（秒）

## 5ジャンルの聖域
1. `worlds/sky.js`（**SKY / 飛翔の聖域**）：フライト・超音速パズル・絶景旅
2. `worlds/mirror.js`（**MIRROR / 鏡の聖域**）：MIRAIA・1分間癒やし・ことば星海
3. `worlds/arena.js`（**ARENA / 箱庭空間の聖域**）：限られた空間の自由飛行・空中ハンド魔法・音ゲー
4. `worlds/tabletop.js`（**TABLETOP / 結晶盤面の聖域**）：3Dパズル・ビー玉迷宮・ボードゲーム
5. `worlds/calm.js`（**CALM / 静寂の聖域**）：TASUKE・アクセシビリティ・読書・おやすみ

## 検証
```bash
node samples/sanctuary-core/test_sanctuary.cjs
node samples/sanctuary-core/build_catalog.cjs --check
```
