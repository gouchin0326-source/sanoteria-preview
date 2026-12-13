# Facewing Japan　日本を飛ぶ

[47都道府県を飛ぶ](https://gouchin0326-source.github.io/sanoteria-preview/facewing-japan/)　／　[京都から](https://gouchin0326-source.github.io/sanoteria-preview/facewing-japan/?lang=ja&free=26)　／　[鳥取から](https://gouchin0326-source.github.io/sanoteria-preview/facewing-japan/?lang=ja&free=31)

日本の風景を凝縮した低空飛行の試作版。出発地はランダム。近隣の県に向かって自動で移動します。舞台を切り替えながら旅をする構成で、飛行経路や縮尺は架空です。測量や道案内には使えません。

- 上部の県名から行き先、地図、見どころを選択。音符で音楽と風の音をオンにできます。
- 指、傾き、カメラから操縦方法を選択。許可が必要な機能は選んだ時だけ起動します。
- 右上のお土産はタップで拡大。顔操縦では正面で調整し、両眉を大きく上げて約0.24秒保つと開きます。眉を戻して再度上げると閉じます。
- 拡大したお土産を左右にドラッグすると回転します。キーボードでは画像にフォーカスして左右キーで回転、Escで閉じます。「もう一品」で同じ県の別の品も見られます。
- 県名を開くと、飛行設定で発見帳、山名や観光ガイドを確認できます。

[単体HTML](index.html) にモデル、地形、音源生成処理を収録。WebGL対応ブラウザが必要です。カメラ映像は端末内だけで処理し、録画や送信を行いません。マイクは使いません。発見帳や表示設定はブラウザに保存されます。サイトの配信にはGitHub Pagesを使用しています。

## 使用データ

- 国土地理院の[標高タイル](https://maps.gsi.go.jp/development/ichiran.html#dem)と[地名情報](https://github.com/gsi-cyberjapan/experimental_anno)を加工。地形を再標本化し、稜線を抽出。地形の起伏や海岸線、地物の位置・大きさを演出用に変更しています。[利用規約](https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html)
- [Sentinel-2 cloudless](https://cloudless.eox.at/) by [EOX IT Services GmbH](https://eox.at/). Contains modified Copernicus Sentinel data 2016. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 衛星画像を切り出し、回転・再標本化・減色・圧縮して地表色に使用しています。
- 色調変換に [Krzysztof Narkowicz の ACES Filmic Tone Mapping Curve](https://knarkowicz.wordpress.com/2016/01/06/aces-filmic-tone-mapping-curve/) の係数をCC0で使用。
- 特産品94品は形と素材を数式で描画。観察に使った商品写真の転載はありません。47曲と環境音は端末上で合成します。
