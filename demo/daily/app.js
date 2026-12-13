"use strict";
/* ───────── デイリーボード：日付の移動・出席簿・日誌・園日誌・家庭での様子・その日の連絡 ───────── */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const WK = ["日", "月", "火", "水", "木", "金", "土"];
const dLabel = iso => { const d = new Date(iso + "T00:00:00"); return `${d.getMonth() + 1}月${d.getDate()}日（${WK[d.getDay()]}）`; };
const tmText = t => (t ? t.replace(/^0(\d)/, "$1") : "");
const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const nowAt = () => `${todayISO()}T${nowHM()}`;
let toastTimer;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2400); }
function dialog({ title, html, buttons }) {
  const el = document.createElement("div");
  el.className = "dialog-backdrop";
  el.innerHTML = `<div class="dialog" role="alertdialog" aria-modal="true"><h3>${title}</h3><div class="dbody">${html}</div>
    <div class="btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ""}" data-i="${i}">${b.label}</button>`).join("")}</div></div>`;
  document.body.appendChild(el);
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-i]");
    if (!b && e.target !== el) return;
    el.remove();
    if (b) buttons[b.dataset.i].onClick?.();
  });
}

const TABS = [
  { key: "att", label: "出席簿・日誌" },
  { key: "home", label: "家庭での様子" },
  { key: "health", label: "健康チェック" },
  { key: "meal", label: "食事状況" },
];
const ui = { date: todayISO(), tab: "att", cls: DAILY_STAFF.cls, homeFilter: "all", hcFilter: "all", meal: "lunch", sideOpen: false };
(() => {
  const p = new URLSearchParams(location.hash.slice(1));
  if (/^\d{4}-\d{2}-\d{2}$/.test(p.get("d") || "")) ui.date = p.get("d");
  if (TABS.some(t => t.key === p.get("t"))) ui.tab = p.get("t");
  if (p.get("c") && (p.get("c") === "all" || C[p.get("c")])) ui.cls = p.get("c");
})();
const syncHash = () => history.replaceState(null, "", `#t=${ui.tab}&d=${ui.date}&c=${ui.cls}`);

/* ───────── 日付・タブ・クラス ───────── */
function renderHead() {
  const t = todayISO(), isToday = ui.date === t, rel = ui.date === addDays(t, -1) ? "昨日" : ui.date === addDays(t, 1) ? "明日" : isToday ? "今日" : "";
  $("#dayhead").innerHTML = `
    <div class="dnav">
      <button class="nav" data-step="-1" aria-label="前の日"><svg viewBox="0 0 12 20"><path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>前日</span></button>
      <label class="dpick"><span class="dl">${dLabel(ui.date)}</span>${rel ? `<span class="rel ${isToday ? "on" : ""}">${rel}</span>` : ""}
        <input type="date" id="datePick" value="${ui.date}" aria-label="日付を選ぶ"></label>
      <button class="nav" data-step="1" aria-label="次の日"><span>翌日</span><svg viewBox="0 0 12 20"><path d="M2 2l8 8-8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <button class="btn today" id="toToday" ${isToday ? "disabled" : ""}>今日</button>
    </div>
    <select id="clsSel" class="sel" aria-label="クラス"><option value="all" ${ui.cls === "all" ? "selected" : ""}>全クラス</option>${CLASSES.map(c => `<option value="${c.id}" ${ui.cls === c.id ? "selected" : ""}>${c.name}</option>`).join("")}</select>`;
  $("#tabs").innerHTML = TABS.map(x => `<button class="${ui.tab === x.key ? "on" : ""}" data-tab="${x.key}">${x.label}</button>`).join("");
}
function go(iso) { ui.date = iso; renderAll(); }
$("#dayhead").addEventListener("click", e => {
  const s = e.target.closest("[data-step]");
  if (s) go(addDays(ui.date, +s.dataset.step));
  if (e.target.closest("#toToday")) go(todayISO());
});
$("#dayhead").addEventListener("change", e => {
  if (e.target.id === "datePick" && e.target.value) go(e.target.value);
  if (e.target.id === "clsSel") { ui.cls = e.target.value; renderAll(); }
});
$("#tabs").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b) { ui.tab = b.dataset.tab; renderAll(); } });
addEventListener("keydown", e => {
  if (e.target.closest("input, textarea, select") || $(".backdrop") || $(".dialog-backdrop")) return;
  if (e.key === "ArrowLeft") go(addDays(ui.date, -1));
  if (e.key === "ArrowRight") go(addDays(ui.date, 1));
});

/* ───────── その日の保護者からの連絡（右側） ───────── */
function msgLine(m) {
  const f = m.f;
  switch (m.type) {
    case "absence": return `${f.reason}${symText(f)}${f.dateFrom !== f.dateTo ? `・${Number(f.dateFrom.slice(8))}日〜${Number(f.dateTo.slice(8))}日` : ""}`;
    case "late": return `${tmText(f.time)}ごろ登園${rsn(f.reason)}`;
    case "leaveEarly": return `${tmText(f.time)} お迎え${rsn(f.reason)}`;
    case "pickup": return `${tmText(f.time)} ${f.who}がお迎え`;
    default: return m.body;
  }
}
function renderSide() {
  const list = MESSAGES.filter(m => msgOn(m, ui.date) && K[m.kid] && (ui.cls === "all" || K[m.kid].cls === ui.cls))
    .sort((a, b) => (!!a.confirmed - !!b.confirmed) || a.sentAt.localeCompare(b.sentAt));
  const un = list.filter(m => !m.confirmed).length;
  $("#side").classList.toggle("open", ui.sideOpen);
  $("#side").innerHTML = `
    <button class="side-head" id="sideToggle" aria-expanded="${ui.sideOpen}">
      <img src="../icons/svg/parent-messages.svg" alt=""><b>保護者からの連絡</b><span class="cnt">${list.length}件</span>${un ? `<span class="un">未承認 ${un}</span>` : ""}<span class="chev">▾</span></button>
    <div class="side-body">
      ${list.map(m => { const t = MSG_TYPES[m.type], k = K[m.kid];
        return `<a class="msg" href="../messages/#${m.id}">
          <div class="m1"><span class="mt" style="background:${t.soft};color:${t.text}">${t.label}</span><b>${esc(k.name)}</b><small>${C[k.cls].name}</small><span class="st ${m.confirmed ? "ok" : "ng"}">${m.confirmed ? "✓ 承認済み" : "未承認"}</span></div>
          <div class="m2">${esc(msgLine(m))}</div>
          ${["absence", "late", "leaveEarly", "pickup"].includes(m.type) && m.body ? `<div class="m3">${esc(m.body)}</div>` : ""}</a>`; }).join("")
        || `<div class="none-box">${ui.cls === "all" ? "" : C[ui.cls].name + "への"}この日の連絡はありません</div>`}
      <a class="all-link" href="../messages/">保護者からの連絡をすべて見る ›</a>
    </div>`;
}
$("#side").addEventListener("click", e => { if (e.target.closest("#sideToggle")) { ui.sideOpen = !ui.sideOpen; renderSide(); } });

