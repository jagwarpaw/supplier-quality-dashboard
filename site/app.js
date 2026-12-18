/* Supplier Quality EMEA dashboard, Build 1: EMEA overview and supplier scorecard.
   Reads data.json produced by generator/generate.py. No framework, no build step. */
"use strict";

const S = { view: "overview", f: { commodity: "", country: "", criticality: "", owner: "" }, supplier: null };
let D, TODAY, MONTHS, LATEST, SUP;

const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n, d = 0) => n == null || Number.isNaN(n) ? "No data" : Number(n).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x, d = 1) => x == null || Number.isNaN(x) ? "No data" : fmt(x * 100, d) + "%";
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const monthLabel = m => new Date(m + "-01").toLocaleString("en-GB", { month: "short", year: "2-digit" });
const bandOf = s => s >= D.meta.settings.bands.green ? "green" : s >= D.meta.settings.bands.amber ? "amber" : "red";
const BAND_LABEL = { green: "Green", amber: "Amber", red: "Red" };
const status = b => `<span class="status ${b}"><i></i>${BAND_LABEL[b]}</span>`;

fetch("data.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(data => {
  D = data;
  TODAY = D.meta.generated_for;
  MONTHS = D.meta.months;
  LATEST = MONTHS[MONTHS.length - 1];
  SUP = Object.fromEntries(D.suppliers.map(s => [s.id, s]));
  $("#asof").textContent = `Data to ${new Date(TODAY).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} · scores for ${monthLabel(LATEST)}`;
  document.querySelectorAll("nav button").forEach(b => b.addEventListener("click", () => go(b.dataset.view)));
  const h = location.hash.slice(1).split("/");
  if (h[0] === "scorecard" && SUP[h[1]]) { S.supplier = h[1]; go("scorecard"); } else go("overview");
}).catch(() => {
  $("#main").innerHTML = `<div class="card"><h2>No data</h2><p class="hint">The data file could not be read, so nothing is shown rather than a guess.</p></div>`;
});

