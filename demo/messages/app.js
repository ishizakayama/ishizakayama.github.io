"use strict";
/* ───────── 保護者からの連絡：一覧と詳細 ───────── */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const W = ["日", "月", "火", "水", "木", "金", "土"];
const tm = t => (t ? t.replace(/^0(\d)/, "$1") : "");
const nowISO = () => { const d = new Date(); return `${isoOf(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
function mdw(iso) { const d = new Date(iso + "T00:00:00"); return `${d.getMonth() + 1}月${d.getDate()}日（${W[d.getDay()]}）`; }
function relDay(iso) {
  const t = todayISO();
  if (iso === t) return "今日";
  if (iso === addDays(t, 1)) return "明日";
  if (iso === addDays(t, -1)) return "昨日";
  return mdw(iso);
}
const relDayFull = iso => (["今日", "明日", "昨日"].includes(relDay(iso)) ? `${relDay(iso)}・${mdw(iso)}` : mdw(iso));
function sentText(dt) {
  const [d, t] = dt.split("T");
  if (d === todayISO()) return tm(t);
  if (d === addDays(todayISO(), -1)) return `昨日 ${tm(t)}`;
  const [, m, dd] = d.split("-").map(Number);
  return `${m}/${dd}`;
}
const sentFull = dt => { const [d, t] = dt.split("T"); return `${relDayFull(d)} ${tm(t)}`; };
let toastTimer;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600); }
const isPhone = () => matchMedia("(max-width: 700px)").matches;
const kidOf = m => K[m.kid];
const avatar = k => `<div class="av" style="background:${k ? C[k.cls].color : "#8E8E93"}">${esc(k ? k.mei[0] : "?")}</div>`;
const typePill = (type, big) => { const T = MSG_TYPES[type]; return `<span class="${big ? "type" : "pill"}" style="background:${T.soft};color:${T.text}">${T.label}</span>`; };

/* 連絡の要約（一覧の2行目） */
function summaryOf(m) {
  const f = m.f;
  switch (m.type) {
    case "absence": {
      const days = Math.round((new Date(f.dateTo) - new Date(f.dateFrom)) / 864e5) + 1;
      const sym = symText(f);
      return `${relDay(f.dateFrom)}${days > 1 ? `から${days}日間` : ""}・${f.reason}${sym}`;
    }
    case "late": return `${relDay(f.date)} ${tm(f.time)}ごろ登園${rsn(f.reason)}`;
    case "leaveEarly": return `${relDay(f.date)} ${tm(f.time)} ${f.who}がお迎え`;
    case "pickup": return `${relDay(f.date)} ${tm(f.time)} ${f.who}がお迎え`;
    case "health": return `${f.temp ? `体温 ${f.temp}℃・` : ""}${m.body}`;
    default: return m.body;
  }
}

/* お迎えに来る人が台帳に登録されているか */
function pickupKnown(m) {
  const k = kidOf(m);
  if (!k || !m.f.who) return true;
  const name = (m.f.who.match(/（(.+)）/) || [])[1] || m.f.who;
  const known = [k.pickup, ...k.guardians.map(g => g.name), ...k.emergency.map(e => e.name)].join(" ");
  return known.replace(/\s/g, "").includes(name.replace(/\s/g, ""));
}

function detailRows(m) {
  const f = m.f, r = (dt, dd) => `<div class="r"><dt>${dt}</dt><dd>${dd}</dd></div>`;
  switch (m.type) {
    case "absence": return [
      r("欠席する日", `<span class="big">${f.dateFrom === f.dateTo ? relDayFull(f.dateFrom) : `${relDayFull(f.dateFrom)} 〜 ${relDayFull(f.dateTo)}`}</span>`),
      r("理由", esc(f.reason)),
      f.illness ? r("病名", esc(f.illness)) : "",
      f.symptom ? r("症状", esc(f.symptom)) : "",
      f.temp ? r("体温", `${esc(f.temp)}℃`) : "",
    ].join("");
    case "late": return [r("対象日", relDayFull(f.date)), r("登園予定時刻", `<span class="big">${tm(f.time)}ごろ</span>`), f.reason ? r("理由", esc(f.reason)) : ""].join("");
    case "leaveEarly": return [r("対象日", relDayFull(f.date)), r("お迎え時刻", `<span class="big">${tm(f.time)}</span>`), r("お迎えに来る人", esc(f.who)), f.reason ? r("理由", esc(f.reason)) : ""].join("");
    case "pickup": return [r("対象日", relDayFull(f.date)), r("お迎え時刻", `<span class="big">${tm(f.time)}</span>`), r("お迎えに来る人", `<span class="big">${esc(f.who)}</span>`)].join("");
    case "health": return [r("対象日", relDayFull(f.date)), f.temp ? r("今朝の体温", `${esc(f.temp)}℃`) : ""].join("");
    default: return r("対象日", relDayFull(f.date));
  }
}
function fillTemplate(t, m) {
  return t.replace("{time}", tm(m.f.time || "")).replace("{who}", (m.f.who || "").replace(/（.*）/, ""));
}

/* 一覧の1行目に出す要点 */
function mainOf(m) {
  const f = m.f;
  switch (m.type) {
    case "absence": {
      const days = Math.round((new Date(f.dateTo) - new Date(f.dateFrom)) / 864e5) + 1;
      const sym = symText(f);
      return `${relDay(f.dateFrom)}${days > 1 ? `から${days}日間` : ""}・${f.reason}${sym}`;
    }
    case "late": return `${relDay(f.date)} ${tm(f.time)}ごろ登園${rsn(f.reason)}`;
    case "leaveEarly": return `${relDay(f.date)} ${tm(f.time)}に早退・${f.who}がお迎え`;
    case "pickup": return `${relDay(f.date)} ${tm(f.time)}・${f.who}がお迎え`;
    case "health": return f.temp ? `${relDay(f.date)}・今朝の体温 ${f.temp}℃` : `${relDay(f.date)}の体調`;
    default: return m.body;
  }
}

/* ───────── 絞り込みと一覧 ───────── */
const VIEWS = { unconfirmed: "未承認", today: "今日の連絡", all: "すべて" };
const state = { view: "unconfirmed", type: "all", cls: "all", q: "", sel: null };
let keep = new Set(); // 未承認の表示中に承認した行は、表示を切り替えるまで残す（取り消せるように）

function inView(m) {
  if (state.view === "unconfirmed") return !m.confirmed || keep.has(m.id);
  if (state.view === "today") return msgOn(m, todayISO());
  return true;
}
function baseFiltered() {
  const q = state.q.replace(/\s/g, "");
  return MESSAGES.filter(m => {
    const k = kidOf(m);
    return inView(m) &&
      (state.cls === "all" || (k && k.cls === state.cls)) &&
      (!q || (k && (k.sei + k.mei + k.seiK + k.meiK).includes(q)));
  });
}
const filtered = () => baseFiltered().filter(m => state.type === "all" || m.type === state.type)
  .sort((a, b) => b.sentAt.localeCompare(a.sentAt));

function setFilter(patch) { Object.assign(state, patch); keep = new Set(); renderAll(); }

function renderFilters() {
  const n = unconfirmedCount();
  $("#views").innerHTML = Object.entries(VIEWS).map(([id, label]) =>
    `<button class="${state.view === id ? "on" : ""}" data-view="${id}">${label}${id === "unconfirmed" ? `<small class="${n ? "" : "zero"}">${n}</small>` : ""}</button>`).join("");
  $("#views").querySelectorAll("button").forEach(b => b.onclick = () => setFilter({ view: b.dataset.view }));
  const base = baseFiltered();
  $("#types").innerHTML = [["all", "すべての種類", null], ...Object.entries(MSG_TYPES).map(([k, t]) => [k, t.label, t.color])].map(([id, label, color]) => {
    const c = id === "all" ? base.length : base.filter(m => m.type === id).length;
    return `<button class="${state.type === id ? "on" : ""}" data-type="${id}">${color ? `<i style="background:${color}"></i>` : ""}${label}<b>${c}</b></button>`;
  }).join("");
  $("#types").querySelectorAll("button").forEach(b => b.onclick = () => setFilter({ type: b.dataset.type }));
}

function rowHTML(m) {
  const k = kidOf(m), T = MSG_TYPES[m.type];
  const warn = (m.type === "pickup" || m.type === "leaveEarly") && !pickupKnown(m);
  const staffReplies = m.replies.filter(r => r.by === "staff").length;
  const parentAfter = m.replies.length && m.replies[m.replies.length - 1].by === "parent";
  const act = m.confirmed
    ? `<div class="approved">✓ 承認済<small>${esc(m.confirmed.by)}・${sentText(m.confirmed.at)}</small>${keep.has(m.id) ? `<button class="undo" data-undo="${m.id}">元に戻す</button>` : ""}</div>`
    : `<button class="approve" data-approve="${m.id}">承認</button>`;
  return `<div class="msg ${m.confirmed ? "done" : ""}" data-id="${m.id}" role="button" tabindex="0" aria-label="${esc(k ? k.name : "")}の${T.label === "連絡" ? "" : T.label + "の"}連絡を開く">
    ${m.read ? "" : `<span class="dot" aria-label="未読"></span>`}
    ${avatar(k)}
    <div class="who"><div class="nm">${esc(k ? k.name : "（不明な園児）")}</div><div class="cls">${k ? C[k.cls].name : ""}</div></div>
    <div class="tp">${typePill(m.type)}</div>
    <div class="sum">
      <div class="main">${typePill(m.type).replace('class="pill"', 'class="pill pill-in"')}${esc(mainOf(m))}<span class="tm-in">${sentText(m.sentAt)}</span></div>
      ${m.type !== "other" ? `<div class="text">${esc(m.body)}</div>` : ""}
      ${warn ? `<div class="warn-i">⚠️ お迎え可能者に未登録の人です</div>` : ""}
      ${parentAfter ? `<div class="rep">💬 保護者から返信があります</div>` : staffReplies ? `<div class="rep" style="color:var(--sub)">↩︎ 返信済み</div>` : ""}
    </div>
    <div class="time">${sentText(m.sentAt)}</div>
    <div class="act">${act}</div>
  </div>`;
}

function renderList() {
  const list = filtered();
  const pending = list.filter(m => !m.confirmed);
  $("#bar").innerHTML = `<span class="count"><b>${list.length}</b> 件${pending.length && state.view !== "unconfirmed" ? `（未承認 ${pending.length}件）` : ""}</span>
    <span class="spacer"></span>
    ${pending.length > 1 ? `<button class="btn green small" id="approveAll">表示中の未承認 ${pending.length}件をまとめて承認</button>` : ""}`;
  if ($("#approveAll")) $("#approveAll").onclick = () => {
    const t = nowISO();
    pending.forEach(m => { m.confirmed = { by: STAFF.name, at: t }; if (state.view === "unconfirmed") keep.add(m.id); });
    persistMessages(); renderAll();
    toast(`${pending.length}件を承認しました`);
  };
  if (!list.length) {
    $("#list").innerHTML = `<div class="empty">${state.view === "unconfirmed" ? "未承認の連絡はありません 🎉" : "該当する連絡はありません"}</div>`;
    return;
  }
  let groups;
  if (state.view === "today") {
    groups = Object.entries(MSG_TYPES).map(([id, t]) => ({ label: `${t.label}`, color: t.color, items: list.filter(m => m.type === id) }));
  } else {
    const days = [...new Set(list.map(m => m.sentAt.slice(0, 10)))];
    groups = days.map(d => ({ label: `${relDayFull(d)}に受信`, items: list.filter(m => m.sentAt.startsWith(d)) }));
  }
  $("#list").innerHTML = groups.filter(g => g.items.length).map(g => `<section class="group">
    <div class="group-label">${g.color ? `<i style="background:${g.color}"></i>` : ""}${g.label}（${g.items.length}件）</div>
    <div class="rows">${g.items.map(rowHTML).join("")}</div></section>`).join("");
}

function approve(id, fromList) {
  const m = MESSAGES.find(x => x.id === id);
  if (!m || m.confirmed) return;
  m.confirmed = { by: STAFF.name, at: nowISO() };
  if (fromList && state.view === "unconfirmed") keep.add(id);
  persistMessages(); renderAll();
  const k = kidOf(m);
  toast(`${k ? k.name : ""}の${MSG_TYPES[m.type].label}を承認しました`);
}
function unapprove(id) {
  const m = MESSAGES.find(x => x.id === id);
  if (!m) return;
  m.confirmed = null;
  persistMessages(); renderAll();
  toast("未承認に戻しました");
}

// 一覧のクリック：承認ボタン・取り消し・行を開く
$("#list").addEventListener("click", e => {
  const a = e.target.closest("[data-approve]"); if (a) { e.stopPropagation(); approve(a.dataset.approve, true); return; }
  const u = e.target.closest("[data-undo]"); if (u) { e.stopPropagation(); keep.delete(u.dataset.undo); unapprove(u.dataset.undo); return; }
  const row = e.target.closest(".msg"); if (row) openDetail(row.dataset.id);
});
$("#list").addEventListener("keydown", e => {
  const row = e.target.closest(".msg");
  if (row && e.target === row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openDetail(row.dataset.id); }
});

/* ───────── 詳細（シート）：内容の確認・承認・返信 ───────── */
function openDetail(id) {
  const m = MESSAGES.find(x => x.id === id);
  if (!m) return;
  state.sel = id;
  if (!m.read) { m.read = true; persistMessages(); }
  history.replaceState(null, "", "#" + id);
  let el = $("#sheet");
  if (!el) {
    el = document.createElement("div");
    el.className = "sheet-backdrop"; el.id = "sheet";
    el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-head">
        <button class="back" data-close><svg viewBox="0 0 12 20"><path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>一覧</button>
        <div class="t" id="sheetTitle"></div>
        <div class="nav"><button id="prev" aria-label="前の連絡">▲</button><button id="next" aria-label="次の連絡">▼</button></div>
      </div>
      <div class="sheet-body" id="detail"></div></div>`;
    document.body.appendChild(el);
    document.body.classList.add("modal-open");
    el.addEventListener("click", e => { if (e.target === el || e.target.closest("[data-close]")) closeDetail(); });
  }
  renderList(); renderFilters();
  renderDetail();
  $("#detail").scrollTop = 0;
}
function closeDetail() {
  $("#sheet")?.remove();
  document.body.classList.remove("modal-open");
  state.sel = null;
  history.replaceState(null, "", location.pathname);
}
addEventListener("keydown", e => {
  if (!$("#sheet") || e.target.tagName === "TEXTAREA") return;
  if (e.key === "Escape") closeDetail();
});

function renderDetail() {
  const m = MESSAGES.find(x => x.id === state.sel);
  if (!m || !$("#sheet")) return;
  const k = kidOf(m), T = MSG_TYPES[m.type];
  const g = k?.guardians.find(x => x.name === m.from.name);
  const warn = (m.type === "pickup" || m.type === "leaveEarly") && !pickupKnown(m)
    ? `<div class="warn">⚠️ <b>お迎えに来る人が園児台帳の「お迎え可能者」に登録されていません。</b><br>お迎えの際は身分証で本人確認をし、必要に応じて保護者に電話で確認してください。</div>` : "";
  $("#sheetTitle").textContent = `${k ? k.name : ""}・${T.label}`;

  // 前後の連絡（いまの一覧の並び順）
  const list = filtered(), idx = list.findIndex(x => x.id === m.id);
  $("#prev").disabled = idx <= 0; $("#next").disabled = idx < 0 || idx >= list.length - 1;
  $("#prev").onclick = () => openDetail(list[idx - 1].id);
  $("#next").onclick = () => openDetail(list[idx + 1].id);

  $("#detail").innerHTML = `
    <div class="head">
      ${typePill(m.type, true)}
      <h1>${T.label === "連絡" ? "保護者からの連絡" : T.label + "の連絡"}</h1>
      <span class="state">${m.confirmed
        ? `<span class="pill green" style="font-size:12.5px;padding:4px 10px">✓ 承認済</span>`
        : `<span class="pill red" style="font-size:12.5px;padding:4px 10px">未承認</span>`}</span>
    </div>
    <div class="meta">${esc(m.from.rel)}・${esc(m.from.name)} さんから ${sentFull(m.sentAt)} に受信${g ? `　<a class="tel" href="tel:${esc(g.tel.replace(/-/g, ""))}">📞 ${esc(g.tel)}</a>` : ""}</div>

    <section class="card">
      <div class="kid">
        ${avatar(k)}
        <div>
          <div class="kn">${esc(k?.kana || "")}</div>
          <div class="nm">${esc(k?.name || "（不明な園児）")}</div>
          ${k ? `<div class="chips"><span class="pill gray">${C[k.cls].name}</span><span class="pill gray">${k.status === "enrolled" ? `出席番号 ${k.no}` : STATUS_LABEL[k.status]}</span>
            ${k.allergies.length ? `<span class="pill red">アレルギー：${esc(k.allergies.join("・"))}</span>` : ""}
            ${k.extended ? `<span class="pill orange">延長保育 ${slotLabel(k.extended)}</span>` : ""}</div>` : ""}
        </div>
        ${k ? `<a href="../children/#${k.id}"><span class="btn small">園児台帳を見る</span></a>` : ""}
      </div>
    </section>

    <section class="card">
      <h3>連絡の内容</h3>
      <dl>${detailRows(m)}</dl>
      ${warn}
    </section>

    <section class="card">
      <h3>承認</h3>
      <div class="approve-box">${m.confirmed
        ? `<div class="ok">✓ ${esc(m.confirmed.by)}が承認しました（${sentFull(m.confirmed.at)}）</div><button class="btn small" id="undo">取り消す</button>`
        : `<p>保護者アプリに「園が承認しました」と表示されます。</p><button class="approve" id="confirm">✓ 承認する</button>`}</div>
    </section>

    <section class="card">
      <h3>保護者とのやりとり</h3>
      <div class="thread">
        <div class="bubble parent">${esc(m.body)}<small>${esc(m.from.name)}・${sentFull(m.sentAt)}</small></div>
        ${m.replies.map(r => `<div class="bubble ${r.by}">${esc(r.text)}<small>${esc(r.name)}・${sentFull(r.at)}</small></div>`).join("")}
      </div>
      <div class="composer">
        <div class="quick">${(QUICK_REPLIES[m.type] || []).map((t, i) => `<button data-quick="${i}">${esc(fillTemplate(t, m))}</button>`).join("")}</div>
        <textarea id="reply" placeholder="個別に連絡が必要なときは、ここから保護者に返信できます"></textarea>
        <div class="actions"><button class="btn primary" id="send" disabled>${m.confirmed ? "返信する" : "返信して承認"}</button></div>
      </div>
    </section>`;

  const ta = $("#reply"), send = $("#send");
  ta.oninput = () => { send.disabled = !ta.value.trim(); };
  $("#detail").querySelectorAll("[data-quick]").forEach(b => b.onclick = () => { ta.value = b.textContent; ta.focus(); send.disabled = false; });
  send.onclick = () => {
    const text = ta.value.trim();
    if (!text) return;
    const t = nowISO();
    m.replies.push({ by: "staff", name: STAFF.name, text, at: t });
    if (!m.confirmed) { m.confirmed = { by: STAFF.name, at: t }; if (state.view === "unconfirmed") keep.add(m.id); }
    persistMessages(); renderAll();
    toast("返信しました");
  };
  if ($("#confirm")) $("#confirm").onclick = () => { if (state.view === "unconfirmed") keep.add(m.id); approve(m.id); };
  if ($("#undo")) $("#undo").onclick = () => unapprove(m.id);
}
function renderAll() { renderFilters(); renderList(); renderDetail(); }

/* ───────── 試作用：保護者からの連絡を受信したことにする ───────── */
$("#demo").onclick = () => {
  const kids = KIDS.filter(k => k.status === "enrolled");
  const k = kids[Math.floor(Math.random() * kids.length)];
  const samples = [
    { type: "absence", f: { dateFrom: todayISO(), dateTo: todayISO(), reason: "体調不良", symptom: "鼻水・せき", temp: "37.6" }, body: "朝から鼻水とせきが出ているので、今日はお休みします。" },
    { type: "late", f: { date: todayISO(), time: "10:30", reason: "通院（耳鼻科）" }, body: "耳鼻科に寄ってから登園します。" },
    { type: "pickup", f: { date: todayISO(), time: "17:30", who: `父（${k.guardians[1]?.name || k.guardians[0].name}）` }, body: "今日は父がお迎えに行きます。" },
    { type: "health", f: { date: todayISO(), temp: "36.9" }, body: "昨夜あまり眠れていないので、お昼寝の様子を見ていただけますか。" },
    { type: "other", f: { date: todayISO() }, body: "来週の遠足のお弁当について相談したいことがあります。" },
  ];
  const s = samples[Math.floor(Math.random() * samples.length)];
  const id = "M" + String(Math.max(0, ...MESSAGES.map(m => parseInt(m.id.slice(1), 10))) + 1).padStart(4, "0");
  MESSAGES.push({ id, kid: k.id, type: s.type, sentAt: nowISO(), from: { ...k.guardians[0] }, f: s.f, body: s.body, read: false, confirmed: null, replies: [] });
  persistMessages();
  setFilter({ view: "unconfirmed", type: "all" });
  toast(`${k.name}${k.honor}の保護者から連絡が届きました`);
};
$("#resetMsgs").onclick = () => { resetMessages(); closeDetail(); setFilter({}); toast("サンプルに戻しました"); };

/* ───────── 起動 ───────── */
$("#me").textContent = `${STAFF.role}　${STAFF.name} 先生`;
$("#cls").innerHTML = `<option value="all">すべてのクラス</option>` + CLASSES.map(c => `<option value="${c.id}">${c.name}</option>`).join("");
$("#cls").onchange = e => setFilter({ cls: e.target.value });
$("#q").oninput = e => { state.q = e.target.value.trim(); renderFilters(); renderList(); };
addEventListener("hashchange", () => { const id = location.hash.slice(1); if (id && id !== state.sel) openDetail(id); });
renderFilters();
renderList();
const initial = location.hash.slice(1);
if (MESSAGES.some(m => m.id === initial)) openDetail(initial);