/* ───────── 出席簿・日誌 ───────── */
const kidsInScope = () => enrolledKids(ui.cls);
function statCard(c) {
  return `<div class="stats">
    <div class="big"><b>${c.came}</b><span>/ ${c.total}名 登園</span></div>
    <div class="bar">${[["present", c.present], ["late", c.late], ["early", c.early], ["absent", c.absent]].map(([k, n]) => n ? `<i class="${ATT[k].cls}" style="width:${(n / c.total) * 100}%"></i>` : "").join("")}</div>
    <div class="legend"><span><i class="green"></i>出席 ${c.present}</span><span><i class="orange"></i>遅刻 ${c.late}</span><span><i class="purple"></i>早退 ${c.early}</span><span><i class="red"></i>欠席 ${c.absent}</span><span><i class="gray"></i>未登園 ${c.none}</span></div>
  </div>`;
}
function attRow(k) {
  const a = attOf(k.id, ui.date), cc = C[k.cls];
  return `<div class="arow st-${a.st}" data-kid="${k.id}">
    <div class="who"><span class="av" style="background:${cc.color}">${esc(k.name.split(" ")[1]?.[0] || k.name[0])}</span>
      <div><b>${esc(k.name)}</b><small>${ui.cls === "all" ? cc.name + "・" : ""}${esc(k.nintei || "")}</small>${a.hint ? `<div class="hint-msg">${esc(a.hint)}</div>` : ""}</div></div>
    <div class="segs">${["present", "late", "early", "absent"].map(s => `<button class="${a.st === s ? "on " + ATT[s].cls : ""}" data-st="${s}">${ATT[s].label}</button>`).join("")}</div>
    <div class="times"><label><span>登園</span><input type="time" data-f="in" value="${a.in || ""}" ${a.st === "absent" ? "disabled" : ""}></label>
      <label><span>降園</span><input type="time" data-f="out" value="${a.out || ""}" ${a.st === "absent" ? "disabled" : ""}></label></div>
    <input class="note" data-f="note" value="${esc(a.note || "")}" placeholder="${a.st === "absent" ? "欠席の理由" : "備考"}">
  </div>`;
}
function renderAtt() {
  const iso = ui.date, day = getDay(iso), closed = closedReason(iso), w = day.weather || {};
  const c = attSummary(iso, ui.cls), en = day.en?.values;
  const future = iso > todayISO();
  let html = `<div class="card top-card">
    <div class="wx"><div class="lb">天気</div>
      <div class="wchips">${WEATHERS.map(x => `<button class="${w.w === x ? "on" : ""}" data-w="${x}">${x}</button>`).join("")}</div>
      <label class="num"><span>気温</span><input type="number" inputmode="decimal" data-wf="temp" value="${esc(w.temp || "")}"><em>℃</em></label>
      <label class="num"><span>湿度</span><input type="number" inputmode="numeric" data-wf="hum" value="${esc(w.hum || "")}"><em>%</em></label>
    </div>
    ${statCard(c)}
    <div class="en-box"><div><b>園日誌</b><small>${en ? `作成済み・${esc(day.en.by)}（${tmText(day.en.at.slice(11))}）` : "まだ作成していません"}</small></div>
      <button class="btn ${en ? "" : "primary"}" id="openEn">${en ? "園日誌を開く" : "園日誌を作成"}</button></div>
  </div>`;
  if (closed) html += `<div class="card closed-card">${esc(closed)}のため休園日です。</div>`;
  else {
    if (future) html += `<div class="card info-card">先の日付です。欠席・遅刻の連絡が届いている子は、自動で表示しています。</div>`;
    const groups = ui.cls === "all" ? CLASSES.map(cc => [cc, enrolledKids(cc.id)]) : [[C[ui.cls], kidsInScope()]];
    html += `<div class="card">
      <div class="card-h"><h3>出席簿</h3><span class="spacer"></span>${c.none && !future ? `<button class="btn small" id="allPresent">未登園の${c.none}名を出席にする</button>` : ""}</div>
      ${groups.map(([cc, kids]) => `${ui.cls === "all" ? `<div class="grp"><i style="background:${cc.color}"></i>${cc.name}<small>${(s => `${s.came}/${s.total}名`)(attSummary(iso, cc.id))}</small></div>` : ""}${kids.map(attRow).join("")}`).join("")}
    </div>`;
    if (ui.cls === "all") html += `<div class="card info-card">クラスを選ぶと、そのクラスの日誌を書けます。</div>`;
    else {
      const d = day.diary?.[ui.cls] || {};
      html += `<div class="card diary">
        <div class="card-h"><h3>${C[ui.cls].name}の日誌</h3><span class="saved" id="dSaved">${d.by ? `${esc(d.by)}・${tmText(d.at?.slice(11))} 保存` : ""}</span></div>
        <label>主な活動<textarea data-d="activity" rows="3" placeholder="例：午前 園庭で鬼ごっこ／午後 リース作り">${esc(d.activity || "")}</textarea></label>
        <label>子どもの様子<textarea data-d="sugata" rows="4" placeholder="活動の中で見られた姿、育ちなど">${esc(d.sugata || "")}</textarea></label>
        <label>けが・体調・特記事項<textarea data-d="note" rows="2" placeholder="けがや体調不良、保護者に伝えたことなど">${esc(d.note || "")}</textarea></label>
        <label>反省・評価<textarea data-d="reflect" rows="2" placeholder="明日に生かしたいこと">${esc(d.reflect || "")}</textarea></label>
        <p class="hint">入力すると自動で保存されます。日誌の内容は園日誌の「主な活動」「けが」に自動で入ります。</p>
      </div>`;
    }
  }
  $("#main").innerHTML = html;
}
let saveTimer;
function saved(msg = "✓ 保存しました") { clearTimeout(saveTimer); saveTimer = setTimeout(() => { if (!persistDaily()) toast("保存できませんでした"); }, 300); const s = $("#dSaved"); if (s && msg) s.textContent = msg; }
$("#main").addEventListener("click", e => {
  const iso = ui.date;
  const wb = e.target.closest("[data-w]");
  if (wb) { const d = editDay(iso); d.weather = { ...d.weather, w: d.weather?.w === wb.dataset.w ? "" : wb.dataset.w }; saved(""); renderAtt(); return; }
  const sb = e.target.closest("[data-st]");
  if (sb) {
    const id = sb.closest("[data-kid]").dataset.kid, cur = attOf(id, iso), st = sb.dataset.st, d = editDay(iso);
    const next = { st: cur.st === st && !cur.auto ? "none" : st, in: cur.in || "", out: cur.out || "", note: cur.note || "" };
    if (next.st === "absent") { next.in = ""; next.out = ""; }
    if (["present", "late", "early"].includes(next.st) && !next.in && iso === todayISO()) next.in = nowHM();
    if (next.st === "early" && !next.out && iso === todayISO()) next.out = nowHM();
    d.att[id] = next; saved(""); renderAtt(); renderSideIfNeeded(); return;
  }
  if (e.target.closest("#allPresent")) {
    const d = editDay(iso);
    kidsInScope().forEach(k => { if (attOf(k.id, iso).st === "none") d.att[k.id] = { st: "present", in: iso === todayISO() ? nowHM() : "08:30", out: "", note: "" }; });
    saved(""); renderAtt(); toast("出席にしました"); return;
  }
  if (e.target.closest("#openEn")) openEn();
});
$("#main").addEventListener("input", e => {
  const t = e.target, iso = ui.date;
  if (t.dataset.wf) { const d = editDay(iso); d.weather = { ...d.weather, [t.dataset.wf]: t.value }; saved(""); return; }
  if (t.dataset.d) {
    const d = editDay(iso); d.diary = d.diary || {};
    d.diary[ui.cls] = { ...(d.diary[ui.cls] || {}), [t.dataset.d]: t.value, by: DAILY_STAFF.name, at: nowAt() };
    $("#dSaved").textContent = "保存中…"; saved(); return;
  }
  const row = t.closest("[data-kid]");
  if (row && t.dataset.f) {
    const id = row.dataset.kid, cur = attOf(id, iso), d = editDay(iso);
    d.att[id] = { st: cur.st, in: cur.in || "", out: cur.out || "", note: cur.note || "", [t.dataset.f]: t.value };
    if (t.dataset.f === "in" && t.value && cur.st === "none") { d.att[id].st = "present"; saved(""); renderAtt(); return; }
    saved("");
  }
  if (t.dataset.h) onHomeInput(t);
});
function renderSideIfNeeded() { /* 出欠を変えても連絡は変わらないので再描画しない */ }

