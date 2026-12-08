// =========================================================
// 株ダッシュボード（JavaScript版）のサーバー
//   node server.js で起動 → http://localhost:5600
//   ・このフォルダの index.html などをそのまま配る
//   ・/api/stock/7203 と /api/market で J-Quants のデータを返す
//     （API キーは .env に書き、このサーバーの中だけで使う。ブラウザには出さない）
// Node.js の標準の機能だけで動くので、npm install はいりません
// =========================================================
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 5600;
const ROOT = __dirname;
const BASE = process.env.JQUANTS_BASE_URL || "https://api.jquants.com/v2"; // JQUANTS_BASE_URL は動作確認用

// ---------- .env を読む（JQUANTS_API_KEY=... の行） ----------
//   このフォルダの .env がなければ、Next.js版の next-app/.env.local を読む（キーを2か所に置かなくてよいように）
function loadEnv(file) {
  try {
    const text = fs.readFileSync(file, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
    return true;
  } catch {
    return false; // ファイルがなくても動く（自動取得はせず、手入力とサンプルで表示）
  }
}
loadEnv(path.join(ROOT, ".env")) || loadEnv(path.join(ROOT, "..", "next-app", ".env.local"));
const hasKey = () => !!process.env.JQUANTS_API_KEY;

// ---------- J-Quants を呼ぶ ----------
function explain(status, message) {
  if (status === 401 || status === 403) return `取得できませんでした（キーの確認、または契約プランで使えないデータの可能性。${message}）`;
  if (status === 429) return "回数の上限に達しました。2分ほど待ってから開き直してください";
  return `取得できませんでした（${status} ${message}）`;
}

// pagination_key がなくなるまで続けて取る
async function getAll(apiPath, params) {
  const rows = [];
  let pagination;
  for (let i = 0; i < 10; i++) {
    const query = new URLSearchParams(params);
    if (pagination) query.set("pagination_key", pagination);
    const res = await fetch(`${BASE}${apiPath}?${query}`, { headers: { "x-api-key": process.env.JQUANTS_API_KEY } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(explain(res.status, body.message || ""));
    rows.push(...(body.data || []));
    pagination = body.pagination_key;
    if (!pagination) break;
  }
  return rows;
}

// 同じデータは10分間覚えておく（回数の上限にかかりにくくする）
const cache = new Map();
async function cached(key, task) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.value;
  const value = await task();
  cache.set(key, { at: Date.now(), value });
  return value;
}

const ymd = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => ymd(new Date(Date.now() - n * 86400000));
const num = (v) => (v === "" || v === null || v === undefined ? null : Number(v));

// 日足（約1年分）
const getBars = (code) =>
  cached(`bars:${code}`, async () => {
    const rows = await getAll("/equities/bars/daily", { code, from: daysAgo(400), to: daysAgo(0) });
    return rows
      .filter((r) => r.C !== null && r.AdjC !== null)
      .map((r) => ({ date: r.Date, close: r.C, adjClose: r.AdjC, volume: r.Vo || 0 }));
  });

// 決算（EPS・BPS・会社予想）。値はすべて文字なので数値に直す
const getFins = (code) =>
  cached(`fins:${code}`, async () => {
    const rows = await getAll("/fins/summary", { code });
    if (rows.length === 0) return null;
    const sorted = [...rows].sort((a, b) => `${a.DiscDate}${a.DiscTime}`.localeCompare(`${b.DiscDate}${b.DiscTime}`));
    const latestWith = (field) => [...sorted].reverse().find((r) => num(r[field]) !== null);
    const eps = latestWith("EPS");
    const bps = latestWith("BPS");
    const fcst = [...sorted].reverse().find((r) => num(r.FEPS) !== null || num(r.NxFEPS) !== null);
    const last = sorted[sorted.length - 1];
    return {
      discDate: last.DiscDate,
      docType: last.DocType,
      eps: eps ? num(eps.EPS) : null,
      feps: fcst ? (num(fcst.FEPS) ?? num(fcst.NxFEPS)) : null,
      bps: bps ? num(bps.BPS) : null,
      sales: num(last.Sales),
      op: num(last.OP),
      fop: num(last.FOP) ?? num(last.NxFOP),
    };
  });

// 信用残（Standard プラン以上）
const getMargin = (code) =>
  cached(`margin:${code}`, async () => {
    const rows = await getAll("/markets/margin-interest", { code, from: daysAgo(400), to: daysAgo(0) });
    return rows
      .filter((r) => r.LongVol !== null && r.ShrtVol !== null)
      .map((r) => ({ date: r.Date, long: r.LongVol, short: r.ShrtVol }));
  });

// 適時開示（キー不要の「やのしん TDnet WEB-API」）
const getNews = (code) =>
  cached(`news:${code}`, async () => {
    const res = await fetch(`https://webapi.yanoshin.jp/webapi/tdnet/list/${encodeURIComponent(code)}.json?limit=15`);
    if (!res.ok) throw new Error(`適時開示を取得できませんでした（${res.status}）`);
    const body = await res.json();
    return (body.items || []).map((it) => ({ date: it.Tdnet.pubdate, title: it.Tdnet.title, url: it.Tdnet.document_url }));
  });

// 指数1つの終値（約半年分）
const getIndex = (code) =>
  cached(`index:${code}`, async () => {
    const rows = await getAll("/indices/bars/daily", { code, from: daysAgo(200), to: daysAgo(0) });
    return rows.filter((r) => r.C !== null).map((r) => ({ date: r.Date, close: r.C }));
  });

const SECTORS = [
  "水産・農林業", "鉱業", "建設業", "食料品", "繊維製品", "パルプ・紙", "化学",
  "医薬品", "石油・石炭製品", "ゴム製品", "ガラス・土石製品", "鉄鋼", "非鉄金属",
  "金属製品", "機械", "電気機器", "輸送用機器", "精密機器", "その他製品",
  "電気・ガス業", "陸運業", "海運業", "空運業", "倉庫・運輸関連業", "情報・通信業",
  "卸売業", "小売業", "銀行業", "証券、商品先物取引業", "保険業", "その他金融業",
  "不動産業", "サービス業",
];

// 33業種の騰落率（業種別指数 0040〜0060 の、直近2営業日の終値から計算）
const getSectors = (lastDate, prevDate) =>
  cached(`sectors:${lastDate}`, async () => {
    const [today, prev] = await Promise.all([
      getAll("/indices/bars/daily", { date: lastDate }),
      getAll("/indices/bars/daily", { date: prevDate }),
    ]);
    const closeOf = (rows, code) => (rows.find((r) => r.Code === code) || {}).C ?? null;
    return SECTORS.map((name, i) => {
      const code = (0x40 + i).toString(16).toUpperCase().padStart(4, "0");
      const c = closeOf(today, code);
      const p = closeOf(prev, code);
      return { code, name, change: c !== null && p ? ((c - p) / p) * 100 : null };
    });
  });

// TOPIX のほかに自動で取る指数（J-Quants の指数コード表で確認済み）
const AUTO_INDICES = [
  { id: "topix", code: "0000", name: "TOPIX" },
  { id: "prime", code: "0500", name: "東証プライム" },
  { id: "growth250", code: "0070", name: "グロース250" },
  { id: "core30", code: "0028", name: "TOPIX Core30" },
  { id: "standard", code: "0501", name: "東証スタンダード" },
  { id: "reit", code: "0075", name: "東証REIT" },
];

// 失敗してもほかのデータは返せるよう、1つずつ包む
async function part(task) {
  try {
    return { ok: true, data: await task() };
  } catch (e) {
    return { ok: false, error: e.message || "取得できませんでした" };
  }
}

// ---------- /api の中身 ----------
async function apiStock(code) {
  const news = part(() => getNews(code));
  if (!hasKey()) {
    const none = { ok: false, error: "API キーが未設定です" };
    return { configured: false, bars: none, fins: none, margin: none, news: await news };
  }
  const [bars, fins, margin] = await Promise.all([part(() => getBars(code)), part(() => getFins(code)), part(() => getMargin(code))]);
  return { configured: true, bars, fins, margin, news: await news };
}

async function apiMarket() {
  if (!hasKey()) return { configured: false, indices: [], sectors: { ok: false, error: "API キーが未設定です" } };
  const results = await Promise.allSettled(AUTO_INDICES.map((ix) => getIndex(ix.code)));
  const indices = results.flatMap((r, i) =>
    r.status === "fulfilled" && r.value.length >= 2 ? [{ id: AUTO_INDICES[i].id, name: AUTO_INDICES[i].name, data: r.value }] : []
  );
  let sectors = { ok: false, error: "取得できませんでした" };
  const topix = indices.find((ix) => ix.id === "topix");
  if (topix) {
    const last = topix.data[topix.data.length - 1].date;
    const prev = topix.data[topix.data.length - 2].date;
    sectors = await part(async () => ({ date: last, items: await getSectors(last, prev) }));
  }
  return { configured: true, indices, sectors };
}

// ---------- サーバー本体 ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": TYPES[".json"] });
  res.end(JSON.stringify(body));
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    try {
      const m = url.pathname.match(/^\/api\/stock\/([0-9A-Za-z]{4,5})$/);
      if (m) return sendJson(res, 200, await apiStock(m[1].toUpperCase()));
      if (url.pathname === "/api/market") return sendJson(res, 200, await apiMarket());

      // ファイルを配る（.env などのフォルダの外や隠しファイルは配らない）
      let file = decodeURIComponent(url.pathname);
      if (file.endsWith("/")) file += "index.html";
      const full = path.join(ROOT, file);
      if (!full.startsWith(ROOT) || path.basename(full).startsWith(".") || full.endsWith("server.js")) {
        res.writeHead(404);
        return res.end("Not found");
      }
      fs.readFile(full, (err, data) => {
        if (err) {
          res.writeHead(404);
          return res.end("Not found");
        }
        res.writeHead(200, { "content-type": TYPES[path.extname(full)] || "application/octet-stream" });
        res.end(data);
      });
    } catch (e) {
      sendJson(res, 500, { error: e.message });
    }
  })
  .listen(PORT, "127.0.0.1", () => {
    console.log(`株ダッシュボード（JavaScript版）: http://localhost:${PORT}`);
    console.log(hasKey() ? "J-Quants の API キー：設定あり" : "J-Quants の API キー：なし（.env を作ると自動取得します）");
  });
