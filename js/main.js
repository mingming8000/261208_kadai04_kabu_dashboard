// =========================================================
// 株ダッシュボード（メモ帳アプリ課題・localStorage + JSON）
// =========================================================

// ---------- 定数 ----------
const STORAGE_KEY = "kabuDash_stocks"; // 銘柄の配列を保存するキー
const SELECTED_KEY = "kabuDash_selected"; // 最後に選んだ銘柄コード

// 東証33業種（並びは証券コード協議会の業種コード順）
const SECTORS = [
  "水産・農林業", "鉱業", "建設業", "食料品", "繊維製品", "パルプ・紙", "化学",
  "医薬品", "石油・石炭製品", "ゴム製品", "ガラス・土石製品", "鉄鋼", "非鉄金属",
  "金属製品", "機械", "電気機器", "輸送用機器", "精密機器", "その他製品",
  "電気・ガス業", "陸運業", "海運業", "空運業", "倉庫・運輸関連業", "情報・通信業",
  "卸売業", "小売業", "銀行業", "証券、商品先物取引業", "保険業", "その他金融業",
  "不動産業", "サービス業"
];

// 外部リンク（7203 で実際に開いて確認済みの URL の形）
const LINKS = [
  { name: "株探", url: (c) => `https://kabutan.jp/stock/?code=${c}` },
  { name: "株探ニュース", url: (c) => `https://kabutan.jp/stock/news?code=${c}` },
  { name: "四季報", url: (c) => `https://shikiho.toyokeizai.net/stocks/${c}` },
  { name: "日経", url: (c) => `https://www.nikkei.com/nkd/company/?scode=${c}` },
  { name: "Yahoo!", url: (c) => `https://finance.yahoo.co.jp/quote/${c}.T` },
  { name: "信用残の推移", url: (c) => `https://finance.yahoo.co.jp/quote/${c}.T/history?styl=margin` },
  { name: "IRBANK 信用", url: (c) => `https://irbank.net/${c}/margin` },
  { name: "バフェット・コード", url: (c) => `https://www.buffett-code.com/company/${c}/` }
];

// 「サンプルを入れてみる」用のデータ（数値は画面確認用のサンプル）
const SAMPLE_STOCKS = [
  { code: "7203", name: "トヨタ自動車", sector33: "輸送用機器", price: 3501, eps: 357, bps: 3212, marginBuy: 5200000, marginSell: 1800000 },
  { code: "6758", name: "ソニーグループ", sector33: "電気機器", price: 3800, eps: 190, bps: 1350, marginBuy: 4100000, marginSell: 2600000 },
  { code: "8306", name: "三菱UFJフィナンシャル・グループ", sector33: "銀行業", price: 2100, eps: 165, bps: 1600, marginBuy: 9800000, marginSell: 1200000 }
];

// ---------- データ（配列） ----------
let stocks = loadStocks(); // 銘柄の配列
let selectedCode = localStorage.getItem(SELECTED_KEY) || (stocks[0] && stocks[0].code) || null;
let editingCode = null; // フォームで編集中の銘柄コード（新規なら null）
let perChart = null; // Chart.js のグラフ

// ---------- 保存と読込（JSON） ----------
function loadStocks() {
  try {
    const json = localStorage.getItem(STORAGE_KEY);
    const data = JSON.parse(json); // 文字 → 配列に戻す
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return []; // 壊れていたら空から始める
  }
}

function saveStocks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stocks)); // 配列 → 文字にして保存
}