/* ───────── 家庭での様子（朝、保護者から届く） ───────── */
const tempCls = v => { const n = parseFloat(v); return isNaN(n) ? "" : n >= 37.5 ? "hot" : n >= 37.0 ? "warm" : "ok"; };
function renderHome() {
  const iso = ui.date, day = getDay(iso), kids = kidsInScope();
  if (closedReason(iso)) { $("#main").innerHTML = `<div class="card closed-card">${esc(closedReason(iso))}のため休園日です。</div>`; return; }
  const rows = kids.map(k => ({ k, h: day.home[k.id], a: attOf(k.id, iso) }));
  const sent = rows.filter(r => r.h), un = rows.filter(r => !r.h && r.a.st !== "absent"), care = rows.filter(r => r.h && tempCls(r.h.temp) !== "ok" && r.h.temp), unchecked = rows.filter(r => r.h && !r.h.checked);
  const F = { all: ["すべて", rows], unchecked: ["未確認", unchecked], care: ["37.0℃以上", care], unsent: ["未提出", un] };
  const shown = F[ui.homeFilter][1];
  $("#main").innerHTML = `
    <div class="card top-card home-top">
      <div class="hstat"><div><b>${sent.length}</b><span>/ ${rows.length}名 提出</span></div><small>朝、保護者アプリから届いた内容です。届いていない子は、電話などで聞いて職員が入力できます。</small></div>
      <div class="chips">${Object.entries(F).map(([key, [lb, arr]]) => `<button class="${ui.homeFilter === key ? "on" : ""}" data-hf="${key}">${lb}<small>${arr.length}</small></button>`).join("")}</div>
      ${unchecked.length ? `<button class="btn small" id="checkAll">表示中をすべて確認済みにする</button>` : ""}
    </div>
    <div class="hgrid">${shown.map(({ k, h, a }) => {
      const cc = C[k.cls], absent = a.st === "absent";
      return `<div class="hcard ${absent ? "absent" : ""} ${h?.checked ? "checked" : ""}" data-kid="${k.id}">
        <div class="hc-head"><span class="av" style="background:${cc.color}">${esc(k.name.split(" ")[1]?.[0] || k.name[0])}</span>
          <div class="nm"><b>${esc(k.name)}</b><small>${cc.name}${h ? `・${h.by === "staff" ? "職員が入力" : `${tmText(h.sentAt.slice(11))} 保護者から`}` : absent ? "・欠席" : "・未提出"}</small></div>
          ${h ? `<button class="chk ${h.checked ? "on" : ""}" data-check aria-pressed="${!!h.checked}">${h.checked ? "✓ 確認済み" : "確認する"}</button>` : `<span class="pill ${absent ? "gray" : "red"}">${absent ? "欠席" : "未提出"}</span>`}</div>
        <div class="hc-row">
          <label class="tp ${tempCls(h?.temp)}"><span>体温</span><input type="number" inputmode="decimal" step="0.1" data-h="temp" value="${esc(h?.temp || "")}" placeholder="—"><em>℃</em></label>
          <div class="pool"><span>プール</span><div class="seg2">${["入る", "入らない"].map(p => `<button class="${h?.pool === p ? "on" : ""}" data-pool="${p}">${p}</button>`).join("")}</div></div>
        </div>
        <label class="hl"><span>健康状態・家庭での様子</span><textarea data-h="health" rows="5" placeholder="${absent ? "欠席" : "保護者からの連絡がまだありません"}">${esc(h?.health || "")}</textarea></label>
      </div>`;
    }).join("") || `<div class="card none-box">該当する園児はいません</div>`}</div>`;
}
function homeOf(id) {
  const d = editDay(ui.date);
  if (!d.home[id]) d.home[id] = { temp: "", pool: "", health: "", sentAt: nowAt(), by: "staff", checked: true };
  return d.home[id];
}
function onHomeInput(t) {
  const id = t.closest("[data-kid]").dataset.kid, h = homeOf(id);
  h[t.dataset.h] = t.value;
  if (t.dataset.h === "temp") { const lb = t.closest(".tp"); lb.className = `tp ${tempCls(t.value)}`; }
  saved("");
}
$("#main").addEventListener("click", e => {
  if (ui.tab !== "home") return;
  const f = e.target.closest("[data-hf]");
  if (f) { ui.homeFilter = f.dataset.hf; renderHome(); return; }
  const card = e.target.closest("[data-kid]");
  if (e.target.closest("[data-pool]") && card) { const h = homeOf(card.dataset.kid), p = e.target.closest("[data-pool]").dataset.pool; h.pool = h.pool === p ? "" : p; saved(""); renderHome(); return; }
  if (e.target.closest("[data-check]") && card) { const h = homeOf(card.dataset.kid); h.checked = !h.checked; saved(""); renderHome(); return; }
  if (e.target.closest("#checkAll")) {
    const d = editDay(ui.date);
    document.querySelectorAll(".hcard[data-kid]").forEach(c => { const h = d.home[c.dataset.kid]; if (h) h.checked = true; });
    saved(""); renderHome(); toast("確認済みにしました");
  }
});

