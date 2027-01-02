
const S = { source: "auto", unit: "R", risk: 1.0, grade: "all", leg: null, list: [], det: null, coneView: "last", matView: "dd" };
const LV = ["Critical", "Warning", "Good", "Best"];          // engine levels 0..3
const STC = { Best: "var(--best)", Good: "var(--good)", Warning: "var(--warning)", Critical: "var(--critical)", "No trades": "var(--text-muted)" };
const ICON = { Best: "★", Good: "●", Warning: "▲", Critical: "■", "No trades": "○" };
// profit check: level -> [badge, why]; 3 = no objection
const PROFIT = [["Critical", "the strategy has lost money over its whole record"], ["Warning", "its backtest lost money, so Warning at best"],
  ["Good", "the latest trades lost money, so it can't be Best"], ["Good", "profitable"]];
const BAND = { Best: "upper band, above the 75th percentile", Good: "middle band, 25th–75th percentile",
  Warning: "lower band, 5th–25th percentile", Critical: "below the 5th percentile" };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const k = () => S.unit === "%" ? S.risk : 1;
function fv(v, d = 2, sign = true) {            // value in the chosen unit
  if (v === null || v === undefined || Number.isNaN(v)) return "–";
  const x = v * k(), s = sign && x > 0 ? "+" : "";
  return S.unit === "%" ? `${s}${x.toFixed(d)}%` : `${s}${x.toFixed(d)}R`;
}
const pct = (v, d = 0) => v === null || v === undefined ? "–" : `${(100 * v).toFixed(d)}%`;
const num = (v, d = 2) => v === null || v === undefined ? "–" : Number(v).toFixed(d);
const ord = n => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const stHTML = s => `<span class="st ${s === "No trades" ? "none" : s}"><span class="icon">${ICON[s]}</span>${s}</span>`;

const PUBLIC = document.body.dataset.public === "1";   // hosted view-only build: static files, no server
const staticPath = p => {
  const u = new URL(p, "http://x"), v = S.source;
  return u.pathname === "/api/strategies" ? `data/${v}/index.json` : `data/${v}/${u.searchParams.get("leg")}.json`;
};
async function api(path, opt) {
  if (PUBLIC) { path = staticPath(path); opt = { ...opt, cache: "no-cache" }; } const r = await fetch(path, opt); const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; }

// ------------------------------------------------------------------ header
async function loadStatus() {
  if (PUBLIC) return;
  try {
    const st = await api("/api/status");
    const t = (st.terminals || [])[0];
    let html;
    if (!t) html = `<span class="dot" style="background:#555"></span>no terminal configured`;
    else if (!t.ok) html = `<span class="dot" style="background:var(--critical)"></span>${esc(t.label)}: ${esc(t.error)}`;
    else html = `<span class="dot" style="background:var(--good)"></span>${esc(t.label)} · ${esc(t.login)} · ${t.demo ? "demo" : "LIVE"} · ${t.positions} strategy trades · read ${esc((st.refreshed || "").slice(11, 16))}`;
    $("#conn").innerHTML = html;
  } catch (e) { $("#conn").textContent = "server not reachable"; }
}
function bindSeg(id, key, after) {
  $(id).addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    $(id).querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
    S[key] = b.dataset.v; after();
  });
}
bindSeg("#srcSeg", "source", () => loadAll());
bindSeg("#unitSeg", "unit", () => { renderList(); renderDetail(); });
bindSeg("#gradeSeg", "grade", () => renderList());
$("#risk").addEventListener("input", e => { const v = parseFloat(e.target.value); if (v > 0) { S.risk = v; renderList(); renderDetail(); } });
$("#refresh")?.addEventListener("click", async () => {
  $("#refresh").textContent = "Reading…";
  try { await api("/api/refresh", { method: "POST" }); } catch (e) { }
  $("#refresh").textContent = "Refresh MT5"; await loadStatus(); await loadAll();
});

