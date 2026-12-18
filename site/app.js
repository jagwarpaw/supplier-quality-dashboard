/* Supplier Quality EMEA dashboard, Build 1: EMEA overview and supplier scorecard.
   Reads data.json produced by generator/generate.py. No framework, no build step. */
"use strict";

const S = { view: "overview", f: { commodity: "", country: "", criticality: "", owner: "" }, supplier: null };
let D, TODAY, MONTHS, LATEST, SUP;

const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n, d = 0) => n == null || Number.isNaN(n) ? "N/A" : Number(n).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x, d = 1) => x == null || Number.isNaN(x) ? "N/A" : fmt(x * 100, d) + "%";
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const dLabel = d => d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "N/A";
const until = n => n < 0 ? `<span class="late">${-n} days overdue</span>` : n === 0 ? "today" : `in ${n} days`;
const monthLabel = m => new Date(m + "-01").toLocaleString("en-GB", { month: "short", year: "2-digit" });
const bandOf = s => s >= D.meta.settings.bands.green ? "green" : s >= D.meta.settings.bands.amber ? "amber" : "red";
const BAND_LABEL = { green: "Green", amber: "Amber", red: "Red" };
const status = b => `<span class="band ${b}"><i aria-hidden="true"></i>${BAND_LABEL[b]}</span>`;
const NA = `<span class="na">N/A</span>`;
const DOT = `<i class="dot" role="img" aria-label="Needs you" title="Needs you"></i>`;
const sign = n => n == null ? "N/A" : (n > 0 ? "+" : "") + fmt(n);

fetch("data.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(data => {
  D = data;
  TODAY = D.meta.generated_for;
  MONTHS = D.meta.months;
  LATEST = MONTHS[MONTHS.length - 1];
  SUP = Object.fromEntries(D.suppliers.map(s => [s.id, s]));
  $("#asof").textContent = `Data to ${new Date(TODAY).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.`;
  document.querySelectorAll(".rooms button").forEach(b => b.addEventListener("click", () => go(b.dataset.view)));
  route();
  window.addEventListener("hashchange", route);
}).catch(() => {
  $("#main").innerHTML = `<h2>No data</h2><p class="quiet">The data file could not be read, so nothing is shown rather than a guess.</p>`;
});