/* ───────── 健康チェック（職員の視診・検温） ───────── */
const hcGet = id => getDay(ui.date).health?.[id] || null;
function hcEdit(id) {
  const d = editDay(ui.date);
  return d.health[id] ||= { t1: "", t1at: "", t2: "", t2at: "", mood: "", sym: [], ben: "", memo: "", done: false, by: DAILY_STAFF.name };
}
function hcTouch(h) { h.done = true; h.by = DAILY_STAFF.name; }
function renderHealth() {
  const iso = ui.date;
  if (closedReason(iso)) { $("#main").innerHTML = `<div class="card closed-card">${esc(closedReason(iso))}のため休園日です。</div>`; return; }
  const day = getDay(iso), all = kidsInScope().map(k => ({ k, a: attOf(k.id, iso), h: day.health?.[k.id], hm: day.home[k.id] }));
  const rows = all.filter(r => r.a.st !== "absent"), absent = all.filter(r => r.a.st === "absent");
  const came = rows.filter(r => r.a.st !== "none");
  const F = {
    all: ["すべて", rows], todo: ["未チェック", rows.filter(r => !r.h?.done)],
    fever: ["37.5℃以上", rows.filter(r => hcMax(r.h) >= 37.5)], care: ["気になる子", rows.filter(r => hcCare(r.h))],
  };
  const shown = F[ui.hcFilter][1], todoCame = came.filter(r => !r.h?.done);
  $("#main").innerHTML = `
    <div class="card top-card home-top">
      <div class="hstat"><div><b>${came.filter(r => r.h?.done).length}</b><span>/ ${came.length}名 チェック済み</span></div><small>登園時の視診・検温と、午睡明けなど午後の検温を記録します。37.5℃以上・症状がある子は園日誌に入ります。</small></div>
      <div class="chips">${Object.entries(F).map(([key, [lb, arr]]) => `<button class="${ui.hcFilter === key ? "on" : ""}" data-hcf="${key}">${lb}<small>${arr.length}</small></button>`).join("")}</div>
      ${todoCame.length ? `<button class="btn small" id="hcAllOk">登園した未チェックの${todoCame.length}名を「異常なし」にする</button>` : ""}
    </div>
    <div class="card hc-list">${shown.map(({ k, a, h, hm: home }) => {
      const cc = C[k.cls], care = hcCare(h), notYet = a.st === "none";
      const tIn = (key, label) => `<label class="tp sm ${tempCls(h?.[key])}"><span>${label}${h?.[key + "at"] ? `<i>${tmText(h[key + "at"])}</i>` : ""}</span><input type="number" inputmode="decimal" step="0.1" data-hk="${key}" value="${esc(h?.[key] || "")}" placeholder="—"><em>℃</em></label>`;
      return `<div class="hcrow ${care ? "care" : ""} ${notYet ? "notyet" : ""}" data-kid="${k.id}">
        <div class="who"><span class="av" style="background:${cc.color}">${esc(k.name.split(" ")[1]?.[0] || k.name[0])}</span>
          <div><b>${esc(k.name)}</b><small>${ui.cls === "all" ? cc.name + "・" : ""}${notYet ? "未登園" : `登園 ${tmText(a.in) || "—"}`}${home?.temp ? `・家庭 <span class="ht ${tempCls(home.temp)}">${esc(home.temp)}℃</span>` : ""}</small></div></div>
        <div class="hc-temps">${tIn("t1", "登園時")}${tIn("t2", "午後")}</div>
        <div class="hc-mood"><span class="lb">機嫌</span><div class="seg2">${HC_MOOD.map(m => `<button class="${h?.mood === m ? "on" + (m === "悪い" ? " bad" : "") : ""}" data-mood="${m}">${m}</button>`).join("")}</div></div>
        <button class="chk ${h?.done ? "on" : ""}" data-done>${h?.done ? "✓ チェック済み" : "チェックする"}</button>
        <div class="hc-sub">
          <div class="syms">${HC_SYMPTOMS.map(x => `<button class="${h?.sym?.includes(x) ? "on" : ""}" data-sym="${x}">${x}</button>`).join("")}</div>
          <div class="hc-ben"><span class="lb">便</span><div class="seg2">${HC_BEN.map(b => `<button class="${h?.ben === b ? "on" + (b === "下痢" ? " bad" : "") : ""}" data-ben="${b}">${b}</button>`).join("")}</div></div>
          <input class="note" data-hk="memo" value="${esc(h?.memo || "")}" placeholder="気づいたこと・対応（例：10:30 鼻水が増えた／保護者に連絡）">
        </div>
      </div>`;
    }).join("") || `<div class="none-box">該当する園児はいません</div>`}</div>
    ${absent.length ? `<div class="card absent-list"><b>欠席</b>${absent.map(({ k, a }) => `<span>${esc(k.name)}${a.note ? `（${esc(a.note)}）` : ""}</span>`).join("")}</div>` : ""}`;
}
$("#main").addEventListener("click", e => {
  if (ui.tab !== "health") return;
  const f = e.target.closest("[data-hcf]");
  if (f) { ui.hcFilter = f.dataset.hcf; renderHealth(); return; }
  if (e.target.closest("#hcAllOk")) {
    const iso = ui.date;
    kidsInScope().forEach(k => { const st = attOf(k.id, iso).st; if (["present", "late", "early"].includes(st) && !hcGet(k.id)?.done) { const h = hcEdit(k.id); h.mood ||= "良い"; hcTouch(h); } });
    saved(""); renderHealth(); toast("異常なしにしました"); return;
  }
  const row = e.target.closest(".hcrow[data-kid]");
  if (!row) return;
  const id = row.dataset.kid, b = e.target.closest("button");
  if (!b) return;
  const h = hcEdit(id);
  if (b.dataset.mood) { h.mood = h.mood === b.dataset.mood ? "" : b.dataset.mood; hcTouch(h); }
  else if (b.dataset.ben) { h.ben = h.ben === b.dataset.ben ? "" : b.dataset.ben; hcTouch(h); }
  else if (b.dataset.sym) { const x = b.dataset.sym; h.sym = h.sym.includes(x) ? h.sym.filter(y => y !== x) : [...h.sym, x]; hcTouch(h); }
  else if (b.hasAttribute("data-done")) { h.done = !h.done; if (h.done) { h.mood ||= "良い"; h.by = DAILY_STAFF.name; } }
  else return;
  saved(""); renderHealth();
});
$("#main").addEventListener("input", e => {
  if (ui.tab !== "health") return;
  const t = e.target, row = t.closest(".hcrow[data-kid]");
  if (!row || !t.dataset.hk) return;
  const h = hcEdit(row.dataset.kid), k = t.dataset.hk;
  h[k] = t.value;
  if ((k === "t1" || k === "t2") && ui.date === todayISO()) h[k + "at"] = t.value ? nowHM() : "";
  if (k === "t1" || k === "t2") t.closest(".tp").className = `tp sm ${tempCls(t.value)}`;
  hcTouch(h);
  row.classList.toggle("care", hcCare(h));
  const c = row.querySelector("[data-done]"); c.classList.add("on"); c.textContent = "✓ チェック済み";
  saved("");
});

