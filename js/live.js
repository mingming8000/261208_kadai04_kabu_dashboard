// =========================================================
// 自動で取ってくるデータ（server.js の /api から $.getJSON で受け取る）
//   ・銘柄：株価チャート・業績・信用残・適時開示
//   ・市場：TOPIX などの指数、33業種の騰落
// server.js を動かしていないとき（ファイルを直接開いた・GitHub Pages など）は、
// 取れなかったことを表示して、手入力とサンプルの表示のまま使える
// =========================================================

const liveCache = {}; // { "7203": 取ってきたデータ } … 同じ銘柄を何度も取りに行かない
let market = null; // /api/market の結果
let liveRange = 126; // チャートの期間（営業日の数）
let priceChartObj = null;
let marginChartObj = null;

// ---------- 銘柄 ----------
function renderLive(code) {
  const data = liveCache[code];
  if (data) {
    $("#live").html(liveHtml(data));
    drawLiveCharts(data);
    return;
  }
  $("#live").html(`<p class="live-loading muted">株価・業績・信用残を取得中…</p>`);
  $.getJSON(`/api/stock/${encodeURIComponent(code)}`)
    .done(function (result) {
      liveCache[code] = result;
      applyLiveToStock(code, result);
      if (selectedCode === code) {
        renderList();
        renderDetail(); // 取れた値で描き直す（2回目は liveCache から描くので、取りに行かない）
        renderChart();
      }
    })
    .fail(function () {
      liveCache[code] = { offline: true };
      if (selectedCode === code) renderLive(code);
    });
}

// 取れた値を、ウォッチリストの銘柄にも書き込む（PER などの計算・リスト・PER比較に反映される）
function applyLiveToStock(code, data) {
  const s = findStock(code);
  if (!s) return;
  const bars = data.bars && data.bars.ok ? data.bars.data : [];
  const fins = data.fins && data.fins.ok ? data.fins.data : null;
  const margin = data.margin && data.margin.ok ? data.margin.data : [];
  if (bars.length === 0 && !fins && margin.length === 0) return;
  const last = bars[bars.length - 1];
  const lastMargin = margin[margin.length - 1];
  if (last) {
    s.price = last.close;
    s.updatedAt = new Date(`${last.date}T15:30:00+09:00`).toISOString();
  }
  if (fins) {
    s.eps = fins.feps ?? fins.eps ?? s.eps; // PER は会社予想の EPS を使う（なければ実績）
    s.bps = fins.bps ?? s.bps;
  }
  if (lastMargin) {
    s.marginBuy = lastMargin.long;
    s.marginSell = lastMargin.short;
  }
  s.sample = false;
  saveStocks();
}

// 前日比
function dayChange(bars) {
  if (!bars || bars.length < 2) return null;
  const a = bars[bars.length - 2];
  const b = bars[bars.length - 1];
  return { diff: b.close - a.close, pct: ((b.adjClose - a.adjClose) / a.adjClose) * 100 };
}

// 取れたら中身を、取れなかったら理由を返す
function partHtml(part, render) {
  if (!part || !part.ok) return `<p class="empty small">${escapeHtml(part ? part.error : "取得できませんでした")}</p>`;
  return render(part.data);
}

function liveHtml(data) {
  if (data.offline) {
    return `<div class="notice"><b>株価・業績・信用残・適時開示の自動表示は、<code>node server.js</code> で開いたときに使えます。</b><br>
      今はファイルを直接開いているか、サーバーが動いていないので、手入力とサンプルの値を表示しています。</div>`;
  }
  let html = "";
  if (!data.configured) {
    html += `<div class="notice"><b>J-Quants の API キーが未設定です。</b> <code>js-app/.env</code> に <code>JQUANTS_API_KEY=（キー）</code> と書いて、server.js を起動し直してください（適時開示はキーなしで表示しています）。</div>`;
  } else {
    html += `
      <section class="live-block">
        <h3>株価チャート <small class="src">J-Quants</small></h3>
        ${partHtml(data.bars, (bars) =>
          bars.length < 2
            ? `<p class="empty small">日足がありません。</p>`
            : `<div class="chart-bar">
                 <div class="legend"><span class="lg lg-close">終値</span><span class="lg lg-ma25">25日平均</span><span class="lg lg-ma75">75日平均</span></div>
                 <div class="seg">
                   ${[[63, "3か月"], [126, "6か月"], [250, "1年"]].map(([d, l]) => `<button type="button" class="js-range ${liveRange === d ? "on" : ""}" data-days="${d}">${l}</button>`).join("")}
                 </div>
               </div>
               <div class="live-canvas"><canvas id="priceChart"></canvas></div>`
        )}
      </section>
      <section class="live-block">
        <h3>業績 <small class="src">J-Quants（決算短信）</small></h3>
        ${partHtml(data.fins, (f) =>
          !f
            ? `<p class="empty small">決算データがありません。</p>`
            : `<div class="fins">
                 ${fin("EPS（実績）", f.eps, "円", 1)}
                 ${fin("EPS（会社予想）", f.feps, "円", 1)}
                 ${fin("BPS", f.bps, "円", 0)}
                 ${fin("売上高", f.sales != null ? f.sales / 1e8 : null, "億円", 0)}
                 ${fin("営業利益", f.op != null ? f.op / 1e8 : null, "億円", 0)}
                 ${fin("営業利益（予想）", f.fop != null ? f.fop / 1e8 : null, "億円", 0)}
                 <p class="fins-note muted">最新の開示：${escapeHtml(f.discDate)}（${escapeHtml(f.docType)}）。売上高・営業利益は直近の開示の累計値です。</p>
               </div>`
        )}
      </section>
      <section class="live-block">
        <h3>信用残の推移 <small class="src">J-Quants</small></h3>
        ${partHtml(data.margin, (rows) => {
          if (rows.length === 0) return `<p class="empty small">信用残のデータがありません。</p>`;
          const last = rows[rows.length - 1];
          const first = rows[0];
          const diff = last.long - first.long;
          return `
            <div class="margin-summary">
              <div><span class="muted">買い残</span><b class="up">${formatNum(last.long)}</b></div>
              <div><span class="muted">売り残</span><b class="down">${formatNum(last.short)}</b></div>
              <div><span class="muted">信用倍率</span><b>${last.short > 0 ? formatNum(last.long / last.short, 2) + "倍" : "—"}</b></div>
              <div><span class="muted">${escapeHtml(first.date)} からの買い残の増減</span><b class="${diff >= 0 ? "up" : "down"}">${diff >= 0 ? "+" : ""}${formatNum(diff)}</b></div>
            </div>
            <div class="live-canvas short"><canvas id="marginChart"></canvas></div>`;
        })}
      </section>`;
  }
  html += `
    <section class="live-block">
      <h3>適時開示（ニュース） <small class="src">TDnet</small></h3>
      ${partHtml(data.news, (news) =>
        news.length === 0
          ? `<p class="empty small">最近の適時開示はありません。</p>`
          : `<ul class="tdnet">${news
              .map((n) => `<li><time>${escapeHtml(n.date.slice(0, 16))}</time><a href="${escapeHtml(n.url)}" target="_blank" rel="noopener">${escapeHtml(n.title)}</a></li>`)
              .join("")}</ul>`
      )}
    </section>`;
  return html;
}

