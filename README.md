# 株ダッシュボード（JavaScript版）

Next.js版（`../next-app/`）でできるようになったことを、**HTML ＋ jQuery ＋ Node.js（フレームワークなし）** に戻して作ったものです。
画面は HTML版と同じ jQuery で書き、データは講義で習った `$.getJSON` で受け取ります。

- 公開ページ：https://mingming8000.github.io/261208_kadai04_kabu_dashboard/
- リポジトリ：https://github.com/mingming8000/261208_kadai04_kabu_dashboard

## 動かし方
```bash
cd js-app
node server.js        # http://localhost:5600 で開く（止めるのは Ctrl + C）
```
- `npm install` はいりません（Node.js の標準の機能だけで動きます）
- J-Quants の API キーは `js-app/.env`（`.env.example` をコピーして作る）に `JQUANTS_API_KEY=…` と書きます。
  `.env` がなければ、Next.js版の `next-app/.env.local` を読みます
- `.env` は `.gitignore` に入っているので GitHub に上がりません。キーは server.js の中だけで使い、ブラウザには出ません
- `index.html` をそのまま開いたとき（Live Server・GitHub Pages など）は、自動取得はせず、手入力とサンプルの表示で使えます

## 公開版（GitHub Pages）について
GitHub Pages ではサーバー（server.js）が動かないので、公開版は **自動取得なし** で動きます。
銘柄の検索と追加・手入力の数値・PER/PBR/信用倍率・メモ（銘柄ごと・指数ごと）・サンプル表示・33業種（サンプル値）・外部リンクが使えます。
J-Quants のデータは他の人に見せられない決まりなので、自動取得は自分のパソコンで `node server.js` を動かしたときだけ使います。

## なぜサーバー（server.js）が必要か
J-Quants の API は、ブラウザの JavaScript から直接は呼べません（キーを送る前の確認の通信＝プリフライトに 403 が返るため。2026/12/08 に確認）。
また、キーをブラウザに置くと誰でも見られてしまいます。そこで、小さなサーバーがキーを持って J-Quants を呼び、画面には結果だけを渡します。

| server.js の入口 | 返すもの |
|---|---|
| `/api/stock/7203` | 株価（日足・約1年）、業績（EPS・BPS・会社予想）、信用残の推移、適時開示（TDnet） |
| `/api/market` | TOPIX・東証プライム・グロース250・TOPIX Core30・東証スタンダード・東証REIT、33業種の騰落 |

同じデータは10分間覚えておき、回数の上限にかかりにくくしています。

## 画面でできること
- HTML版と同じ：銘柄の検索と追加、PER・PBR・信用倍率、自分のメモ（コメント）、ニュースメモ、PER比較、33業種、外部リンク
- 自動取得：株価チャート（Chart.js。25日・75日移動平均、3か月／6か月／1年）、業績、信用残のグラフ、適時開示
- **指数ごとのメモ**：代表指数のカードの 📝 から、指数ごとにメモを書ける（書いた日時つき・編集・削除）。
  「最近のコメント」に銘柄のコメントと一緒に並び、クリックするとそのメモが開く（保存キー `kabuDash_indexNotes`）

## ファイル
| ファイル | 役割 |
|---|---|
| `server.js` | ファイルを配る＋ `/api` で J-Quants・TDnet のデータを返す |
| `index.html` / `css/style.css` | 画面と見た目 |
| `js/main.js` | 保存・読込・表示・メモ（HTML版をもとに追加） |
| `js/live.js` | `/api` からの受け取りと、チャート・業績・信用残・適時開示の表示 |
| `data/` | 33業種のサンプル、JPX 上場銘柄一覧 |

※ データの見方を整理するための個人用ツールです。売買の判断をすすめるものではありません。
※ J-Quants のデータは他の人に見せられない決まりです。公開するときはキーを設定しません。