/* ───────── 食事状況（喫食量） ───────── */
const mlGet = id => getDay(ui.date).meal?.[id] || null;
function mlEdit(id) { const d = editDay(ui.date); return d.meal[id] ||= {}; }
const allergyText = k => (k.allergies || []).map(a => ALLERGY_MAP[a] || a).join("・");
function mealSummary(iso, cls, mealKey) {
  const day = getDay(iso), c = { total: 0, done: 0, more: 0 };
  ML_AMT.forEach(a => (c[a.key] = 0));
  for (const k of enrolledKids(cls)) {
    if (!["present", "late", "early"].includes(attOf(k.id, iso).st)) continue;
    c.total++;
    const v = day.meal?.[k.id]?.[mealKey];
    if (v?.amt) { c.done++; c[v.amt]++; if (v.more) c.more++; }
  }
  return c;
}
function renderMeal() {
  const iso = ui.date;
  if (closedReason(iso)) { $("#main").innerHTML = `<div class="card closed-card">${esc(closedReason(iso))}のため休園日です。</div>`; return; }
  const meals = enabledMeals();
  if (!meals.length) { $("#main").innerHTML = `<div class="card soon"><b>食事の設定がありません</b><p>設定の「行事・献立」で、記録する食事（昼食・おやつ）をオンにしてください。</p></div>`; return; }
  if (!meals.some(m => m.key === ui.meal)) ui.meal = meals.find(m => m.key === "lunch")?.key || meals[0].key;
  const mk = ui.meal, all = kidsInScope().map(k => ({ k, a: attOf(k.id, iso), m: mlGet(k.id) }));
  const rows = all.filter(r => r.a.st !== "absent"), absent = all.filter(r => r.a.st === "absent");
  const sum = mealSummary(iso, ui.cls, mk);
  const vars = [...new Set(rows.map(r => kidVariant(r.k, mk)))];
  const menuHTML = vars.map(v => { const ds = dishList(dishesOf(iso, mk, v)); return `<div class="mline">${v !== "all" ? `<span class="vt">${v === "infant" ? "乳児" : "幼児"}</span>` : ""}${ds.length ? ds.map(esc).join("・") : `<span class="sub">献立が入っていません</span>`}</div>`; }).join("");
  const allergic = all.filter(r => r.k.allergies?.length);
  const todo = rows.filter(r => r.a.st !== "none" && !r.m?.[mk]?.amt);
  $("#main").innerHTML = `
    <div class="card ml-top">
      ${meals.length > 1 ? `<div class="seg ml-seg">${meals.map(m => `<button class="${mk === m.key ? "on" : ""}" data-meal="${m.key}">${m.short}</button>`).join("")}</div>` : ""}
      <div class="ml-grid">
        <div><div class="lb">${MEALS.find(m => m.key === mk).label}の献立</div>${menuHTML}</div>
        <div class="ml-stat"><div><b>${sum.done}</b><span>/ ${sum.total}名 記録</span></div>
          <div class="bar">${ML_AMT.map(a => sum[a.key] ? `<i class="m-${a.cls}" style="width:${(sum[a.key] / Math.max(sum.total, 1)) * 100}%"></i>` : "").join("")}</div>
          <div class="legend">${ML_AMT.map(a => `<span><i class="m-${a.cls}"></i>${a.label} ${sum[a.key]}</span>`).join("")}${mk === "lunch" ? `<span>おかわり ${sum.more}</span>` : ""}</div></div>
      </div>
      ${allergic.length ? `<div class="allergy"><b>アレルギー対応</b>${allergic.map(({ k, a }) => `<span>${esc(k.name)}：${esc(allergyText(k))}除去${a.st === "absent" ? "（欠席）" : ""}</span>`).join("")}</div>` : ""}
      ${todo.length ? `<button class="btn small" id="mlAll">登園した未記録の${todo.length}名を「完食」にする</button>` : ""}
    </div>
    <div class="card ml-list">${rows.map(({ k, a, m }) => {
      const cc = C[k.cls], v = m?.[mk] || {}, notYet = a.st === "none";
      const others = meals.filter(x => x.key !== mk && m?.[x.key]?.amt).map(x => `${x.short} ${ML[m[x.key].amt].label}`).join("・");
      return `<div class="mlrow ${notYet ? "notyet" : ""}" data-kid="${k.id}">
        <div class="who"><span class="av" style="background:${cc.color}">${esc(k.name.split(" ")[1]?.[0] || k.name[0])}</span>
          <div><b>${esc(k.name)}</b><small>${ui.cls === "all" ? cc.name + "・" : ""}${notYet ? "未登園" : a.st === "early" ? `早退 ${tmText(a.out)}` : "出席"}${others ? `・${others}` : ""}</small>
          ${k.allergies?.length ? `<div class="al-tag">${esc(allergyText(k))} 除去</div>` : ""}</div></div>
        <div class="amts">${ML_AMT.map(x => `<button class="${v.amt === x.key ? "on m-" + x.cls : ""}" data-amt="${x.key}">${x.label}</button>`).join("")}</div>
        ${mk === "lunch" ? `<button class="more ${v.more ? "on" : ""}" data-more>おかわり</button>` : "<span></span>"}
        <input class="note" data-mk="note" value="${esc(m?.note || "")}" placeholder="残したもの・様子（例：にんじんを残した）">
      </div>`;
    }).join("") || `<div class="none-box">該当する園児はいません</div>`}</div>
    ${absent.length ? `<div class="card absent-list"><b>欠席</b>${absent.map(({ k, a }) => `<span>${esc(k.name)}${a.note ? `（${esc(a.note)}）` : ""}</span>`).join("")}</div>` : ""}`;
}
$("#main").addEventListener("click", e => {
  if (ui.tab !== "meal") return;
  const mb = e.target.closest("[data-meal]");
  if (mb) { ui.meal = mb.dataset.meal; renderMeal(); return; }
  if (e.target.closest("#mlAll")) {
    kidsInScope().forEach(k => { if (["present", "late", "early"].includes(attOf(k.id, ui.date).st) && !mlGet(k.id)?.[ui.meal]?.amt) { const m = mlEdit(k.id); m[ui.meal] = { amt: "all", more: false }; } });
    saved(""); renderMeal(); toast("完食にしました"); return;
  }
  const row = e.target.closest(".mlrow[data-kid]"), b = e.target.closest("button");
  if (!row || !b) return;
  const m = mlEdit(row.dataset.kid), cur = m[ui.meal] || { amt: "", more: false };
  if (b.dataset.amt) m[ui.meal] = { ...cur, amt: cur.amt === b.dataset.amt ? "" : b.dataset.amt };
  else if (b.hasAttribute("data-more")) m[ui.meal] = { ...cur, more: !cur.more, amt: cur.amt || "all" };
  else return;
  saved(""); renderMeal();
});
$("#main").addEventListener("input", e => {
  if (ui.tab !== "meal" || !e.target.dataset.mk) return;
  const row = e.target.closest(".mlrow[data-kid]");
  mlEdit(row.dataset.kid).note = e.target.value; saved("");
});