// ---------- 小さな道具（関数） ----------
// HTML に入れる前に < > などを無害な文字に置き換える
function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// 日時を「2026/12/07 14:05」の形にする
function formatDate(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 数字を 3,501 のようにカンマ区切りにする（空なら「—」）
function formatNum(n, digits = 0) {
  if (n === null || n === undefined || n === "" || !isFinite(n)) return "—";
  return Number(n).toLocaleString("ja-JP", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// 指標の計算（割れない・意味がないときは null）
function calcPer(s) { return s.price > 0 && s.eps > 0 ? s.price / s.eps : null; }
function calcPbr(s) { return s.price > 0 && s.bps > 0 ? s.price / s.bps : null; }
function calcMarginRatio(s) { return s.marginBuy > 0 && s.marginSell > 0 ? s.marginBuy / s.marginSell : null; }

// 数字の入力欄の値を数値に（空なら null）
function numOrNull(value) {
  return value === "" ? null : Number(value);
}

function findStock(code) {
  return stocks.find((s) => s.code === code);
}

// ---------- ① ウォッチリスト ----------
function renderList() {
  const word = $("#search").val().trim().toLowerCase();
  let html = "";
  for (let i = 0; i < stocks.length; i++) {
    const s = stocks[i];
    if (word && !(s.code.toLowerCase().includes(word) || s.name.toLowerCase().includes(word))) continue;
    const per = calcPer(s);
    html += `
      <li class="stock-item ${s.code === selectedCode ? "is-active" : ""}" data-code="${escapeHtml(s.code)}">
        <span class="star ${s.favorite ? "on" : ""}">★</span>
        <span class="stock-code">${escapeHtml(s.code)}</span>
        <span class="stock-name">${escapeHtml(s.name)}</span>
        <span class="stock-per">${per ? "PER " + formatNum(per, 1) : ""}</span>
        <span class="stock-count">💬 ${s.comments.length}</span>
      </li>`;
  }
  $("#stockList").html(html);
  // 検索欄で絞り込んでいるときは、何件中何件かと「解除」ボタンを出す
  const shown = $("#stockList .stock-item").length;
  $("#stockCount").html(word && shown < stocks.length
    ? `${shown} / ${stocks.length} 銘柄（絞り込み中） <button class="link-btn js-clear-search" type="button">解除</button>`
    : `${stocks.length} 銘柄`);
  $("#emptyList").toggle(stocks.length === 0);
}

// ---------- ② 銘柄の詳細カード ----------
function renderDetail() {
  const s = findStock(selectedCode);
  if (!s) {
    $("#detail").html(`<p class="empty">左のリストから銘柄を選ぶか、「＋ 銘柄を追加」で登録してください。</p>`);
    return;
  }
  const per = calcPer(s);
  const pbr = calcPbr(s);
  const ratio = calcMarginRatio(s);
  // 自動で取れたデータ（live.js）があるか
  const live = liveCache[s.code];
  const bars = live && live.bars && live.bars.ok ? live.bars.data : [];
  const isAuto = bars.length > 0;
  const change = dayChange(bars);

  // 外部リンク
  let links = "";
  for (const l of LINKS) {
    links += `<a class="ext-link" href="${l.url(encodeURIComponent(s.code))}" target="_blank" rel="noopener">${l.name} ↗</a>`;
  }

  // 自分のコメント（新しい順）
  const comments = [...s.comments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  let commentHtml = "";
  for (const c of comments) {
    const edited = c.updatedAt ? `<span class="edited">（${formatDate(c.updatedAt)} 編集）</span>` : "";
    commentHtml += `
      <li class="comment" id="comment-${c.id}" data-id="${c.id}">
        <div class="comment-meta">
          <time datetime="${c.createdAt}">${formatDate(c.createdAt)}</time>${edited}
          <span class="comment-actions">
            <button class="link-btn js-edit-comment" type="button">編集</button>
            <button class="link-btn danger js-delete-comment" type="button">削除</button>
          </span>
        </div>
        <p class="comment-text">${escapeHtml(c.text)}</p>
      </li>`;
  }
  if (!commentHtml) commentHtml = `<li class="empty small">まだコメントはありません。気づいたことを残しておきましょう。</li>`;

  // ニュースメモ（新しい順）
  const news = [...s.news].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  let newsHtml = "";
  for (const n of news) {
    newsHtml += `
      <li class="news" data-id="${n.id}">
        <a href="${escapeHtml(n.url)}" target="_blank" rel="noopener">${escapeHtml(n.title)}</a>
        <span class="muted">${formatDate(n.createdAt)}</span>
        <button class="link-btn danger js-delete-news" type="button" aria-label="削除">×</button>
      </li>`;
  }
  if (!newsHtml) newsHtml = `<li class="empty small">記事の見出しと URL を貼って残せます。</li>`;

  $("#detail").html(`
    <div class="detail-head">
      <div>
        <p class="detail-sub">
          <span class="chip">${escapeHtml(s.code)}</span>
          <span class="chip chip-sector">${escapeHtml(s.sector33 || "業種未設定")}</span>
          ${s.market ? `<span class="chip">${escapeHtml(s.market)}</span>` : ""}
          ${s.scale ? `<span class="chip">${escapeHtml(s.scale)}</span>` : ""}
          ${isAuto ? '<span class="chip chip-auto">自動取得 J-Quants</span>' : ""}
          ${!isAuto && s.price == null ? '<span class="chip chip-sample">「数値を更新」から株価などを入力</span>' : ""}
          ${!isAuto && s.sample ? '<span class="chip chip-sample">サンプル値</span>' : ""}
        </p>
        <h2 class="detail-name">${escapeHtml(s.name)}</h2>
      </div>
      <div class="detail-buttons">
        <button class="icon-btn js-fav ${s.favorite ? "on" : ""}" type="button" title="お気に入り">★</button>
        <button class="btn btn-ghost js-edit-stock" type="button">数値を更新</button>
        <button class="btn btn-ghost danger js-delete-stock" type="button">削除</button>
      </div>
    </div>

    <div class="metrics">
      <div class="metric metric-price">
        <span class="metric-label">株価</span>
        <span class="metric-value">${formatNum(s.price)}<small>円</small></span>
        ${change ? `<span class="metric-foot ${change.diff > 0 ? "up" : change.diff < 0 ? "down" : ""}">前日比 ${change.diff >= 0 ? "+" : ""}${formatNum(change.diff, 1)}円（${change.pct >= 0 ? "+" : ""}${formatNum(change.pct, 2)}%）</span>` : ""}
      </div>
      <div class="metric">
        <span class="metric-label">PER<small>株価÷EPS</small></span>
        <span class="metric-value">${formatNum(per, 1)}<small>倍</small></span>
        <span class="metric-foot">EPS ${formatNum(s.eps, 1)}円${isAuto ? "（会社予想）" : ""}</span>
      </div>
      <div class="metric">
        <span class="metric-label">PBR<small>株価÷BPS</small></span>
        <span class="metric-value">${formatNum(pbr, 2)}<small>倍</small></span>
        <span class="metric-foot">BPS ${formatNum(s.bps)}円</span>
      </div>
      <div class="metric">
        <span class="metric-label">信用倍率<small>買い残÷売り残</small></span>
        <span class="metric-value">${formatNum(ratio, 2)}<small>倍</small></span>
        <span class="metric-foot">買 ${formatNum(s.marginBuy)} ／ 売 ${formatNum(s.marginSell)}</span>
      </div>
    </div>
    ${marginBar(s)}
    <p class="updated muted">${isAuto ? "株価の日付" : "数値の更新"}：${s.updatedAt ? (isAuto ? formatDate(s.updatedAt).slice(0, 10) : formatDate(s.updatedAt)) : "—"}</p>

    <div id="live" class="live"></div>

    <h3 class="links-title">もっと詳しく見る（外部サイト）</h3>
    <div class="links">${links}</div>

    <div class="detail-cols">
      <div class="col">
        <h3>自分のメモ（コメント）</h3>
        <form class="comment-form js-comment-form">
          <textarea class="js-comment-input" rows="3" placeholder="例：決算後の信用買い残の増え方を確認する" required></textarea>
          <button class="btn btn-primary" type="submit">コメントする</button>
        </form>
        <ul class="comments">${commentHtml}</ul>
      </div>
      <div class="col">
        <h3>ニュースメモ</h3>
        <form class="news-form js-news-form">
          <input class="js-news-title" placeholder="記事の見出し" required>
          <input class="js-news-url" type="url" placeholder="https://…" required>
          <button class="btn btn-ghost" type="submit">追加</button>
        </form>
        <ul class="news-list">${newsHtml}</ul>
      </div>
    </div>
  `);
  renderLive(s.code); // 株価チャート・業績・信用残・適時開示（live.js）
}

// 信用買い残・売り残の割合を横棒で表示
function marginBar(s) {
  if (!(s.marginBuy > 0) || !(s.marginSell > 0)) return "";
  const buyPct = (s.marginBuy / (s.marginBuy + s.marginSell)) * 100;
  return `
    <div class="margin-bar" title="信用買い残と売り残の割合">
      <span class="buy" style="width:${buyPct.toFixed(1)}%">買い残 ${buyPct.toFixed(0)}%</span>
      <span class="sell" style="width:${(100 - buyPct).toFixed(1)}%">売り残 ${(100 - buyPct).toFixed(0)}%</span>
    </div>`;
}

// ---------- ④ 最近のコメント（全銘柄） ----------
function renderTimeline() {
  const all = [];
  for (const s of stocks) {
    for (const c of s.comments) {
      all.push({ code: s.code, name: s.name, comment: c });
    }
  }
  // 指数のメモも一緒に並べる
  for (const id in indexNotes) {
    for (const c of indexNotes[id]) {
      all.push({ indexId: id, name: indexName(id), comment: c });
    }
  }
  all.sort((a, b) => b.comment.createdAt.localeCompare(a.comment.createdAt));

  let html = "";
  for (const item of all.slice(0, 10)) {
    const label = item.indexId ? `<span class="tl-kind">指数</span>${escapeHtml(item.name)}` : `${escapeHtml(item.code)} ${escapeHtml(item.name)}`;
    html += `
      <li class="tl-item" ${item.indexId ? `data-index="${item.indexId}"` : `data-code="${escapeHtml(item.code)}"`} data-id="${item.comment.id}">
        <time>${formatDate(item.comment.createdAt)}</time>
        <span class="tl-name">${label}</span>
        <p>${escapeHtml(item.comment.text)}</p>
      </li>`;
  }
  $("#timeline").html(html || `<li class="empty small">コメントを書くと、ここに新しい順で並びます。</li>`);
}

// ---------- ⑥ 33業種ヒートマップ（$.getJSON） ----------
function loadHeatmap() {
  // server.js から本物の騰落が取れていれば、それを使う
  if (market && market.sectors && market.sectors.ok) {
    const live = market.sectors.data;
    const rows = [...live.items].sort((a, b) => (b.change ?? -99) - (a.change ?? -99));
    let html = "";
    for (const row of rows) {
      const mine = stocks.some((s) => s.sector33 === row.name);
      const v = row.change;
      html += `
        <div class="tile ${mine ? "is-mine" : ""}" style="${v == null ? "background: rgba(255,255,255,0.04);" : tileColor(v)}">
          <span class="tile-name">${escapeHtml(row.name)}</span>
          <span class="tile-value">${v == null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`}</span>
        </div>`;
    }
    $("#heatmapDate").text(`${live.date}（前日比・上昇率順）`);
    $("#heatmap").html(html);
    $("#heatmapNote").html(`<span class="chip chip-auto">自動取得 J-Quants</span> 東証業種別指数の終値から計算しています。 <a href="https://kabutan.jp/warning/?mode=9_1" target="_blank" rel="noopener">株探の業種別ランキング</a>`);
    return;
  }
  $.getJSON("data/sector33.json")
    .done(function (data) {
      $("#heatmapDate").text(data.date);
      let html = "";
      for (const row of data.sectors) {
        const mine = stocks.some((s) => s.sector33 === row.name); // 登録銘柄の業種か
        html += `
          <div class="tile ${mine ? "is-mine" : ""}" style="${tileColor(row.change)}" title="${escapeHtml(row.name)} ${row.change > 0 ? "+" : ""}${row.change}%">
            <span class="tile-name">${escapeHtml(row.name)}</span>
            <span class="tile-value">${row.change > 0 ? "+" : ""}${row.change.toFixed(2)}%</span>
          </div>`;
      }
      $("#heatmap").html(html);
    })
    .fail(function () {
      $("#heatmap").html(`<p class="empty small">data/sector33.json を読めませんでした。Live Server などで開いてください（ファイルを直接開くと getJSON は動きません）。</p>`);
    });
}

// 騰落率から色を決める（上げ＝赤、下げ＝青。大きいほど濃い）
function tileColor(change) {
  const strength = Math.min(Math.abs(change) / 3, 1); // ±3% で一番濃い
  const alpha = 0.15 + strength * 0.75;
  const rgb = change >= 0 ? "255, 77, 94" : "61, 139, 255";
  return `background: rgba(${rgb}, ${alpha.toFixed(2)});`;
}

// ---------- ⑦ PER比較グラフ（Chart.js） ----------
function renderChart() {
  const rows = stocks.filter((s) => calcPer(s) !== null);
  const labels = rows.map((s) => `${s.code} ${s.name.slice(0, 6)}`);
  const values = rows.map((s) => Number(calcPer(s).toFixed(1)));
  const colors = rows.map((s) => (s.code === selectedCode ? "#f5c542" : "rgba(160, 170, 200, 0.55)"));

  if (typeof Chart === "undefined") return; // ライブラリが読めないとき
  if (perChart) perChart.destroy();
  perChart = new Chart($("#perChart")[0], {
    type: "bar",
    data: { labels, datasets: [{ label: "PER（倍）", data: values, backgroundColor: colors, borderRadius: 6 }] },
    options: {
      indexAxis: "y",
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: "#8a93a6" }, grid: { color: "rgba(255,255,255,0.06)" } },
        y: { ticks: { color: "#d7dbe6" }, grid: { display: false } }
      }
    }
  });
}

// 全部まとめて描き直す
function renderAll() {
  renderIndices();
  renderList();
  renderDetail();
  renderTimeline();
  renderChart();
  loadHeatmap();
}

// ---------- 銘柄の登録フォーム ----------
function openForm(code) {
  editingCode = code || null;
  const s = code ? findStock(code) : {};
  $("#formTitle").text(code ? "数値を更新" : "銘柄を追加");
  $("#fCode").val(s.code || "").prop("readonly", !!code);
  $("#fName").val(s.name || "");
  $("#fSector").val(s.sector33 || "");
  $("#fPrice").val(s.price ?? "");
  $("#fEps").val(s.eps ?? "");
  $("#fBps").val(s.bps ?? "");
  $("#fBuy").val(s.marginBuy ?? "");
  $("#fSell").val(s.marginSell ?? "");
  $("#stockDialog")[0].showModal();
}

$("#stockForm").on("submit", function (e) {
  e.preventDefault();
  const code = $("#fCode").val().trim().toUpperCase();
  const values = {
    name: $("#fName").val().trim(),
    sector33: $("#fSector").val(),
    price: numOrNull($("#fPrice").val()),
    eps: numOrNull($("#fEps").val()),
    bps: numOrNull($("#fBps").val()),
    marginBuy: numOrNull($("#fBuy").val()),
    marginSell: numOrNull($("#fSell").val()),
    updatedAt: new Date().toISOString(),
    sample: false
  };

  const existing = findStock(code);
  if (existing && editingCode !== code) {
    alert(`${code} はもう登録されています。「数値を更新」から直してください。`);
    return;
  }
  if (existing) {
    Object.assign(existing, values); // 上書き（コメントやニュースはそのまま）
  } else {
    stocks.push({ code, ...values, favorite: false, comments: [], news: [] });
  }
  selectedCode = code;
  localStorage.setItem(SELECTED_KEY, code);
  saveStocks();
  $("#stockDialog")[0].close();
  renderAll();
});

// ---------- ⓪ 代表指数 ----------
const INDEX_KEY = "kabuDash_indices";

// 表示する指数と、確認用のリンク（どれも実際に開いて確認済み）
const INDICES = [
  { id: "nk225", name: "日経平均", unit: "円", digits: 2, links: [
    { name: "株探", url: "https://kabutan.jp/stock/?code=0000" },
    { name: "日経", url: "https://indexes.nikkei.co.jp/nkave/index/profile?idx=nk225" },
    { name: "Yahoo!", url: "https://finance.yahoo.co.jp/quote/998407.O" } ] },
  { id: "topix", name: "TOPIX", unit: "pt", digits: 2, links: [
    { name: "株探", url: "https://kabutan.jp/stock/?code=0010" },
    { name: "JPX", url: "https://www.jpx.co.jp/markets/indices/topix/index.html" },
    { name: "Yahoo!", url: "https://finance.yahoo.co.jp/quote/998405.T" } ] },
  { id: "growth250", name: "グロース250", unit: "pt", digits: 2, links: [
    { name: "株探", url: "https://kabutan.jp/stock/?code=0012" } ] },
  { id: "dji", name: "NYダウ", unit: "ドル", digits: 2, links: [
    { name: "Yahoo!", url: "https://finance.yahoo.co.jp/quote/%5EDJI" } ] },
  { id: "spx", name: "S&P500", unit: "pt", digits: 2, links: [
    { name: "Yahoo!", url: "https://finance.yahoo.co.jp/quote/%5EGSPC" } ] },
  { id: "usdjpy", name: "ドル円", unit: "円", digits: 2, links: [
    { name: "株探", url: "https://kabutan.jp/stock/?code=0950" },
    { name: "Yahoo!", url: "https://finance.yahoo.co.jp/quote/USDJPY=FX" } ] }
];

// 「サンプルを入れてみる」用（画面確認用のサンプル値）
const SAMPLE_INDICES = {
  nk225: [49500, 49820, 49610, 50120, 50380], topix: [3350, 3362, 3348, 3381, 3394],
  growth250: [760, 752, 748, 755, 749], dji: [47100, 47350, 47020, 47480, 47610],
  spx: [6750, 6790, 6760, 6820, 6845], usdjpy: [155.2, 155.8, 156.1, 155.6, 156.3]
};

let indices = loadIndices(); // { nk225: { value, change, updatedAt, sample, history: [{at, value}] }, ... }
let editingIndex = null;

function loadIndices() {
  try {
    const data = JSON.parse(localStorage.getItem(INDEX_KEY));
    return data && typeof data === "object" ? data : {};
  } catch (e) {
    return {};
  }
}

function saveIndices() {
  localStorage.setItem(INDEX_KEY, JSON.stringify(indices));
}

// 記録した値の推移を小さな線グラフ（SVG）にする
function sparkline(history) {
  if (!history || history.length < 2) return "";
  const values = history.slice(-30).map((h) => h.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const w = 160, h = 40;
  let points = "";
  for (let i = 0; i < values.length; i++) {
    const x = (i / (values.length - 1)) * w;
    const y = max === min ? h / 2 : h - ((values[i] - min) / (max - min)) * (h - 4) - 2;
    points += `${x.toFixed(1)},${y.toFixed(1)} `;
  }
  const up = values[values.length - 1] >= values[0];
  return `<svg class="spark ${up ? "up" : "down"}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${points.trim()}" /></svg>`;
}

// 値のある指数はカード（1段の細い帯）に、まだ記録していない指数は見出しの横の小さなボタンにする
// server.js から取れた指数（TOPIX など）を、手入力と同じ形に直す
function autoIndexRecords() {
  const out = {};
  const list = market && market.indices ? market.indices : [];
  for (const ix of list) {
    const last = ix.data[ix.data.length - 1];
    const prev = ix.data[ix.data.length - 2];
    out[ix.id] = {
      name: ix.name,
      value: last.close,
      change: Number((last.close - prev.close).toFixed(2)),
      updatedAt: new Date(`${last.date}T15:30:00+09:00`).toISOString(),
      auto: true,
      history: ix.data.slice(-60).map((t) => ({ at: t.date, value: t.close }))
    };
  }
  return out;
}

// 並べる順番：日経平均（手入力）→ 自動で取れた指数 → 残りの手入力
function indexCards() {
  const auto = autoIndexRecords();
  const cards = [{ def: INDICES[0], d: indices[INDICES[0].id] }];
  for (const id in auto) {
    const def = INDICES.find((x) => x.id === id) || { id, name: auto[id].name, unit: "pt", digits: 2, links: [] };
    cards.push({ def, d: auto[id] });
  }
  for (const def of INDICES.slice(1)) {
    if (!auto[def.id]) cards.push({ def, d: indices[def.id] });
  }
  return cards;
}

function renderIndices() {
  let html = "";
  let pills = "";
  for (const { def, d } of indexCards()) {
    const memoCount = (indexNotes[def.id] || []).length;
    if (!d || d.value == null) {
      pills += `<button class="pill js-index-input" type="button" data-id="${def.id}">＋${def.name}</button>`;
      continue;
    }
    const change = d.change;
    const prev = change != null ? d.value - change : null;
    const pct = change != null && prev ? (change / prev) * 100 : null;
    const cls = change > 0 ? "up" : change < 0 ? "down" : "";
    const sign = change > 0 ? "+" : "";
    const link = def.links[0];
    html += `
      <div class="idx" data-id="${def.id}" title="${def.name}　${formatDate(d.updatedAt)}${d.auto ? "（J-Quants から自動）" : " 記録"}">
        <div class="idx-head">
          ${link ? `<a class="idx-name" href="${link.url}" target="_blank" rel="noopener">${def.name}</a>` : `<span class="idx-name">${def.name}</span>`}
          ${d.auto ? '<span class="dot-auto" aria-label="自動"></span>' : ""}
          ${d.sample ? '<span class="chip chip-sample">サンプル</span>' : ""}
          <button class="memo-btn js-index-memo ${memoCount ? "has" : ""}" type="button" data-id="${def.id}" data-name="${def.name}" title="${def.name}のメモ">📝${memoCount || ""}</button>
          ${d.auto ? "" : `<button class="link-btn js-index-input" type="button" data-id="${def.id}">入力</button>`}
        </div>
        <div class="idx-row">
          <div>
            <div class="idx-value">${formatNum(d.value, def.digits)}</div>
            <div class="idx-change ${cls}">${change != null ? `${sign}${formatNum(change, def.digits)}（${sign}${formatNum(pct, 2)}%）` : "前日比 —"}</div>
          </div>
          ${sparkline(d.history)}
        </div>
      </div>`;
  }
  $("#indexPills").html(pills ? `<span class="muted">記録する：</span>${pills}` : "");
  $("#indices").html(html || `<p class="empty small">右上のボタンから、日経平均などの値を記録できます。記録するたびに推移の線がのびます。</p>`);
}

$(".card-indices").on("click", ".js-index-input", function () {
  editingIndex = $(this).data("id");
  const def = INDICES.find((x) => x.id === editingIndex);
  const d = indices[editingIndex] || {};
  $("#indexTitle").text(`${def.name} を記録`);
  $("#iValue").val(d.value ?? "");
  $("#iChange").val(d.change ?? "");
  $("#iLinks").html(def.links.map((l) => `<a href="${l.url}" target="_blank" rel="noopener">${l.name}</a>`).join("・"));
  $("#indexDialog")[0].showModal();
});

$("#indexForm").on("submit", function (e) {
  e.preventDefault();
  const value = Number($("#iValue").val());
  const change = numOrNull($("#iChange").val());
  const now = new Date().toISOString();
  const old = indices[editingIndex] || { history: [] };
  // サンプルの履歴は、自分の記録を始めたら消す
  const history = old.sample ? [] : old.history || [];
  history.push({ at: now, value: value });
  indices[editingIndex] = { value, change, updatedAt: now, sample: false, history: history.slice(-60) };
  saveIndices();
  $("#indexDialog")[0].close();
  renderIndices();
});

$("#cancelIndex").on("click", () => $("#indexDialog")[0].close());

// ---------- 指数ごとのメモ（書いた日時つき） ----------
const INDEX_NOTES_KEY = "kabuDash_indexNotes"; // { nk225: [{ id, text, createdAt, updatedAt }], ... }
let indexNotes = loadIndexNotes();
let memoIndexId = null;

function loadIndexNotes() {
  try {
    const data = JSON.parse(localStorage.getItem(INDEX_NOTES_KEY));
    return data && typeof data === "object" ? data : {};
  } catch (e) {
    return {};
  }
}

function saveIndexNotes() {
  localStorage.setItem(INDEX_NOTES_KEY, JSON.stringify(indexNotes));
}

function indexName(id) {
  const card = indexCards().find((c) => c.def.id === id);
  return card ? card.def.name : id;
}

function openIndexMemo(id) {
  memoIndexId = id;
  $("#memoTitle").text(`${indexName(id)} のメモ`);
  $("#memoInput").val("");
  renderIndexMemos();
  $("#memoDialog")[0].showModal();
}

function renderIndexMemos() {
  const notes = [...(indexNotes[memoIndexId] || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  let html = "";
  for (const c of notes) {
    const edited = c.updatedAt ? `<span class="edited">（${formatDate(c.updatedAt)} 編集）</span>` : "";
    html += `
      <li class="comment" data-id="${c.id}">
        <div class="comment-meta">
          <time>${formatDate(c.createdAt)}</time>${edited}
          <span class="comment-actions">
            <button class="link-btn js-edit-memo" type="button">編集</button>
            <button class="link-btn danger js-delete-memo" type="button">削除</button>
          </span>
        </div>
        <p class="comment-text">${escapeHtml(c.text)}</p>
      </li>`;
  }
  $("#memoList").html(html || `<li class="empty small">まだメモはありません。相場の見立てや、気づいたことを残しておきましょう。</li>`);
}

$(".card-indices").on("click", ".js-index-memo", function () {
  openIndexMemo($(this).data("id"));
});

$("#memoForm").on("submit", function (e) {
  e.preventDefault();
  const text = $("#memoInput").val().trim();
  if (!text) return;
  const now = new Date();
  indexNotes[memoIndexId] = indexNotes[memoIndexId] || [];
  indexNotes[memoIndexId].push({ id: now.getTime(), text, createdAt: now.toISOString(), updatedAt: null });
  saveIndexNotes();
  $("#memoInput").val("");
  renderIndexMemos();
  renderIndices();
  renderTimeline();
});

$("#memoList").on("click", ".js-edit-memo", function () {
  const id = Number($(this).closest(".comment").data("id"));
  const c = indexNotes[memoIndexId].find((x) => x.id === id);
  const text = prompt("メモを編集", c.text);
  if (text === null || text.trim() === "" || text.trim() === c.text) return;
  c.text = text.trim();
  c.updatedAt = new Date().toISOString();
  saveIndexNotes();
  renderIndexMemos();
  renderTimeline();
});

$("#memoList").on("click", ".js-delete-memo", function () {
  if (!confirm("このメモを削除しますか？")) return;
  const id = Number($(this).closest(".comment").data("id"));
  indexNotes[memoIndexId] = indexNotes[memoIndexId].filter((x) => x.id !== id);
  saveIndexNotes();
  renderIndexMemos();
  renderIndices();
  renderTimeline();
});

$("#closeMemo").on("click", () => $("#memoDialog")[0].close());

// ---------- 銘柄を探して追加（JPX の上場銘柄一覧） ----------
let master = null; // 上場銘柄の配列（はじめて開いたときに読み込む）

// 検索しやすい形にそろえる：全角→半角、ひらがな→カタカナ、小文字
function normalize(text) {
  return String(text)
    .normalize("NFKC")
    .replace(/[ぁ-ゖ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60))
    .toLowerCase();
}

// セレクトボックスに選択肢を入れる（重複なし）
function fillSelect(selector, values, label) {
  const unique = [...new Set(values.filter((v) => v))];
  let html = `<option value="">${label}</option>`;
  for (const v of unique) html += `<option>${escapeHtml(v)}</option>`;
  $(selector).html(html);
}

function openSearch() {
  $("#searchDialog")[0].showModal();
  $("#sKeyword").trigger("focus");
  if (master) { renderResults(); return; }

  $("#sInfo").text("銘柄一覧を読み込み中…");
  $.getJSON("data/stocks_jpx.json")
    .done(function (data) {
      // [code, name, market, sector33, sector17, scale] の配列 → オブジェクトの配列に
      master = data.items.map((r) => ({
        code: r[0], name: r[1], market: r[2], sector33: r[3], sector17: r[4], scale: r[5],
        key: normalize(r[0] + " " + r[1])
      }));
      $("#sDate").text(data.date);
      fillSelect("#sMarket", master.map((m) => m.market), "すべての市場");
      fillSelect("#sSector33", SECTORS, "すべての33業種");
      fillSelect("#sSector17", master.map((m) => m.sector17).sort(), "すべての17業種");
      fillSelect("#sScale", ["TOPIX Core30", "TOPIX Large70", "TOPIX Mid400", "TOPIX Small 1", "TOPIX Small 2"], "すべての規模");
      renderResults();
    })
    .fail(function () {
      $("#sInfo").text("data/stocks_jpx.json を読めませんでした。Live Server などで開いてください。");
    });
}

function renderResults() {
  const word = normalize($("#sKeyword").val().trim());
  const market = $("#sMarket").val();
  const s33 = $("#sSector33").val();
  const s17 = $("#sSector17").val();
  const scale = $("#sScale").val();

  if (!word && !market && !s33 && !s17 && !scale) {
    $("#sInfo").text(`${master.length.toLocaleString()} 銘柄から検索できます。社名・コードを入れるか、条件を選んでください。`);
    $("#sResults").html("");
    return;
  }

  const hits = master.filter((m) =>
    (!word || m.key.includes(word)) &&
    (!market || m.market === market) &&
    (!s33 || m.sector33 === s33) &&
    (!s17 || m.sector17 === s17) &&
    (!scale || m.scale === scale)
  );

  const LIMIT = 100;
  $("#sInfo").text(hits.length > LIMIT ? `${hits.length} 件見つかりました（先頭 ${LIMIT} 件を表示。条件を足すと絞り込めます）` : `${hits.length} 件見つかりました`);

  let html = "";
  for (const m of hits.slice(0, LIMIT)) {
    const added = !!findStock(m.code);
    html += `
      <li class="result" data-code="${escapeHtml(m.code)}">
        <span class="stock-code">${escapeHtml(m.code)}</span>
        <span class="result-name">${escapeHtml(m.name)}</span>
        <span class="result-tags">
          <span class="chip">${escapeHtml(m.market)}</span>
          ${m.sector33 ? `<span class="chip chip-sector">${escapeHtml(m.sector33)}</span>` : ""}
          ${m.scale ? `<span class="chip">${escapeHtml(m.scale.replace("TOPIX ", ""))}</span>` : ""}
        </span>
        <button class="btn ${added ? "btn-ghost" : "btn-primary"} js-add-result" type="button" ${added ? "disabled" : ""}>${added ? "追加済み" : "追加"}</button>
      </li>`;
  }
  $("#sResults").html(html);
}

// 検索結果から追加（数値は空。あとで「数値を更新」から入れる）
$("#sResults").on("click", ".js-add-result", function () {
  const code = String($(this).closest(".result").data("code"));
  const m = master.find((x) => x.code === code);
  if (!m || findStock(code)) return;
  stocks.push({
    code: m.code, name: m.name, sector33: m.sector33, market: m.market, scale: m.scale,
    price: null, eps: null, bps: null, marginBuy: null, marginSell: null,
    favorite: false, sample: false, updatedAt: null, comments: [], news: []
  });
  selectedCode = code;
  localStorage.setItem(SELECTED_KEY, code);
  saveStocks();
  $(this).text("追加済み").removeClass("btn-primary").addClass("btn-ghost").prop("disabled", true);
  renderAll();
});

$("#sKeyword").on("input", renderResults);
$("#sMarket, #sSector33, #sSector17, #sScale").on("change", renderResults);
$("#closeSearch").on("click", () => $("#searchDialog")[0].close());
$("#openManual").on("click", function () {
  $("#searchDialog")[0].close();
  openForm();
});

// ---------- イベント ----------
$("#openForm").on("click", () => openSearch());
$("#cancelForm").on("click", () => $("#stockDialog")[0].close());
$("#search").on("input", renderList);
$("#stockCount").on("click", ".js-clear-search", function () {
  $("#search").val("");
  renderList();
});

// サンプルを入れる
$("#loadSample").on("click", function () {
  const now = new Date().toISOString();
  stocks = SAMPLE_STOCKS.map((s) => ({ ...s, favorite: false, sample: true, updatedAt: now, comments: [], news: [] }));
  selectedCode = stocks[0].code;
  saveStocks();
  // 代表指数のサンプル（5日分の推移）
  for (const id in SAMPLE_INDICES) {
    const values = SAMPLE_INDICES[id];
    const history = values.map((v, i) => ({ at: new Date(Date.now() - (values.length - 1 - i) * 86400000).toISOString(), value: v }));
    const last = values[values.length - 1];
    indices[id] = { value: last, change: Number((last - values[values.length - 2]).toFixed(2)), updatedAt: now, sample: true, history };
  }
  saveIndices();
  renderAll();
});

// 銘柄を選ぶ
$("#stockList").on("click", ".stock-item", function () {
  selectedCode = String($(this).data("code"));
  localStorage.setItem(SELECTED_KEY, selectedCode);
  renderList();
  renderDetail();
  renderChart();
});

// 最近のコメントから、その銘柄のコメントへ移動
$("#timeline").on("click", ".tl-item", function () {
  // 指数のメモなら、その指数のメモ画面を開く
  if ($(this).data("index")) {
    openIndexMemo($(this).data("index"));
    return;
  }
  selectedCode = String($(this).data("code"));
  localStorage.setItem(SELECTED_KEY, selectedCode);
  renderList();
  renderDetail();
  renderChart();
  const target = document.getElementById(`comment-${$(this).data("id")}`);
  if (target) {
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    $(target).addClass("flash");
    setTimeout(() => $(target).removeClass("flash"), 1600);
  }
});

// お気に入り
$("#detail").on("click", ".js-fav", function () {
  const s = findStock(selectedCode);
  s.favorite = !s.favorite;
  saveStocks();
  renderList();
  renderDetail();
});

// 数値を更新
$("#detail").on("click", ".js-edit-stock", () => openForm(selectedCode));

// 銘柄を削除
$("#detail").on("click", ".js-delete-stock", function () {
  const s = findStock(selectedCode);
  if (!confirm(`${s.code} ${s.name} を削除しますか？コメントとニュースメモも消えます。`)) return;
  stocks = stocks.filter((x) => x.code !== s.code);
  selectedCode = stocks[0] ? stocks[0].code : null;
  localStorage.setItem(SELECTED_KEY, selectedCode || "");
  saveStocks();
  renderAll();
});

// コメントする（書いた日時を残す）
$("#detail").on("submit", ".js-comment-form", function (e) {
  e.preventDefault();
  const text = $(this).find(".js-comment-input").val().trim();
  if (!text) return;
  const now = new Date();
  findStock(selectedCode).comments.push({
    id: now.getTime(), // 書いた時刻のミリ秒を ID にする
    text: text,
    createdAt: now.toISOString(),
    updatedAt: null
  });
  saveStocks();
  renderList();
  renderDetail();
  renderTimeline();
});

// コメントを編集（直した日時も残す）
$("#detail").on("click", ".js-edit-comment", function () {
  const id = Number($(this).closest(".comment").data("id"));
  const c = findStock(selectedCode).comments.find((x) => x.id === id);
  const text = prompt("コメントを編集", c.text);
  if (text === null || text.trim() === "" || text.trim() === c.text) return;
  c.text = text.trim();
  c.updatedAt = new Date().toISOString();
  saveStocks();
  renderDetail();
  renderTimeline();
});

// コメントを削除
$("#detail").on("click", ".js-delete-comment", function () {
  if (!confirm("このコメントを削除しますか？")) return;
  const id = Number($(this).closest(".comment").data("id"));
  const s = findStock(selectedCode);
  s.comments = s.comments.filter((x) => x.id !== id);
  saveStocks();
  renderList();
  renderDetail();
  renderTimeline();
});

// ニュースメモを追加
$("#detail").on("submit", ".js-news-form", function (e) {
  e.preventDefault();
  const title = $(this).find(".js-news-title").val().trim();
  const url = $(this).find(".js-news-url").val().trim();
  if (!/^https?:\/\//.test(url)) {
    alert("URL は http:// か https:// で始めてください。");
    return;
  }
  const now = new Date();
  findStock(selectedCode).news.push({ id: now.getTime(), title, url, createdAt: now.toISOString() });
  saveStocks();
  renderDetail();
});

// ニュースメモを削除
$("#detail").on("click", ".js-delete-news", function () {
  const id = Number($(this).closest(".news").data("id"));
  const s = findStock(selectedCode);
  s.news = s.news.filter((x) => x.id !== id);
  saveStocks();
  renderDetail();
});

// カードにマウスを乗せると、マウスの位置に光が付いてくる（Linear 風）
$(document).on("mousemove", ".glow", function (e) {
  const rect = this.getBoundingClientRect();
  this.style.setProperty("--mx", `${e.clientX - rect.left}px`);
  this.style.setProperty("--my", `${e.clientY - rect.top}px`);
});

// ---------- はじめに ----------
let options = `<option value="">選んでください</option>`;
for (const name of SECTORS) options += `<option>${name}</option>`;
$("#fSector").html(options);
renderAll();
loadMarket(); // TOPIX などの指数と 33業種（live.js）