// ------------------------------------------------------------------ list
function spark(y, w = 96, h = 40) {
  if (!y || y.length < 2) return `<svg width="${w}" height="${h}"></svg>`;
  const mn = Math.min(...y, 0), mx = Math.max(...y, 0), r = mx - mn || 1;
  const pts = y.map((v, i) => [i / (y.length - 1) * (w - 4) + 2, h - 3 - (v - mn) / r * (h - 6)]);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join("");
  const up = y[y.length - 1] >= 0;
  const col = up ? "var(--good)" : "var(--critical)";
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <path d="${d}L${pts[pts.length - 1][0]},${h}L${pts[0][0]},${h}Z" fill="${col}" opacity=".12"/>
    <path d="${d}" fill="none" stroke="${col}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
}
const RANK = { Critical: 0, Warning: 1, Good: 2, Best: 3, "No trades": 4 }, GR = { BEST: 0, DECENT: 1, "NOT TRADEABLE": 2 };
const byRank = (a, b) => (GR[a.grade] - GR[b.grade]) || (RANK[a.status] - RANK[b.status]) || ((b.ref.sharpe || 0) - (a.ref.sharpe || 0));
function renderList() {
  const L = S.list.filter(s => S.grade === "all" || s.grade === S.grade).sort(byRank);
  $("#list").innerHTML = L.map(s => `
    <div class="card ${s.leg === S.leg ? "sel" : ""}" data-leg="${esc(s.leg)}" title="${esc(s.name)}">
      <div class="t">${esc(s.leg)}</div>
      <div class="m">${esc(s.symbols.replaceAll("|", "/"))} · ${stHTML(s.status)}${s.has_live ? ` · <span class="muted">${s.n_live} live</span>` : ""}</div>
      <div class="s">grade ${esc(s.grade)} · Sharpe ${num(s.ref.sharpe)} · ${fv(s.ref.r_per_year, 1)}/yr</div>
      ${spark(s.spark)}
    </div>`).join("") || `<div class="empty">No strategies</div>`;
}
$("#list").addEventListener("click", e => { const c = e.target.closest(".card"); if (c) selectLeg(c.dataset.leg); });