function route() {
  const h = location.hash.slice(1).split("/");
  if (h[0] === "scorecard" && SUP[h[1]]) { S.supplier = h[1]; go("scorecard"); } else go("overview");
}
function go(view, supplier) {
  S.view = view;
  if (supplier) S.supplier = supplier;
  document.querySelectorAll(".rooms button").forEach(b => b.dataset.view === view ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  document.title = view === "scorecard" && S.supplier ? `${SUP[S.supplier].name} | Supplier Quality EMEA` : "Supply base | Supplier Quality EMEA";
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
    if (s.next_audit <= horizon) expiring.push({ s, what: "Surveillance audit", date: s.next_audit });
  });
  expiring.sort((a, b) => a.date.localeCompare(b.date));

  const cur = D.scorecards.filter(c => c.month === LATEST && ids.has(c.supplier));
  const prev = Object.fromEntries(D.scorecards.filter(c => c.month === MONTHS[n - 1]).map(c => [c.supplier, c]));
  const attention = cur.filter(c => c.band === "red" || (c.band === "amber" && prev[c.supplier]?.band === "green"))
    .sort((a, b) => a.overall - b.overall);
  const driver = c => [["Quality", c.quality], ["Delivery", c.delivery], ["Responsiveness", c.responsiveness]].sort((a, b) => a[1] - b[1])[0][0];

  const fig = (label, value, delta, signal) => `<div class="fg"><div class="l">${label}${signal ? DOT : ""}</div><div class="v">${value}</div><div class="d">${delta || ""}</div></div>`;
  const ppmNow = ppm(n), ppmPrev = ppm(n - 1), otdNow = otd(n), otdPrev = otd(n - 1);
  const late = overdue.length, pastDue = pending.filter(p => p.due < TODAY).length, overdueDates = expiring.filter(e => e.date < TODAY).length;
  $("#main").innerHTML = `
  <div class="figs">
    ${fig("PPM, 3 months", fmt(ppmNow), ppmPrev != null ? `${fmt(ppmPrev)} last month` : "")}
    ${fig("On-time delivery, 3 months", pct(otdNow), otdPrev != null ? `${pct(otdPrev)} last month` : "")}
    ${fig("Open SCARs", open.length, "")}
    ${fig("SCARs late", late, late ? `oldest ${Math.max(...overdue.map(s => days(s.due[s.stage], TODAY)))} days` : "", late > 0)}
    ${fig("PPAPs pending", pending.length, pastDue ? `${pastDue} past due` : "", pastDue > 0)}
    ${fig("Due in 90 days", expiring.length, overdueDates ? `${overdueDates} overdue` : "", overdueDates > 0)}
  </div>
  <div class="grid two">
    <section>
      <h2>Needs attention, ${monthLabel(LATEST)}</h2>
      ${attention.length ? `<div class="scroll paper" tabindex="0"><table><thead><tr><th>Supplier</th><th class="n">Score</th><th class="n">Change</th><th>Band</th><th>Weakest</th></tr></thead><tbody>
        ${attention.map(c => `<tr class="link" data-sid="${c.supplier}" tabindex="0"><td class="wrap">${esc(SUP[c.supplier].name)}<span class="sub">${esc(SUP[c.supplier].commodity)}, ${esc(SUP[c.supplier].country)}</span></td>
          <td class="n">${fmt(c.overall)}</td><td class="n">${sign(c.change)}</td>
          <td>${status(c.band)}</td><td>${driver(c)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="quiet">Nothing needs attention.</p>`}
    </section>
    <section>
      <h2>Certificates and audits, next 90 days</h2>
      ${expiring.length ? `<div class="scroll paper" tabindex="0"><table><thead><tr><th>Supplier</th><th>What</th><th>Date</th><th>When</th></tr></thead><tbody>
        ${expiring.map(e => `<tr class="link" data-sid="${e.s.id}" tabindex="0"><td class="wrap">${esc(e.s.name)}<span class="sub">Criticality ${e.s.criticality}</span></td><td class="wrap">${esc(e.what)}</td><td>${dLabel(e.date)}</td><td>${until(days(TODAY, e.date))}</td></tr>`).join("")}
        </tbody></table></div>` : `<p class="quiet">Nothing due.</p>`}
    </section>
    <section class="chart"><h2>PPM, rolling 3 months</h2><div id="c-ppm"></div></section>
    <section class="chart"><h2>On-time delivery, rolling 3 months</h2><div id="c-otd"></div></section>
  </div>`;
  const last12 = MONTHS.slice(-12), idx = last12.map(m => MONTHS.indexOf(m));
  lineChart($("#c-ppm"), last12, { name: "PPM", values: idx.map(ppm) }, { fmt: v => fmt(v), min: 0 });
  lineChart($("#c-otd"), last12, { name: "On-time delivery", values: idx.map(otd) }, { fmt: v => pct(v), min: null });
  linkRows();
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

  const openScars = scars.filter(x => x.status === "Open");
  const lateScars = openScars.filter(x => x.due[x.stage] < TODAY);
  const latePpaps = ppaps.filter(p => (p.status === "Requested" || p.status === "Under review") && p.due < TODAY);
  const kpi = (label, a, b) => `<tr><td>${label}</td><td class="n">${a}</td><td class="n">${b}</td></tr>`;
  $("#main").innerHTML = `
  <div class="who">
    <div>
      <h1>${esc(s.name)}</h1>
      <p>${esc(s.commodity)}, ${esc(s.country)}. Criticality ${s.criticality}, ${esc(s.status).toLowerCase()}. Owner ${esc(s.owner)}. ${esc(s.id)}</p>
    </div>
    <div class="fg"><div class="l">Score, ${monthLabel(LATEST)}</div><div class="v">${fmt(now.overall)}</div>
      <div class="d">${status(now.band)}${now.change == null ? "" : `, ${sign(now.change)} on last month`}</div></div>
  </div>
  <div class="grid two">
    <section class="chart"><h2>Score, 24 months</h2><div id="c-overall"></div></section>
    <section>
      <h2>KPIs</h2>
      <div class="scroll" tabindex="0"><table><thead><tr><th>KPI</th><th class="n">${monthLabel(LATEST)}</th><th class="n">12-month average</th></tr></thead><tbody>
        ${kpi("PPM, rolling 3 months", fmt(now.ppm_3m), fmt(avg("ppm_3m")))}
        ${kpi("Lot acceptance rate", pct(now.lot_acceptance), pct(avg("lot_acceptance")))}
        ${kpi("On-time delivery, rolling 3 months", pct(now.otd_3m), pct(avg("otd_3m")))}
        ${kpi("NCs in the last 12 months", ncs12.length, `${ncs12.filter(x => x.repeat).length} repeat`)}
      </tbody></table></div>
    </section>
  </div>
  <section class="chart gap"><h2>What drives the score</h2><p class="note">Weights ${settings.weights.quality * 100} / ${settings.weights.delivery * 100} / ${settings.weights.responsiveness * 100}, <span class="warn">placeholders</span></p>
    <div class="grid three"><div id="c-q"></div><div id="c-d"></div><div id="c-r"></div></div></section>
  <div class="grid gap">
    <section>
      <h2>SCARs${lateScars.length ? DOT : ""}</h2><p class="note">${scars.length ? `${openScars.length} open${lateScars.length ? `, ${lateScars.length} late` : ""}, ${scars.length} in 24 months` : "None in 24 months"}</p>
      ${scars.length ? `<div class="scroll paper" tabindex="0"><table><thead><tr><th>SCAR</th><th>Defect</th><th>Issued</th><th>Stage</th><th>Stage due</th><th>When</th></tr></thead><tbody>
        ${[...openScars, ...scars.filter(x => x.status !== "Open")].map(x => {
          const open = x.status === "Open";
          return `<tr><td>${x.id}</td><td>${esc(x.category)}</td><td>${dLabel(x.issued)}</td><td>${stageName[x.stage]}</td><td>${open ? dLabel(x.due[x.stage]) : `${dLabel(x.closed)} (closed)`}</td><td>${open ? until(days(TODAY, x.due[x.stage])) : NA}</td></tr>`;
        }).join("")}</tbody></table></div>` : `<p class="quiet">No SCARs issued.</p>`}
    </section>
    <section>
      <h2>PPAP status by part${latePpaps.length ? DOT : ""}</h2>
      ${ppaps.length ? `<div class="scroll paper" tabindex="0"><table><thead><tr><th>Part</th><th>Reason</th><th>Status</th><th>Due</th><th>Submitted</th><th>Blocks</th></tr></thead><tbody>
        ${ppaps.map(p => `<tr><td>${p.part}</td><td>${p.reason}</td><td>${p.status}</td><td>${dLabel(p.due)}</td><td>${p.submitted ? dLabel(p.submitted) : NA}</td><td class="wrap">${p.blocks ? esc(p.blocks) : NA}</td></tr>`).join("")}</tbody></table></div>` : `<p class="quiet">No PPAPs in 24 months.</p>`}
    </section>
    <section>
      <h2>Certificate and audits${certDays < 0 || s.next_audit < TODAY ? DOT : ""}</h2>
      <p class="note">${esc(s.certificate)} expires ${dLabel(s.certificate_expiry)} (${certDays < 0 ? "expired" : "in " + certDays + " days"}). Next surveillance audit ${dLabel(s.next_audit)}${s.next_audit < TODAY ? `, ${days(s.next_audit, TODAY)} days overdue` : ""}.</p>
      ${audits.length ? `<div class="scroll paper" tabindex="0"><table><thead><tr><th>Date</th><th>Type</th><th>Result</th><th class="n">Major</th><th class="n">Minor</th><th class="n">Observations</th></tr></thead><tbody>
        ${audits.map(a => `<tr><td>${dLabel(a.date)}</td><td>${a.type}</td><td>${a.result}</td><td class="n">${a.major}</td><td class="n">${a.minor}</td><td class="n">${a.observations}</td></tr>`).join("")}</tbody></table></div>` : `<p class="quiet">No audits recorded.</p>`}
    </section>
  </div>`;
  const ms = cards.map(c => c.month);
  lineChart($("#c-overall"), ms, { name: "Score", values: cards.map(c => c.overall) },
    { fmt: v => fmt(v), min: 0, max: 100, rules: [settings.bands.green, settings.bands.amber], band: v => status(bandOf(v)) });
  // three small charts on one scale instead of three colours on one chart: each line is named by its title
  [["c-q", "Quality", "quality"], ["c-d", "Delivery", "delivery"], ["c-r", "Responsiveness", "responsiveness"]].forEach(([id, name, k]) =>
    lineChart($("#" + id), ms, { name, values: cards.map(c => c[k]) }, { fmt: v => fmt(v), min: 0, max: 100, title: `${name}, ${fmt(now[k])}`, h: 130 }));
}

/* ---------------------------------------------------------------- line chart */
// One series, one quiet line (Plutus Holdings). Crosshair and tooltip on a real pointer, a table view for everyone.
function lineChart(el, months, ser, o) {
  const W = el.clientWidth || 480, H = o.h || 200, m = { t: 10, r: o.rules ? 64 : 24, b: 24, l: 44 };
  const all = ser.values.filter(v => v != null);
  let lo = o.min ?? Math.min(...all), hi = o.max ?? Math.max(...all);
  if (o.min == null) { const pad = (hi - lo) * 0.25 || 0.01; lo -= pad; hi += pad; }
  else if (o.max == null) hi = hi * 1.15 || 1;
  const x = i => m.l + (W - m.l - m.r) * (months.length === 1 ? 0.5 : i / (months.length - 1));
  const y = v => m.t + (H - m.t - m.b) * (1 - (v - lo) / (hi - lo));
  const step = Math.ceil(months.length / Math.max(2, Math.floor((W - m.l - m.r) / 64)));
  let svg = `<svg width="${W}" height="${H}" role="img" aria-label="${esc(ser.name)} by month, ${monthLabel(months[0])} to ${monthLabel(months[months.length - 1])}">`;
  [0.5, 1].forEach(t => { const v = lo + (hi - lo) * t; svg += `<line class="grid-l" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${o.fmt(v)}</text>`; });
  svg += `<line class="base" x1="${m.l}" x2="${W - m.r}" y1="${y(lo)}" y2="${y(lo)}"/><text x="${m.l - 8}" y="${y(lo) + 4}" text-anchor="end">${o.fmt(lo)}</text>`;
  (o.rules || []).forEach(r => svg += `<line class="rule" x1="${m.l}" x2="${W - m.r}" y1="${y(r)}" y2="${y(r)}"/><text x="${W - m.r + 8}" y="${y(r) + 4}">${r === D.meta.settings.bands.green ? "Green " : "Amber "}${r}</text>`);
  months.forEach((mo, i) => { if (i % step === (months.length - 1) % step) svg += `<text x="${x(i)}" y="${H - 4}" text-anchor="middle">${monthLabel(mo)}</text>`; });
  const d = ser.values.map((v, i) => v == null ? "" : `${i && ser.values[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  svg += `<path class="ln" d="${d}"/>`;
  const li = ser.values.length - 1;
  if (ser.values[li] != null) svg += `<circle class="pt" cx="${x(li)}" cy="${y(ser.values[li])}" r="3.5"/>`;   // today
  svg += `<line class="xh" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/><circle class="pt hov" r="4" visibility="hidden"/>`;
  svg += `<rect class="hit" x="${m.l - 8}" y="0" width="${W - m.l - m.r + 16}" height="${H}"/></svg>`;
  el.innerHTML = (o.title ? `<h3>${esc(o.title)}</h3>` : "") + svg + `<button type="button" class="toggle" aria-expanded="false">Table</button><div class="tbl" hidden></div>`;
  const root = el.querySelector("svg"), tip = $("#tip"), xh = root.querySelector(".xh"), hv = root.querySelector(".hov"), hit = root.querySelector(".hit");
  hit.addEventListener("pointermove", ev => {
    if (ev.pointerType !== "mouse") return;
    const r = root.getBoundingClientRect(), px = ev.clientX - r.left;
    const i = Math.max(0, Math.min(li, Math.round((px - m.l) / ((W - m.l - m.r) / (li || 1)))));
    const v = ser.values[i];
    xh.setAttribute("x1", x(i)); xh.setAttribute("x2", x(i)); xh.setAttribute("visibility", "visible");
    if (v == null) hv.setAttribute("visibility", "hidden"); else { hv.setAttribute("cx", x(i)); hv.setAttribute("cy", y(v)); hv.setAttribute("visibility", "visible"); }
    tip.innerHTML = `<b>${monthLabel(months[i])}</b><br>${esc(ser.name)} ${o.fmt(v)}` + (o.band && v != null ? `<br>${o.band(v)}` : "");
    tip.hidden = false; tip.style.left = (ev.clientX + 14) + "px"; tip.style.top = (ev.clientY - 10) + "px";
  });
  hit.addEventListener("pointerleave", () => { tip.hidden = true; xh.setAttribute("visibility", "hidden"); hv.setAttribute("visibility", "hidden"); });
  const btn = el.querySelector(".toggle"), tbl = el.querySelector(".tbl");
  btn.addEventListener("click", () => {
    tbl.hidden = !tbl.hidden; btn.textContent = tbl.hidden ? "Table" : "Hide table"; btn.setAttribute("aria-expanded", String(!tbl.hidden));
    tbl.innerHTML = `<table><thead><tr><th>Month</th><th class="n">${esc(ser.name)}</th></tr></thead><tbody>${
      months.map((mo, i) => `<tr><td>${monthLabel(mo)}</td><td class="n">${o.fmt(ser.values[i])}</td></tr>`).join("")}</tbody></table>`;
  });
}

function linkRows() {
  document.querySelectorAll("tr.link").forEach(tr => {
    tr.addEventListener("click", () => go("scorecard", tr.dataset.sid));
    tr.addEventListener("keydown", e => { if (e.key === "Enter") go("scorecard", tr.dataset.sid); });
  });
}

let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(render, 150); });