/* ───────── 準備中のタブ ───────── */
function renderSoon(name) {
  $("#main").innerHTML = `<div class="card soon"><b>${name}</b><p>このタブは次に作ります。</p></div>`;
}

/* ───────── 園日誌（認定こども園の日々の記録） ───────── */
function recordsOfDay(iso) {
  try {
    const r = JSON.parse(localStorage.getItem("kodomoen.records.v1") || "null");
    return (r?.docs || []).filter(d => d.values?.date === iso);
  } catch (e) { return []; }
}
const enCtx = iso => {
  const day = getDay(iso), w = day.weather || {}, kids = enrolledKids();
  const rows = CLASSES.map(cc => {
    const s = attSummary(iso, cc.id);
    const abs = enrolledKids(cc.id).map(k => [k, attOf(k.id, iso)]).filter(([, a]) => a.st === "absent").map(([k, a]) => `${k.name}${a.note ? `（${a.note}）` : ""}`);
    return [cc.name, String(s.total), String(s.came), String(s.absent), String(s.late), String(s.early), abs.join("、")];
  });
  const tot = attSummary(iso, "all");
  rows.push(["合計", String(tot.total), String(tot.came), String(tot.absent), String(tot.late), String(tot.early), ""]);
  const nin = ["1号認定", "2号認定", "3号認定"].map(n => {
    const ks = kids.filter(k => k.nintei === n), came = ks.filter(k => ["present", "late", "early"].includes(attOf(k.id, iso).st)).length;
    return [n, String(ks.length), String(came), String(ks.filter(k => attOf(k.id, iso).st === "absent").length)];
  });
  nin.push(["計", String(kids.length), String(tot.came), String(tot.absent)]);
  const evs = typeof eventsOf === "function" ? eventsOf(iso).map(e => `${e.time ? tmText(e.time) + " " : ""}${e.name}${e.cls !== "all" ? `（${evClassLabel(e.cls)}）` : ""}`) : [];
  const intake = enabledMeals().map(m => { const c = mealSummary(iso, "all", m.key); if (!c.done) return "";
    return `${m.short}：${ML_AMT.filter(a => c[a.key]).map(a => `${a.label} ${c[a.key]}名`).join("・")}${m.key === "lunch" && c.more ? `（おかわり ${c.more}名）` : ""}`; }).filter(Boolean).join("／");
  const allergyMeal = enrolledKids().filter(k => k.allergies?.length && ["present", "late", "early"].includes(attOf(k.id, iso).st)).map(k => `${k.name}（${allergyText(k)}除去）`).join("、");
  const lunch = typeof enabledMeals === "function" ? enabledMeals().map(m => { const ds = dishList(dishesOf(iso, m.key, "all")); return ds.length ? `${m.label}：${ds.join("・")}` : ""; }).filter(Boolean).join("／") : "";
  const diaries = Object.entries(day.diary || {}).filter(([, d]) => d.activity);
  const recs = recordsOfDay(iso);
  const injuries = [
    ...Object.entries(day.diary || {}).filter(([, d]) => d.note).map(([c, d]) => `${C[c].name}：${d.note}`),
    ...recs.filter(d => d.kind === "incident").map(d => `【${d.values.kind}】${d.values.kid || ""}・${d.values.place === "その他" ? d.values.place_other : d.values.place || ""}（記録と計画に報告書あり）`),
  ];
  const hcLines = enrolledKids().filter(k => hcCare(day.health?.[k.id])).map(k => { const h = day.health[k.id];
    return `${k.name}：${[hcMax(h) >= 37.5 ? `${hcMax(h).toFixed(1)}℃` : "", ...h.sym, h.mood === "悪い" ? "機嫌が悪い" : "", h.ben === "下痢" && !h.sym.includes("下痢") ? "下痢" : "", h.memo].filter(Boolean).join("・")}`; });
  const care = enrolledKids().filter(k => { const h = day.home[k.id]; return h && parseFloat(h.temp) >= 37.5 && !hcCare(day.health?.[k.id]); }).map(k => `${k.name}（朝 ${day.home[k.id].temp}℃）`);
  return {
    weather: [w.w, w.temp ? `気温 ${w.temp}℃` : "", w.hum ? `湿度 ${w.hum}%` : ""].filter(Boolean).join("・"),
    att: rows, nintei: nin, lunchCount: String(tot.came), intake: intake || "", allergyMeal: allergyMeal || "なし", events: evs.join("、") || "なし", lunch,
    activities: diaries.map(([c, d]) => `${C[c].name}：${d.activity.replace(/\n/g, " ")}`).join("\n"),
    health: [...injuries, ...hcLines.map(x => `健康チェック：${x}`), ...care.map(x => `体温が高め（家庭）：${x}`)].join("\n") || "なし",
    drill: evs.filter(x => /訓練/.test(x)).join("、") || "",
    ...(() => { // 打刻から：早朝・延長・預かり、職員の出勤
      if (typeof punchState !== "function") return {};
      const ex = enrolledKids().map(k => kidExtras(k.id, punchState(k.id, iso))).flat(), n = t => String(ex.filter(x => x === t).length);
      const sin = TC_STAFF.filter(s => punchState(s.id, iso).in);
      const off = new Date(iso + "T00:00:00").getDay() === 6 ? [] : TC_STAFF.filter(s => !staffShift(s.id, iso) && !punchState(s.id, iso).in).map(s => s.name);
      return { early: n("早朝"), extended: n("延長"), azukari: n("預かり"), staffIn: String(sin.length), staffOff: off.length ? `${off.join("、")}（休み）` : "なし" };
    })(),
    parents: recs.filter(d => d.kind === "complaint").map(d => `苦情受付：${(d.values.content || "").split("\n")[0]}（記録と計画に記録票あり）`).join("\n"),
  };
};
const AUTO = (key) => ({ auto: true, pre: x => enCtx(x.iso)[key] });
const EN_DEF = {
  title: "園日誌", sub: "認定こども園として、毎日の教育・保育の実施状況、園児と職員の出欠、給食、健康・安全などを記録します。出欠・行事・献立・日誌などは自動で入ります。",
  sections: [
    SEC("", [
      D("date", "日付", { half: true, pre: x => x.iso }), T("weather", "天気", { half: true, ...AUTO("weather") }),
      T("writer", "記録者", { half: true, pre: () => DAILY_STAFF.name }), T("lunchCount", "給食数", { half: true, unit: "食", ...AUTO("lunchCount") }),
    ]),
    SEC("園児の出欠（クラス別）", [TB("att", "", ["クラス", "在籍", "出席", "欠席", "遅刻", "早退", "欠席児・理由"], 7, { ...AUTO("att"), widths: ["17%", "7.5%", "7.5%", "7.5%", "7.5%", "7.5%", ""] })]),
    SEC("認定区分別", [TB("nintei", "", ["認定区分", "在籍", "出席", "欠席"], 4, { ...AUTO("nintei"), widths: ["31%", "23%", "23%", "23%"] })]),
    SEC("教育・保育の利用", [
      T("early", "早朝保育", { half: true, unit: "名", ...AUTO("early") }), T("extended", "延長保育", { half: true, unit: "名", ...AUTO("extended") }),
      T("azukari", "預かり保育（1号）", { half: true, unit: "名", ...AUTO("azukari") }), T("hoursNote", "教育時間", { half: true, ph: "例：9:00〜14:00" }),
    ]),
    SEC("職員", [
      T("staffIn", "出勤者数", { half: true, unit: "名", ...AUTO("staffIn") }), T("staffOff", "休暇・欠勤", { half: true, ph: "氏名・理由", ...AUTO("staffOff") }),
      T("staffOut", "研修・出張", { ph: "氏名・内容" }),
      R("ratio", "職員配置", ["配置基準を満たしている", "不足あり（特記事項に記入）"], { pre: () => "配置基準を満たしている" }),
    ]),
    SEC("行事・主な活動", [T("events", "行事", AUTO("events")), TA("activities", "各クラスの活動", 3, AUTO("activities"))]),
    SEC("給食", [
      T("lunch", "献立", AUTO("lunch")),
      T("intake", "喫食状況", AUTO("intake")), T("allergyMeal", "アレルギー対応", AUTO("allergyMeal")),
      T("kenshoku", "検食", { half: true, ph: "検食者・時刻（例：園長 11:00）" }), R("kenshokuResult", "検食の結果", ["異常なし", "異常あり"], { half: true, pre: () => "異常なし" }),
    ]),
    SEC("健康・安全", [
      TA("health", "けが・体調不良", 3, AUTO("health")),
      T("infection", "感染症の発生", { half: true, pre: () => "なし" }), T("medicine", "与薬", { half: true, pre: () => "なし" }),
      R("safety", "安全点検", ["実施・異常なし", "実施・異常あり", "未実施"], { pre: () => "実施・異常なし" }),
      T("drill", "避難・防犯訓練", AUTO("drill")),
    ]),
    SEC("来園者・連絡・保護者対応", [
      TA("visitors", "来園者・電話", 2, { }), TA("parents", "保護者対応・苦情", 2, AUTO("parents")),
    ]),
    SEC("", [TA("notes", "特記事項", 2), TA("comment", "園長所見", 2)]),
    STAMPS(["園長", "主任", "記録者"]),
  ],
};
let enCur = null;
function openEn() {
  const iso = ui.date, day = getDay(iso);
  const values = day.en?.values ? JSON.parse(JSON.stringify(day.en.values)) : initialValues(EN_DEF, { iso });
  enCur = { iso, values, original: day.en?.values ? JSON.stringify(values) : "" };
  const el = document.createElement("div");
  el.className = "backdrop center"; el.id = "enSheet";
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
    <div class="sheet-head"><button class="linkbtn" data-a="close">閉じる</button><div class="t">園日誌<small>${dLabel(iso)}</small></div><button class="linkbtn" data-a="print">PDF・印刷</button></div>
    <div class="sheet-body paper-bg" id="enBody"></div>
    <div class="doc-foot"><span class="doc-status" id="enStatus"></span><button class="btn" data-a="refresh">自動の項目を最新にする</button><button class="btn primary" data-a="save">保存</button></div></div>`;
  document.body.appendChild(el);
  document.body.classList.add("modal-open");
  renderEn();
  el.addEventListener("input", onEnInput); el.addEventListener("change", onEnInput);
  el.addEventListener("click", e => {
    if (e.target === el) return closeEn();
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "close") closeEn();
    if (a === "print") printEn();
    if (a === "save") saveEn();
    if (a === "refresh") {
      const fresh = initialValues(EN_DEF, { iso: enCur.iso });
      EN_DEF.sections.flatMap(s => s.fields || []).filter(f => f.auto).forEach(f => { enCur.values[f.k] = fresh[f.k]; });
      renderEn(); toast("出欠・行事・献立・日誌などを最新の内容にしました");
    }
  });
}
function renderEn() {
  const day = getDay(enCur.iso);
  $("#enBody").innerHTML = paperHTML(EN_DEF, enCur.values, true, day.en?.values ? `作成：${esc(day.en.by)}` : "未保存");
  $("#enStatus").textContent = day.en?.values ? `保存済み・${tmText(day.en.at.slice(11))}（${day.en.by}）` : "まだ保存していません";
}
function onEnInput(e) {
  const t = e.target, k = t.dataset.k;
  if (!k || !enCur) return;
  const v = enCur.values;
  if (t.dataset.r !== undefined) v[k][t.dataset.r][t.dataset.c] = t.value;
  else if (t.type === "checkbox") v[k] = t.checked ? [...new Set([...v[k], t.value])] : v[k].filter(x => x !== t.value);
  else v[k] = t.value;
}
function saveEn() {
  const d = editDay(enCur.iso);
  d.en = { values: JSON.parse(JSON.stringify(enCur.values)), by: DAILY_STAFF.name, at: nowAt() };
  if (!persistDaily()) { toast("保存できませんでした"); return; }
  enCur.original = JSON.stringify(enCur.values);
  renderEn(); if (ui.tab === "att") renderAtt();
  toast("園日誌を保存しました");
}
function closeEn(force) {
  if (!force && enCur && JSON.stringify(enCur.values) !== enCur.original) {
    dialog({ title: "保存せずに閉じますか？", html: "<p>保存していない内容は失われます。</p>",
      buttons: [{ label: "入力を続ける" }, { label: "閉じる", cls: "danger", onClick: () => closeEn(true) }] });
    return;
  }
  $("#enSheet")?.remove(); document.body.classList.remove("modal-open"); enCur = null;
}
function printEn() {
  $("#printArea").innerHTML = paperHTML(EN_DEF, enCur.values, false, `記録者：${esc(enCur.values.writer || "")}`);
  const title = document.title;
  document.title = `園日誌_${enCur.iso.replace(/-/g, "")}`;
  addEventListener("afterprint", () => { document.title = title; }, { once: true });
  window.print();
}
addEventListener("keydown", e => { if (e.key === "Escape" && $("#enSheet") && !$(".dialog-backdrop")) closeEn(); });

/* ───────── 全体 ───────── */
function renderAll() {
  syncHash(); renderHead(); renderSide();
  if (ui.tab === "att") renderAtt();
  else if (ui.tab === "home") renderHome();
  else if (ui.tab === "health") renderHealth();
  else if (ui.tab === "meal") renderMeal();
  else renderSoon(TABS.find(t => t.key === ui.tab).label);
}
$("#resetDaily").onclick = () => dialog({ title: "サンプルに戻しますか？", html: "<p>デイリーボードで入力した内容はすべて消えます。</p>",
  buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "danger", onClick: () => { resetDaily(); renderAll(); toast("サンプルに戻しました"); } }] });
addEventListener("focus", () => { if (!$(".backdrop")) { renderSide(); } });
renderAll();