const FIRST = "RB_DE40";        // opens first; without live trades: the strategy with the most of them
async function loadAll() {
  let first = false;
  $("#list").style.opacity = .45; $("#detail").style.opacity = .45;
  try {
    const src = S.source, L = await api(`/api/strategies?source=${src}`);
    if (src !== S.source) return;          // a newer switch is in flight
    S.list = L; $("#list").style.opacity = 1; $("#detail").style.opacity = 1;
    if (!S.leg || !S.list.find(s => s.leg === S.leg)) {
      const h = location.hash.slice(1);
      const L = [...S.list].sort(byRank), live = L.filter(s => s.has_live);
      S.leg = L.find(s => s.leg === h) ? h                               // a link to one strategy
        : (live.find(s => s.leg === FIRST) || live.sort((a, b) => b.n_live - a.n_live)[0] || L[0])?.leg;
      first = true;
    }
    renderList();
    if (first) { const l = $("#list"), c = l.querySelector(".sel"); if (c) l.scrollTop += c.getBoundingClientRect().top - l.getBoundingClientRect().top; }
    await selectLeg(S.leg);
  } catch (e) { $("#list").innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}
async function selectLeg(leg) {
  S.leg = leg; location.hash = leg; renderList();
  $("#detail").innerHTML = `<div class="empty">Computing ${esc(leg)}…</div>`;
  try {
    const src = S.source, det = await api(`/api/strategy?leg=${encodeURIComponent(leg)}&source=${src}`);
    if (src !== S.source || leg !== S.leg) return;
    S.det = det; $("#detail").style.opacity = 1; renderDetail();
  }
  catch (e) { $("#detail").innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}

// ------------------------------------------------------------------ chart helper
// series: [{y:[...], color, width, dash, name}], bands: [{lo:[...], hi:[...], color, opacity}], hlines: [{y, color, dash}]
function chart(el, o) {
  const W = el.clientWidth || 700, H = o.height || 300, P = { l: 56, r: 10, t: 10, b: 24 };
  const n = o.n, xs = i => P.l + (n <= 1 ? 0 : i / (n - 1) * (W - P.l - P.r));
  let lo = Infinity, hi = -Infinity;
  const all = [...(o.series || []).flatMap(s => s.y), ...(o.bands || []).flatMap(b => [...b.lo, ...b.hi]), ...(o.hlines || []).map(h => h.y), 0];
  all.forEach(v => { if (v !== null && v !== undefined) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
  if (o.yMax !== undefined) hi = o.yMax;
  const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += o.yMax !== undefined ? 0 : pad;
  const ys = v => P.t + (hi - v) / (hi - lo) * (H - P.t - P.b);
  // nice ticks
  const span = hi - lo, step0 = Math.pow(10, Math.floor(Math.log10(span / 4))), m = span / 4 / step0;
  const step = step0 * (m > 5 ? 10 : m > 2 ? 5 : m > 1 ? 2 : 1);
  let g = "";
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
    g += `<line x1="${P.l}" x2="${W - P.r}" y1="${ys(v)}" y2="${ys(v)}" stroke="var(--grid)" ${Math.abs(v) < 1e-9 ? 'stroke="#3a3a3a"' : ""}/>
          <text x="${P.l - 8}" y="${ys(v) + 4}" fill="var(--text-muted)" font-size="11" text-anchor="end">${fv(v, step * k() < 1 ? 1 : 0)}</text>`;
  }
  const path = y => y.map((v, i) => (i ? "L" : "M") + xs(i).toFixed(1) + "," + ys(v).toFixed(1)).join("");
  let body = "";
  (o.bands || []).forEach(b => {
    const top = b.hi.map((v, i) => (i ? "L" : "M") + xs(i).toFixed(1) + "," + ys(v).toFixed(1)).join("");
    const bot = b.lo.map((v, i) => [xs(i), ys(v)]).reverse().map(p => "L" + p[0].toFixed(1) + "," + p[1].toFixed(1)).join("");
    body += `<path d="${top}${bot}Z" fill="${b.color}" opacity="${b.opacity}"/>`;
  });
  if (o.area) { const a = o.area; body += `<path d="${path(a.y)}L${xs(a.y.length - 1)},${ys(0)}L${xs(0)},${ys(0)}Z" fill="${a.color}" opacity="${a.opacity}"/>`; }
  (o.hlines || []).forEach(h => body += `<line x1="${P.l}" x2="${W - P.r}" y1="${ys(h.y)}" y2="${ys(h.y)}" stroke="${h.color}" stroke-width="1.5" stroke-dasharray="${h.dash || "5 4"}"/>`);
  (o.vlines || []).forEach(v => body += `<line x1="${xs(v.i)}" x2="${xs(v.i)}" y1="${P.t}" y2="${H - P.b}" stroke="#555" stroke-dasharray="3 4"/>
       <text x="${xs(v.i) + 6}" y="${P.t + 12}" fill="var(--text-secondary)" font-size="11.5">${esc(v.label)}</text>`);
  (o.series || []).forEach(s => {
    if (s.from !== undefined) {
      const y = s.y.map((v, i) => i < s.from ? null : v);
      const seg = y.map((v, i) => v === null ? "" : ((i === s.from ? "M" : "L") + xs(i).toFixed(1) + "," + ys(v).toFixed(1))).join("");
      body += `<path d="${seg}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" stroke-linejoin="round"/>`;
    } else body += `<path d="${path(s.y)}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" stroke-linejoin="round" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""}/>`;
  });
  const xl = (o.xlabels || []).map(([i, t, a]) => `<text x="${xs(i)}" y="${H - 6}" fill="var(--text-muted)" font-size="11" text-anchor="${a || "middle"}">${esc(t)}</text>`).join("");
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(o.label || "chart")}">${g}${body}${xl}
     <line class="xh" y1="${P.t}" y2="${H - P.b}" stroke="#888" stroke-width="1" visibility="hidden"/>
     <circle class="xd" r="4.5" fill="var(--series-live)" stroke="var(--surface-1)" stroke-width="2" visibility="hidden"/>
     <rect x="${P.l}" y="${P.t}" width="${W - P.l - P.r}" height="${H - P.t - P.b}" fill="transparent" class="hit"/></svg><div class="tip"></div>`;
  if (!o.tip) return;
  const svg = el.querySelector("svg"), tip = el.querySelector(".tip"), xh = el.querySelector(".xh"), xd = el.querySelector(".xd");
  svg.querySelector(".hit").addEventListener("mousemove", e => {
    const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width;
    const i = Math.max(0, Math.min(n - 1, Math.round((x - P.l) / (W - P.l - P.r) * (n - 1))));
    xh.setAttribute("x1", xs(i)); xh.setAttribute("x2", xs(i)); xh.setAttribute("visibility", "visible");
    const fy = o.tipY ? o.tipY(i) : null;
    if (fy !== null && fy !== undefined) { xd.setAttribute("cx", xs(i)); xd.setAttribute("cy", ys(fy)); xd.setAttribute("visibility", "visible"); }
    else xd.setAttribute("visibility", "hidden");
    tip.innerHTML = o.tip(i); tip.style.display = "block";
    const px = xs(i) * r.width / W; tip.style.left = (px > r.width * 0.6 ? px - tip.offsetWidth - 12 : px + 12) + "px"; tip.style.top = "8px";
  });
  svg.querySelector(".hit").addEventListener("mouseleave", () => { tip.style.display = "none"; xh.setAttribute("visibility", "hidden"); xd.setAttribute("visibility", "hidden"); });
}

// ------------------------------------------------------------------ detail
function renderDetail() {
  const d = S.det; if (!d) return;
  const replay = d.mode === "replay";
  const fwdName = replay ? "Out-of-sample" : "Live";
  const noLive = d.mode === "live" && d.fwd.n === 0;
  const modeBadge = replay
    ? `<span class="badge">Forward = out-of-sample backtest trades (replay, not live)</span>`
    : `<span class="badge live">Forward = live trades</span>`;
  const refDesc = replay ? `in-sample backtest (to ${d.cutoff})` : "whole backtest";
  $("#detail").innerHTML = `
    <h2 class="title">${esc(d.leg)} <span class="pill" style="color:${STC[d.status]}">${ICON[d.status]} ${d.status}</span></h2>
    <div class="sub">${esc(d.name)}<br>${esc(d.symbols.replaceAll("|", "/"))} ${PUBLIC ? "" : `· config <b>${esc(d.config)}</b> · live magic ${d.live_magic} `}· grade ${esc(d.grade)}${d.no_stop ? " · no stop: R is nominal" : ""}
      · reference = ${d.ref.n} ${refDesc} trades ${esc(d.ref.start.slice(0, 10))} → ${esc(d.ref.end.slice(0, 10))} &nbsp; ${modeBadge}</div>
    ${d.fwd.n ? `<div class="why"><span>Status = the worst of:</span>
      <span>Profit ${stHTML(PROFIT[d.profit_level][0])} <b>${fv(d.total, 1)} in total</b> (${PROFIT[d.profit_level][1]})</span>
      <span>Drawdown ${stHTML(d.dd_status === "Good" ? "Good" : d.dd_status)} <b>${d.dd_now < 1e-9 ? "on a high" : fv(-d.dd_now)}</b> (Warning ${fv(-d.warning)}, Critical ${fv(-d.critical)})</span>
      <span>Monte Carlo ${d.mc_status ? `${d.profit_level < 2 ? "" : stHTML(d.mc_status)} <b>percentile ${(100 * d.pct_live).toFixed(0)}</b> (${BAND[d.mc_status]}${d.profit_level < 2 ? " of a losing record: not a rating" : ""})` : `<span class="muted">not used until ${d.cone_min} trades (${d.fwd.n} so far)</span>`}</span></div>` : ""}
    ${noLive ? `<div class="panel empty">No live trades for ${esc(d.leg)} yet.${PUBLIC ? " The backtest replay tab shows its history." : ` Run its EA on the demo with magic <b>${d.live_magic}</b> (EA ${esc(d.ea)}), or switch to <b>OOS replay</b>.`}</div>` : `
    <div class="panel">
      <div class="phead"><h3>${fwdName} against the Monte Carlo</h3>
        <span class="seg" id="coneSeg"><button data-v="whole" class="${S.coneView === "whole" ? "on" : ""}">Whole history</button><button data-v="last" class="${S.coneView === "last" ? "on" : ""}">Last ${d.cone_k} trades</button></span>
        <span class="legend" id="coneLegend"></span></div>
      <div class="chartwrap"><div class="chart" id="cone"></div><div class="side" id="coneSide"></div></div>
      <p class="note" id="coneNote"></p>
    </div>
    <div class="panel">
      <div class="phead"><h3>Drawdown since the last high</h3><span class="legend"><span>${esc(d.dd_lines_note)}</span></span></div>
      <div class="chartwrap"><div class="chart" id="dd"></div><div class="side" id="ddSide"></div></div>
      <div class="strip" id="strip"></div>
      <div class="shares" id="shares"></div>
    </div>
    <div class="panel">
      <div class="phead"><h3>${S.matView === "dd" ? "Drawdown" : "Sum"} matrix</h3>
        <span class="seg" id="matSeg"><button data-v="dd" class="${S.matView === "dd" ? "on" : ""}">Drawdown</button><button data-v="sum" class="${S.matView === "sum" ? "on" : ""}">Sum</button></span></div>
      <p class="note" style="margin:0 0 8px">${S.matView === "dd"
        ? "Today's drawdown from the last high, against the deepest drawdown of N trades drawn from the reference trades (10,000 draws)."
        : "The sum of the last N forward trades, against the sum of N trades drawn from the reference trades (10,000 draws)."}</p>
      <div id="matrix"></div>
    </div>`}
    <div class="grid2">
      <div class="panel"><h3>Reference vs ${fwdName.toLowerCase()}</h3><div id="stats" style="margin-top:8px"></div></div>
      ${PUBLIC ? "" : `<div class="panel"><h3>Recent ${fwdName.toLowerCase()} trades</h3><div id="trades" style="margin-top:8px;max-height:330px;overflow:auto"></div></div>`}
    </div>`;
  if (!noLive) {
    $("#coneSeg").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { S.coneView = b.dataset.v; renderDetail(); } });
    $("#matSeg").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { S.matView = b.dataset.v; renderDetail(); } });
    drawCone(d, fwdName); drawDD(d); drawMatrix(d);
  }
  drawStats(d, fwdName); drawTrades(d);
}

function drawCone(d, fwdName) {
  const c = d.cone, side = $("#coneSide"), lg = $("#coneLegend");
  if (!c) { $("#cone").innerHTML = `<div class="empty">Fewer than 2 forward trades.</div>`; side.innerHTML = ""; return; }
  const live = `<span><i class="sw" style="background:var(--series-live)"></i>${fwdName}</span>`;
  if (S.coneView === "last") {
    const z = [0], pad = a => z.concat(a);
    lg.innerHTML = `${live}<span><i class="sw" style="background:var(--series-model)"></i>Median path</span>
      <span><i class="swb" style="background:var(--series-model);opacity:.5"></i>Half of the paths</span><span><i class="swb" style="background:var(--series-model);opacity:.22"></i>9 in 10 paths</span>`;
    chart($("#cone"), { n: c.k + 1, height: 300, label: "cone",
      bands: [{ lo: pad(c.p5), hi: pad(c.p95), color: "var(--series-model)", opacity: .2 }, { lo: pad(c.p25), hi: pad(c.p75), color: "var(--series-model)", opacity: .35 }],
      series: [{ y: pad(c.p50), color: "var(--series-model)", width: 1.5 }, { y: pad(c.live), color: "var(--series-live)", width: 2 }],
      xlabels: [[0, `trade ${d.fwd.n - c.k + 1} · ${c.t0.slice(0, 10)}`, "start"], [c.k, `trade ${d.fwd.n} · ${c.t1.slice(0, 10)}`, "end"]],
      tipY: i => pad(c.live)[i],
      tip: i => i === 0 ? `<span class="k">start</span>` : `<div><span class="k">trade</span> ${i} of ${c.k}</div><div><span class="k">${fwdName}</span> <b>${fv(c.live[i - 1])}</b></div>
        <div><span class="k">median</span> ${fv(c.p50[i - 1])}</div><div><span class="k">9 in 10</span> ${fv(c.p5[i - 1])} … ${fv(c.p95[i - 1])}</div>` });
  } else {
    const h = d.history, nr = h.t.findIndex((t, i) => i > 0 && t >= (d.fwd.start || "9999")) ;
    const from = nr > 0 ? nr - 1 : h.y.length;
    lg.innerHTML = `<span><i class="sw" style="background:var(--series-ref)"></i>Reference trades</span>${live}`;
    const yr = t => t.slice(0, 4), xl = [[0, h.t[0].slice(0, 10), "start"], [h.y.length - 1, h.t[h.t.length - 1].slice(0, 10), "end"]];
    chart($("#cone"), { n: h.y.length, height: 300, label: "history",
      series: [{ y: h.y.slice(0, from + 1).concat(Array(Math.max(0, h.y.length - from - 1)).fill(null)).map(v => v), color: "var(--series-ref)", width: 1.5, from: 0 },
               { y: h.y, color: "var(--series-live)", width: 2, from }],
      vlines: from < h.y.length ? [{ i: from, label: fwdName === "Live" ? "live start" : `cutoff ${d.cutoff}` }] : [],
      xlabels: xl, tipY: i => h.y[i],
      tip: i => `<div><span class="k">${esc(h.t[i])}</span></div><div><span class="k">cumulative</span> <b>${fv(h.y[i])}</b></div><div class="k">${i >= from ? fwdName : "reference"}</div>` });
  }
  side.innerHTML = `<div><span class="muted">Best 5%</span><b>${fv(c.best5)}</b></div>
    <div style="color:var(--series-live)"><span>${fwdName}</span><b>${fv(c.live_sum)}</b></div>
    <div><span class="muted">Median</span><b>${fv(c.median)}</b></div>
    <div><span class="muted">Worst 5%</span><b>${fv(c.worst5)}</b></div>`;
  const pv = 100 * d.pct_live, p = pv < 10 || pv > 90 ? pv.toFixed(1) : String(Math.round(pv));
  const verdict = d.pct_live < 0.05 ? "below the range the backtest says" : d.pct_live > 0.95 ? "above the range the backtest says" : "inside the range the backtest says";
  $("#coneNote").textContent = `The last ${c.k} ${fwdName.toLowerCase()} trades sit at percentile ${p} of 2,000 simulated ${c.k}-trade paths: ${verdict}.`
    + (d.profit_level < 2 ? ` This only compares it with its own ${d.ref.sum <= 0 ? "losing " : ""}backtest. Status is ${d.status}: ${PROFIT[d.profit_level][1]}.` : d.mc_status ? ` Monte Carlo status: ${d.mc_status} (${BAND[d.mc_status]}).` : ` Monte Carlo status starts at ${d.cone_min} trades.`);
}

function drawDD(d) {
  const p = d.ddpath, y = p.dd;
  if (!y.length) { $("#dd").innerHTML = `<div class="empty">No forward trades.</div>`; return; }
  chart($("#dd"), { n: y.length, height: 220, label: "drawdown", yMax: 0,
    area: { y, color: "var(--critical)", opacity: .14 },
    series: [{ y, color: "#e45b5b", width: 1.5 }],
    hlines: [{ y: -d.warning, color: "var(--warning)" }, { y: -d.critical, color: "var(--critical)" }],
    xlabels: [[0, p.t[0].slice(0, 10), "start"], [y.length - 1, p.t[y.length - 1].slice(0, 10), "end"]],
    tipY: i => y[i],
    tip: i => `<div><span class="k">${esc(p.t[i])}</span></div><div><span class="k">drawdown</span> <b>${fv(y[i])}</b></div><div>${stHTML(LV[p.st[i]])}</div>
      <div class="k">profit: ${PROFIT[p.pst[i]][1]}</div><div class="k">drawdown: ${LV[p.dst[i]]} · Monte Carlo: ${p.mst[i] >= 0 ? `${LV[p.mst[i]]} (pct ${(100 * p.pct[i]).toFixed(0)})` : "not yet"}</div>` });
  $("#ddSide").innerHTML = `<div><span>Now</span><b>${d.dd_now < 1e-9 ? "on a high" : fv(-d.dd_now)}</b></div>
    <div style="color:var(--warning)"><span>${ICON.Warning} Warning</span><b>${fv(-d.warning)}</b></div>
    <div style="color:var(--critical)"><span>${ICON.Critical} Critical</span><b>${fv(-d.critical)}</b></div><div></div>`;
  const cols = ["var(--critical)", "var(--warning)", "var(--good)", "var(--best)"];
  let runs = [], cur = p.st[0], len = 0;
  p.st.forEach(s => { if (s === cur) len++; else { runs.push([cur, len]); cur = s; len = 1; } }); runs.push([cur, len]);
  $("#strip").innerHTML = runs.map(([s, l]) => `<div style="flex:${l};background:${cols[s]}" title="${LV[s]}"></div>`).join("");
  const sh = d.share, ex = d.exp_share;
  $("#shares").innerHTML = [3, 2, 1, 0].map(i =>
    `<span>${stHTML(LV[i])} ${pct(sh[i])} of the time <span class="muted">(backtest expects ${pct(ex[i])})</span></span>`).join("")
    + `<span class="muted">Strip and shares = combined status. Drawdown lines: Warning = median deepest drawdown of ${d.horizon} trades (≈1 year), Critical = 95th percentile</span>`;
}

function drawMatrix(d) {
  const dd = S.matView === "dd";
  const head = dd ? ["N trades", "Live now", "5th", "Median", "95th", "Percentile", "No drawdown"] : ["N trades", "Last N", "5th", "Median", "95th", "Percentile"];
  const rows = d.matrix.map(m => dd
    ? [m.N, fv(-m.dd_live), fv(-m.dd_p5), fv(-m.dd_med), fv(-m.dd_p95), pct(m.dd_pct), pct(m.dd_none)]
    : [m.N, fv(m.sum_live), fv(m.sum_p5), fv(m.sum_med), fv(m.sum_p95), pct(m.sum_pct)]);
  $("#matrix").innerHTML = `<table><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
}

function drawStats(d, fwdName) {
  const r = d.ref, f = d.fwd;
  const rows = [["Trades", r.n, f.n], ["Period", `${r.start.slice(0, 10)} → ${r.end.slice(0, 10)}`, f.start ? `${f.start.slice(0, 10)} → ${f.end.slice(0, 10)}` : "–"],
    ["Per trade", fv(r.exp, 3), fv(f.exp, 3)], ["Total", fv(r.sum, 1), fv(f.sum, 1)], ["Win rate", pct(r.win), pct(f.win)],
    ["Profit factor", num(r.pf), num(f.pf)], ["Sharpe (daily)", num(r.sharpe), num(f.sharpe)], ["Deepest drawdown", fv(-r.maxdd, 1), fv(-f.maxdd, 1)],
    ["Trades per year", num(r.tpy, 0), "–"], ["Per year", fv(r.r_per_year, 1), "–"]];
  $("#stats").innerHTML = `<table><tr><th></th><th>Reference</th><th>${fwdName}</th></tr>${rows.map(x => `<tr><td>${x[0]}</td><td>${x[1]}</td><td>${x[2]}</td></tr>`).join("")}</table>`;
}
function drawTrades(d) {
  if (PUBLIC) return;
  const t = d.trades || [];
  $("#trades").innerHTML = t.length ? `<table><tr><th>Closed (UTC)</th><th>Symbol</th><th>Result</th></tr>${t.slice(0, 100).map(x =>
    `<tr><td>${esc(x.close)}</td><td>${esc(x.symbol)}</td><td style="color:${x.R >= 0 ? "var(--good)" : "var(--critical)"}">${fv(x.R)}</td></tr>`).join("")}</table>` : `<div class="empty">No trades.</div>`;
}

window.addEventListener("resize", () => { clearTimeout(window._rt); window._rt = setTimeout(renderDetail, 150); });
async function bootPublic() {
  $("#refresh")?.remove();
  const show = m => {
    const min = Math.max(0, Math.round((Date.now() - Date.parse(m.updated)) / 60000));
    const ago = min < 90 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
    $("#conn").innerHTML = `<span class="dot" style="background:var(--${min < 60 * 13 ? "best" : "warning"})"></span>updated ${ago}`;
  };
  const get = async () => (await fetch("data/meta.json", { cache: "no-cache" })).json();
  let m = await get();
  show(m); S.source = m.views[0].id;
  $("#srcSeg").innerHTML = m.views.map((v, i) => `<button data-v="${esc(v.id)}" class="${i ? "" : "on"}">${esc(v.label)}</button>`).join("");
  loadAll();
  setInterval(async () => { try { const n = await get(); if (n.version !== m.version) loadAll(); m = n; show(m); } catch (e) { } }, 300000);
}
if (PUBLIC) bootPublic(); else { loadStatus(); loadAll(); setInterval(() => { loadStatus(); }, 60000); }