function fin(label, value, unit, digits) {
  return `<div class="fin"><span class="muted">${label}</span><b>${formatNum(value, digits)}<small>${unit}</small></b></div>`;
}

// n 日の移動平均（足りないところは null）
function movingAverage(values, n) {
  return values.map((_, i) => {
    if (i + 1 < n) return null;
    let sum = 0;
    for (let j = i + 1 - n; j <= i; j++) sum += values[j];
    return sum / n;
  });
}

// Chart.js でチャートを描く
function drawLiveCharts(data) {
  if (typeof Chart === "undefined" || data.offline) return;
  if (priceChartObj) priceChartObj.destroy();
  if (marginChartObj) marginChartObj.destroy();
  priceChartObj = marginChartObj = null;

  const axis = { ticks: { color: "#8a93a6", maxTicksLimit: 6 }, grid: { color: "rgba(255,255,255,0.06)" } };

  const bars = data.bars && data.bars.ok ? data.bars.data : [];
  if (bars.length >= 2 && document.getElementById("priceChart")) {
    const closes = bars.map((b) => b.adjClose);
    const ma25 = movingAverage(closes, 25);
    const ma75 = movingAverage(closes, 75);
    const start = Math.max(0, bars.length - liveRange);
    const up = closes[closes.length - 1] >= closes[start];
    const color = up ? "#ff4d5e" : "#3d8bff";
    priceChartObj = new Chart(document.getElementById("priceChart"), {
      type: "line",
      data: {
        labels: bars.slice(start).map((b) => b.date),
        datasets: [
          { label: "終値", data: closes.slice(start), borderColor: color, backgroundColor: up ? "rgba(255,77,94,0.12)" : "rgba(61,139,255,0.12)", fill: true, borderWidth: 2, pointRadius: 0, tension: 0.1 },
          { label: "25日平均", data: ma25.slice(start), borderColor: "#f5c542", borderWidth: 1.3, pointRadius: 0 },
          { label: "75日平均", data: ma75.slice(start), borderColor: "#b48cff", borderWidth: 1.3, pointRadius: 0 },
        ],
      },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false } },
        scales: { x: axis, y: { ...axis, position: "right" } },
      },
    });
  }

  const margin = data.margin && data.margin.ok ? data.margin.data : [];
  if (margin.length > 0 && document.getElementById("marginChart")) {
    const step = Math.ceil(margin.length / 40); // 本数が多いときは最大40本に間引く
    const rows = margin.filter((_, i) => (margin.length - 1 - i) % step === 0);
    marginChartObj = new Chart(document.getElementById("marginChart"), {
      type: "bar",
      data: {
        labels: rows.map((r) => r.date),
        datasets: [
          { label: "買い残", data: rows.map((r) => r.long), backgroundColor: "rgba(255,77,94,0.8)", borderRadius: 2 },
          { label: "売り残", data: rows.map((r) => r.short), backgroundColor: "rgba(61,139,255,0.8)", borderRadius: 2 },
        ],
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: "#d7dbe6", boxWidth: 12 } } },
        scales: { x: axis, y: axis },
      },
    });
  }
}

// チャートの期間を切り替える
$("#detail").on("click", ".js-range", function () {
  liveRange = Number($(this).data("days"));
  $(".js-range").removeClass("on");
  $(this).addClass("on");
  const data = liveCache[selectedCode];
  if (data) drawLiveCharts(data);
});

// ---------- 市場（指数・33業種） ----------
function loadMarket() {
  $.getJSON("/api/market")
    .done(function (data) {
      market = data;
      renderIndices();
      loadHeatmap();
    })
    .fail(function () {
      market = { offline: true };
    });
}