function go(view, supplier) {
  S.view = view;
  if (supplier) S.supplier = supplier;
  document.querySelectorAll("nav button").forEach(b => b.toggleAttribute("aria-current", b.dataset.view === view) || b.removeAttribute("aria-current"));
  document.querySelectorAll("nav button").forEach(b => b.dataset.view === view ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  history.replaceState(null, "", view === "scorecard" && S.supplier ? `#scorecard/${S.supplier}` : "#overview");
  renderFilters();
  render();
}

/* ---------------------------------------------------------------- filters */
function inScope(sid) {
  const s = SUP[sid], f = S.f;
  return (!f.commodity || s.commodity === f.commodity) && (!f.country || s.country === f.country) &&
    (!f.criticality || s.criticality === f.criticality) && (!f.owner || s.owner === f.owner);
}
function renderFilters() {
  const opts = k => [...new Set(D.suppliers.map(s => s[k]))].sort();
  const sel = (k, label) => `<label>${label}<select data-k="${k}"><option value="">All</option>${opts(k).map(v =>
    `<option ${S.f[k] === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
  let html = sel("commodity", "Commodity") + sel("country", "Country") + sel("criticality", "Criticality") + sel("owner", "Owner SQE");
  if (S.view === "scorecard") {
    const list = D.suppliers.filter(s => inScope(s.id));
    if (!list.find(s => s.id === S.supplier)) S.supplier = (list[0] || D.suppliers[0]).id;
    html = `<label>Supplier<select data-k="supplier">${list.map(s => `<option value="${s.id}" ${s.id === S.supplier ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>` + html;
  }
  $("#filters").innerHTML = html;
  $("#filters").querySelectorAll("select").forEach(el => el.addEventListener("change", () => {
    if (el.dataset.k === "supplier") { S.supplier = el.value; history.replaceState(null, "", `#scorecard/${S.supplier}`); }
    else S.f[el.dataset.k] = el.value;
    renderFilters(); render();
  }));
}
function render() { S.view === "overview" ? renderOverview() : renderScorecard(); }

/* ---------------------------------------------------------------- overview */
function renderOverview() {
  const ids = new Set(D.suppliers.filter(s => inScope(s.id)).map(s => s.id));
  const rec = D.receipts.filter(r => ids.has(r.supplier));
  const byMonth = {};
  rec.forEach(r => { const m = r.date.slice(0, 7); (byMonth[m] ||= []).push(r); });
  const win = (i) => [i - 2, i - 1, i].filter(k => k >= 0).flatMap(k => byMonth[MONTHS[k]] || []);
  const ppm = i => { const w = win(i), q = w.reduce((a, r) => a + r.qty, 0); return q ? w.reduce((a, r) => a + r.rejected, 0) / q * 1e6 : null; };
  const otd = i => { const w = win(i); return w.length ? w.filter(r => r.on_time).length / w.length : null; };
  const n = MONTHS.length - 1;

  const scars = D.scars.filter(s => ids.has(s.supplier));
  const open = scars.filter(s => s.status === "Open");
  const overdue = open.filter(s => s.due[s.stage] < TODAY);
  const pending = D.ppaps.filter(p => ids.has(p.supplier) && (p.status === "Requested" || p.status === "Under review"));
  const horizon = new Date(new Date(TODAY).getTime() + 90 * 86400000).toISOString().slice(0, 10);
  const expiring = [];
  D.suppliers.filter(s => ids.has(s.id)).forEach(s => {
    if (s.certificate_expiry <= horizon) expiring.push({ s, what: `${s.certificate} certificate expires`, date: s.certificate_expiry });
    if (s.next_audit <= horizon) expiring.push({ s, what: s.next_audit < TODAY ? "Surveillance audit overdue" : "Surveillance audit due", date: s.next_audit });
  });
  expiring.sort((a, b) => a.date.localeCompare(b.date));

  const cur = D.scorecards.filter(c => c.month === LATEST && ids.has(c.supplier));
  const prev = Object.fromEntries(D.scorecards.filter(c => c.month === MONTHS[n - 1]).map(c => [c.supplier, c]));
  const attention = cur.filter(c => c.band === "red" || (c.band === "amber" && prev[c.supplier]?.band === "green"))
    .sort((a, b) => a.overall - b.overall);
  const driver = c => [["Quality", c.quality], ["Delivery", c.delivery], ["Responsiveness", c.responsiveness]].sort((a, b) => a[1] - b[1])[0][0];

  const tile = (label, value, delta) => `<div class="card tile"><div class="label">${label}</div><div class="value">${value}</div><div class="delta">${delta || "&nbsp;"}</div></div>`;
  const ppmNow = ppm(n), ppmPrev = ppm(n - 1), otdNow = otd(n), otdPrev = otd(n - 1);
  $("#main").innerHTML = `
  <div class="grid tiles">
    ${tile("Supplier PPM, rolling 3 months", fmt(ppmNow), ppmPrev != null ? `${ppmNow >= ppmPrev ? "up" : "down"} from ${fmt(ppmPrev)} last month` : "")}
    ${tile("On-time delivery, rolling 3 months", pct(otdNow), otdPrev != null ? `${pct(otdPrev)} last month` : "")}
    ${tile("Open SCARs", open.length, `${scars.length} issued in 24 months`)}
    ${tile("SCARs overdue at current stage", overdue.length, overdue.length ? `oldest ${Math.max(...overdue.map(s => days(s.due[s.stage], TODAY)))} days late` : "none late")}
    ${tile("PPAPs pending", pending.length, `${pending.filter(p => p.due < TODAY).length} past due date`)}
    ${tile("Due in the next 90 days", expiring.length, "certificates and audits")}
  </div>
  <div class="grid two gap-top">
    <div class="card">
      <h2>Needs attention in ${monthLabel(LATEST)}</h2>
      <p class="hint">Red suppliers, and suppliers that dropped from green to amber this month. Click a row for the scorecard.</p>
      ${attention.length ? `<table><thead><tr><th>Supplier</th><th>Commodity</th><th class="num">Score</th><th class="num">Change</th><th>Band</th><th>Weakest</th></tr></thead><tbody>
        ${attention.map(c => `<tr class="link" data-sid="${c.supplier}"><td class="wrap">${esc(SUP[c.supplier].name)}<br><span class="hint">${esc(SUP[c.supplier].country)}</span></td>
          <td>${esc(SUP[c.supplier].commodity)}</td><td class="num">${fmt(c.overall)}</td><td class="num">${c.change == null ? "No data" : (c.change > 0 ? "+" : "") + fmt(c.change)}</td>
          <td>${status(c.band)}</td><td>${driver(c)}</td></tr>`).join("")}</tbody></table>` : `<p class="empty">No supplier is red or newly amber in this selection.</p>`}
    </div>
    <div class="card">
      <h2>Certificates and audits due in the next 90 days</h2>
      <p class="hint">Sorted by date. Overdue items first.</p>
      ${expiring.length ? `<table><thead><tr><th>Supplier</th><th>What</th><th>Date</th><th class="num">Days</th></tr></thead><tbody>
        ${expiring.map(e => `<tr class="link" data-sid="${e.s.id}"><td class="wrap">${esc(e.s.name)} <span class="hint">(${e.s.criticality})</span></td><td>${esc(e.what)}</td><td>${e.date}</td><td class="num">${days(TODAY, e.date)}</td></tr>`).join("")}
        </tbody></table>` : `<p class="empty">Nothing due in this selection.</p>`}
    </div>
    <div class="card"><h2>Supplier PPM, rolling 3 months</h2><p class="hint">Last 12 months, all suppliers in the selection.</p><div id="c-ppm"></div></div>
    <div class="card"><h2>On-time delivery, rolling 3 months</h2><p class="hint">Last 12 months, all suppliers in the selection.</p><div id="c-otd"></div></div>
  </div>`;
  const last12 = MONTHS.slice(-12), idx = last12.map(m => MONTHS.indexOf(m));
  lineChart($("#c-ppm"), last12, [{ name: "PPM", color: "var(--series-1)", values: idx.map(ppm) }], { fmt: v => fmt(v), min: 0 });
  lineChart($("#c-otd"), last12, [{ name: "On-time delivery", color: "var(--series-1)", values: idx.map(otd) }], { fmt: v => pct(v), min: null });
  document.querySelectorAll("tr.link").forEach(tr => tr.addEventListener("click", () => go("scorecard", tr.dataset.sid)));
}

/* ---------------------------------------------------------------- scorecard */
function renderScorecard() {
  const s = SUP[S.supplier];
  const cards = D.scorecards.filter(c => c.supplier === s.id);
  const now = cards[cards.length - 1];
  const last12 = cards.slice(-12);
  const avg = k => last12.reduce((a, c) => a + c[k], 0) / last12.length;
  const scars = D.scars.filter(x => x.supplier === s.id).sort((a, b) => b.issued.localeCompare(a.issued));
  const ppaps = D.ppaps.filter(p => p.supplier === s.id).sort((a, b) => b.requested.localeCompare(a.requested));
  const audits = D.audits.filter(a => a.supplier === s.id).sort((a, b) => b.date.localeCompare(a.date));
  const ncs12 = D.ncs.filter(x => x.supplier === s.id && days(x.date, TODAY) <= 365);
  const certDays = days(TODAY, s.certificate_expiry);
  const stageName = { containment: "Containment", root_cause: "Root cause", corrective_action: "Corrective action", effectiveness: "Effectiveness check", closed: "Closed" };
  const settings = D.meta.settings;

  $("#main").innerHTML = `
  <div class="card">
    <div class="sc-head">
      <div class="sc-id">
        <h2 class="sc-name">${esc(s.name)}</h2>
        <p class="hint flush">${esc(s.id)} · ${esc(s.country)} · ${esc(s.commodity)} · criticality ${s.criticality} · ${esc(s.status)} · owner ${esc(s.owner)}</p>
        ${s.story ? `<p class="story">Planted story in the fictional data: ${esc(s.story)}</p>` : ""}
      </div>
      <div class="tile sc-score"><div class="label">Overall score, ${monthLabel(LATEST)}</div>
        <div class="value">${fmt(now.overall)}</div><div>${status(now.band)} <span class="delta">${now.change == null ? "" : (now.change > 0 ? "+" : "") + fmt(now.change) + " vs last month"}</span></div></div>
    </div>
  </div>
  <div class="grid two gap-top">
    <div class="card"><h2>Overall score</h2><p class="hint">24 months. Dashed lines are the band limits (green ${settings.bands.green}, amber ${settings.bands.amber}).</p><div id="c-overall"></div></div>
    <div class="card"><h2>What drives the score</h2><p class="hint">Weights ${settings.weights.quality * 100} / ${settings.weights.delivery * 100} / ${settings.weights.responsiveness * 100}, placeholders until confirmed.</p><div id="c-sub"></div></div>
    <div class="card">
      <h2>KPIs</h2><p class="hint">${monthLabel(LATEST)} against the 12-month average.</p>
      <table><thead><tr><th>KPI</th><th class="num">${monthLabel(LATEST)}</th><th class="num">12-month avg</th></tr></thead><tbody>
        <tr><td>PPM, rolling 3 months</td><td class="num">${fmt(now.ppm_3m)}</td><td class="num">${fmt(avg("ppm_3m"))}</td></tr>
        <tr><td>Lot acceptance rate</td><td class="num">${pct(now.lot_acceptance)}</td><td class="num">${pct(avg("lot_acceptance"))}</td></tr>
        <tr><td>On-time delivery, rolling 3 months</td><td class="num">${pct(now.otd_3m)}</td><td class="num">${pct(avg("otd_3m"))}</td></tr>
        <tr><td>Quality score</td><td class="num">${fmt(now.quality)}</td><td class="num">${fmt(avg("quality"))}</td></tr>
        <tr><td>Delivery score</td><td class="num">${fmt(now.delivery)}</td><td class="num">${fmt(avg("delivery"))}</td></tr>
        <tr><td>Responsiveness score</td><td class="num">${fmt(now.responsiveness)}</td><td class="num">${fmt(avg("responsiveness"))}</td></tr>
        <tr><td>NCs in the last 12 months</td><td class="num" colspan="2">${ncs12.length} (${ncs12.filter(x => x.repeat).length} repeat)</td></tr>
      </tbody></table>
    </div>
    <div class="card">
      <h2>Certificate and audits</h2>
      <p class="hint">${esc(s.certificate)}, expires ${s.certificate_expiry} (${certDays < 0 ? "expired" : certDays + " days"}). Next surveillance audit ${s.next_audit}.</p>
      ${audits.length ? `<table><thead><tr><th>Date</th><th>Type</th><th>Result</th><th class="num">Major</th><th class="num">Minor</th><th class="num">Obs.</th></tr></thead><tbody>
        ${audits.map(a => `<tr><td>${a.date}</td><td>${a.type}</td><td>${a.result}</td><td class="num">${a.major}</td><td class="num">${a.minor}</td><td class="num">${a.observations}</td></tr>`).join("")}</tbody></table>` : `<p class="empty">No audits recorded.</p>`}
    </div>
    <div class="card">
      <h2>SCARs</h2><p class="hint">${scars.length ? `${scars.filter(x => x.status === "Open").length} open of ${scars.length} in 24 months. Open first.` : "None in 24 months."}</p>
      ${scars.length ? `<table><thead><tr><th>SCAR</th><th>Defect</th><th>Issued</th><th>Stage</th><th>Stage due</th><th class="num">Days late</th></tr></thead><tbody>
        ${[...scars.filter(x => x.status === "Open"), ...scars.filter(x => x.status !== "Open")].map(x => {
          const late = x.status === "Open" ? Math.max(0, days(x.due[x.stage], TODAY)) : null;
          return `<tr><td>${x.id}</td><td>${esc(x.category)}</td><td>${x.issued}</td><td>${stageName[x.stage]}</td><td>${x.status === "Open" ? x.due[x.stage] : x.closed}</td><td class="num">${late == null ? "" : late || "on time"}</td></tr>`;
        }).join("")}</tbody></table>` : `<p class="empty">No SCARs issued.</p>`}
    </div>
    <div class="card">
      <h2>PPAP status by part</h2><p class="hint">Most recent first.</p>
      ${ppaps.length ? `<table><thead><tr><th>Part</th><th>Reason</th><th>Status</th><th>Due</th><th>Submitted</th><th>Blocks</th></tr></thead><tbody>
        ${ppaps.map(p => `<tr><td>${p.part}</td><td>${p.reason}</td><td>${p.status}</td><td>${p.due}</td><td>${p.submitted || "Not yet"}</td><td>${esc(p.blocks || "")}</td></tr>`).join("")}</tbody></table>` : `<p class="empty">No PPAPs in 24 months.</p>`}
    </div>
  </div>`;
  const ms = cards.map(c => c.month);
  lineChart($("#c-overall"), ms, [{ name: "Overall", color: "var(--series-1)", values: cards.map(c => c.overall) }],
    { fmt: v => fmt(v), min: 0, max: 100, rules: [settings.bands.green, settings.bands.amber], band: v => status(bandOf(v)) });
  lineChart($("#c-sub"), ms, [
    { name: "Quality", color: "var(--series-1)", values: cards.map(c => c.quality) },
    { name: "Delivery", color: "var(--series-2)", values: cards.map(c => c.delivery) },
    { name: "Responsiveness", color: "var(--series-3)", values: cards.map(c => c.responsiveness) },
  ], { fmt: v => fmt(v), min: 0, max: 100, legend: true });
}

/* ---------------------------------------------------------------- line chart */
function lineChart(el, months, series, o) {
  const W = el.clientWidth || 480, H = 200, m = { t: 10, r: series.length > 1 ? 104 : (o.rules ? 64 : 28), b: 24, l: 44 };
  const all = series.flatMap(s => s.values).filter(v => v != null);
  let lo = o.min ?? Math.min(...all), hi = o.max ?? Math.max(...all);
  if (o.min == null) { const pad = (hi - lo) * 0.25 || 0.01; lo -= pad; hi += pad; }
  else if (o.max == null) hi = hi * 1.15 || 1;
  const x = i => m.l + (W - m.l - m.r) * (months.length === 1 ? 0.5 : i / (months.length - 1));
  const y = v => m.t + (H - m.t - m.b) * (1 - (v - lo) / (hi - lo));
  const ticks = [0, 0.5, 1].map(t => lo + (hi - lo) * t);
  const step = Math.ceil(months.length / Math.max(2, Math.floor((W - m.l - m.r) / 64)));
  let svg = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(series.map(s => s.name).join(", "))} by month">`;
  ticks.forEach(t => svg += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}" stroke="var(--grid)"/><text x="${m.l - 6}" y="${y(t) + 4}" text-anchor="end">${o.fmt(t)}</text>`);
  (o.rules || []).forEach(r => svg += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(r)}" y2="${y(r)}" stroke="var(--text-secondary)" stroke-dasharray="3 4" opacity=".6"/><text x="${W - m.r + 6}" y="${y(r) + 4}">${r === D.meta.settings.bands.green ? "green " : "amber "}${r}</text>`);
  months.forEach((mo, i) => { if (i % step === (months.length - 1) % step) svg += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${monthLabel(mo)}</text>`; });
  series.forEach(s => {
    const d = s.values.map((v, i) => v == null ? "" : `${i && s.values[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  });
  if (series.length > 1) {   // direct labels at line ends, nudged apart
    const ends = series.map(s => ({ s, yy: y(s.values[s.values.length - 1]) })).sort((a, b) => a.yy - b.yy);
    for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 13) ends[i].yy = ends[i - 1].yy + 13;
    ends.forEach(e => svg += `<text x="${W - m.r + 6}" y="${e.yy + 4}" class="end-label">${esc(e.s.name)}</text>`);
  }
  svg += `<line class="xh" y1="${m.t}" y2="${H - m.b}" stroke="var(--text-secondary)" opacity="0" />`;
  series.forEach((s, k) => svg += `<circle class="dot${k}" r="4" fill="${s.color}" stroke="var(--surface-1)" stroke-width="2" opacity="0"/>`);
  svg += `<rect x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}" fill="transparent"/></svg>`;
  el.innerHTML = (o.legend ? `<div class="legend">${series.map(s => `<span class="key s${series.indexOf(s) + 1}">${esc(s.name)}</span>`).join("")}</div>` : "") + svg +
    `<button class="toggle">Show as table</button><div class="tbl" hidden></div>`;
  const root = el.querySelector("svg"), tip = $("#tip"), xh = root.querySelector(".xh");
  root.querySelector("rect").addEventListener("mousemove", ev => {
    const r = root.getBoundingClientRect(), px = ev.clientX - r.left;
    const i = Math.max(0, Math.min(months.length - 1, Math.round((px - m.l) / ((W - m.l - m.r) / (months.length - 1 || 1)))));
    xh.setAttribute("x1", x(i)); xh.setAttribute("x2", x(i)); xh.setAttribute("opacity", ".5");
    series.forEach((s, k) => { const c = root.querySelector(".dot" + k); const v = s.values[i];
      if (v == null) c.setAttribute("opacity", 0); else { c.setAttribute("cx", x(i)); c.setAttribute("cy", y(v)); c.setAttribute("opacity", 1); } });
    tip.innerHTML = `<b>${monthLabel(months[i])}</b><br>` + series.map(s => `${esc(s.name)}: ${o.fmt(s.values[i])}`).join("<br>") +
      (o.band && series[0].values[i] != null ? `<br>${o.band(series[0].values[i])}` : "");
    tip.style.display = "block"; tip.style.left = (ev.clientX + 14) + "px"; tip.style.top = (ev.clientY - 10) + "px";
  });
  root.querySelector("rect").addEventListener("mouseleave", () => { tip.style.display = "none"; xh.setAttribute("opacity", 0);
    series.forEach((s, k) => root.querySelector(".dot" + k).setAttribute("opacity", 0)); });
  const btn = el.querySelector(".toggle"), tbl = el.querySelector(".tbl");
  btn.addEventListener("click", () => {
    tbl.hidden = !tbl.hidden; btn.textContent = tbl.hidden ? "Show as table" : "Hide table";
    tbl.innerHTML = `<table><thead><tr><th>Month</th>${series.map(s => `<th class="num">${esc(s.name)}</th>`).join("")}</tr></thead><tbody>${
      months.map((mo, i) => `<tr><td>${monthLabel(mo)}</td>${series.map(s => `<td class="num">${o.fmt(s.values[i])}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  });
}

let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(render, 150); });
