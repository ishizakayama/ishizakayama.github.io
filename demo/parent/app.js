"use strict";
/* ───────── 保護者アプリ（にじいろノート） ─────────
   画面：ホーム／連絡／お知らせ（＋アンケート）／園での様子（＋ドキュメンテーション）／メッセージ、行事・献立、設定。
   職員の画面と同じデータ（localStorage）を読み書きする試作版。 */

/* ── 表示の小さな部品 ── */
const ICON = {
  home: `<path d="M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>`,
  send: `<path d="M4 12 20 4l-6 16-3-7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>`,
  news: `<path d="M6 3.5h9l4 4V20a.5.5 0 0 1-.5.5h-12A.5.5 0 0 1 6 20z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 11h7M9 14.5h7M9 7.5h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  day: `<circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  chat: `<path d="M4.5 5.5h15a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H10l-4.5 3.5V17h-1a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>`,
  cal: `<rect x="3.5" y="5" width="17" height="15.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 9.5h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
  survey: `<rect x="4.5" y="3.5" width="15" height="17" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m8 9 1.5 1.5L12.5 7.5M8 15l1.5 1.5 3-3M14.5 9.5h2M14.5 15.5h2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  photo: `<rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="10" r="1.8" fill="currentColor"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>`,
  thermo: `<path d="M10 14.5V5a2 2 0 1 1 4 0v9.5a3.5 3.5 0 1 1-4 0z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="17.5" r="1.4" fill="currentColor"/>`,
  clip: `<path d="m15.5 7.5-6.8 6.8a1.8 1.8 0 0 0 2.5 2.5l7.2-7.2a3.4 3.4 0 0 0-4.8-4.8L6.4 12a5 5 0 0 0 7.1 7.1l5.3-5.3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`,
  check: `<path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  chev: `<path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  yen: `<path d="M7 4l5 7 5-7M12 11v9M8 13.5h8M8 17h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  bell: `<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>`,
};
const svg = (name, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}">${ICON[name]}</svg>`;
const chev = `<span class="chev">${svg("chev", 16)}</span>`;
const icBox = (name, bg, fg) => `<span class="ic" style="background:${bg};color:${fg}">${svg(name)}</span>`;
const dShort = iso => { const d = new Date(iso + "T00:00:00"); return `${d.getMonth() + 1}/${d.getDate()}（${WK[d.getDay()]}）`; };
function whenText(at) {
  if (!at) return "";
  const [d, t] = at.split("T"), td = todayISO();
  const day = d === td ? "今日" : d === addDays(td, -1) ? "昨日" : dShort(d);
  return `${day} ${hmText(t)}`;
}
const back = (to, label = "戻る") => `<button class="back" data-go="${to}"><svg viewBox="0 0 12 20"><path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>${label}</button>`;

/* ── ログイン中の保護者と、表示中の園児 ── */
let ACCOUNTS = parentAccounts();
function account() {
  let a = ACCOUNTS.find(a => a.id === PARENT.account);
  if (!a) { // 見本：兄弟のいる家庭があればその母、なければ最初の家庭
    a = ACCOUNTS.find(x => x.kids.length > 1 && x.rel === "母") || ACCOUNTS.find(x => x.kids.includes("K0001")) || ACCOUNTS[0];
    PARENT.account = a.id; PARENT.kid = a.kids[0]; persistParent();
  }
  if (!a.kids.includes(PARENT.kid)) { PARENT.kid = a.kids[0]; persistParent(); }
  return a;
}
const kid = () => K[account() && PARENT.kid];
const clsOf = k => C[k.cls] || { name: "", color: "#8E8E93" };

/* ── このお子さんに届いたもの ── */
const myNews = k => BROADCASTS.filter(b => b.status === "sent" && recipientsOf(b).some(x => x.id === k.id)).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
const myDocus = k => DOCU.list.filter(d => d.status === "sent" && docuKids(d).some(x => x.id === k.id)).sort((a, b) => (b.sentAt || "").localeCompare(a.sentAt || ""));
const mySurveys = k => surveyFor(k.id).sort((a, b) => (surveyOpen(a) === surveyOpen(b) ? (b.sentAt || "").localeCompare(a.sentAt || "") : surveyOpen(a) ? -1 : 1));
const myMsgs = k => MESSAGES.filter(m => m.kid === k.id).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
const unreadNews = k => myNews(k).filter(b => !b.reads?.[k.id]).length;
const unreadDocu = k => myDocus(k).filter(d => !d.reads?.[k.id]).length;
const todoSurvey = k => mySurveys(k).filter(s => surveyOpen(s) && !surveyAnswered(s, k.id)).length;
const msgNew = k => myMsgs(k).filter(m => (m.replies || []).some(r => r.by === "staff" && !r.seen)).length;

/* ── 画面の切り替え（#home など） ── */
const TABS = [
  { id: "home", label: "ホーム", icon: "home" },
  { id: "contact", label: "連絡", icon: "send" },
  { id: "news", label: "お知らせ", icon: "news" },
  { id: "day", label: "園での様子", icon: "day" },
];
const go = h => { if (location.hash === "#" + h) render(); else location.hash = h; };
window.addEventListener("hashchange", () => { window.scrollTo(0, 0); render(); });

let photoURLs = [];
function render() {
  photoURLs.forEach(u => URL.revokeObjectURL(u)); photoURLs = [];
  const [route, a1, a2] = (location.hash.slice(1) || "home").split("/");
  const k = kid();
  const page = PAGES[route] || PAGES.home;
  const tab = TABS.find(t => t.id === route) ? route : ({ msg: "contact", morning: "contact", form: "contact", b: "news", survey: "news", docu: "day", cal: "home", me: "home", pay: "home", bill: "home" })[route] || "home";
  const out = page(k, a1, a2);
  $("#topIn").innerHTML = out.top;
  $("#kids").innerHTML = out.kids === false ? "" : kidsHTML(k);
  $("#main").innerHTML = out.main;
  document.querySelector(".composer")?.remove();
  if (out.after) out.after();
  $("#tabbar").innerHTML = TABS.map(t => {
    const n = t.id === "news" ? unreadNews(k) + todoSurvey(k) : t.id === "day" ? unreadDocu(k) : t.id === "contact" ? msgNew(k) : 0;
    return `<a href="#${t.id}" class="${t.id === tab ? "on" : ""}">${svg(t.icon, 26)}${t.label}${n ? `<span class="badge">${n}</span>` : ""}</a>`;
  }).join("");
}
function kidsHTML(k) {
  const a = account();
  return a.kids.map(id => K[id]).map(x => {
    const c = clsOf(x), n = unreadNews(x) + todoSurvey(x) + unreadDocu(x);
    return `<button class="kid ${x.id === k.id ? "on" : ""}" data-kid="${x.id}"><span class="av" style="background:${c.color}">${esc(x.mei[0])}</span>
      <span>${esc(x.mei)}${esc(x.honor)}<br><small>${esc(c.name)}</small></span>${n && x.id !== k.id ? `<span class="badge">${n}</span>` : ""}</button>`;
  }).join("");
}
const topTitle = (title, right = "") => `<h1>${title}</h1><span class="spacer"></span>${right}`;
const meBtn = () => { const a = account(); return `<button class="me" data-go="me"><span class="av" style="background:#8E8E93">${esc(a.name.split(" ")[1]?.[0] || a.name[0])}</span>${esc(a.rel)}</button>`; };

/* ───────── ホーム ───────── */
function dayStatus(k, iso) {
  const closed = closedReason(iso);
  if (closed) return { label: "お休み", sub: closed, pill: ["#F2F2F7", "#6E6E73"] };
  const a = attOf(k.id, iso);
  if (a.st === "absent") return { label: "お休み", sub: a.note ? `欠席の連絡：${a.note}` : "欠席", pill: ["#FFE5E3", "#D70015"] };
  if (a.in && a.out) return { label: "降園しました", sub: `${hmText(a.in)} 登園 → ${hmText(a.out)} 降園`, pill: ["#F3E5FB", "#8E35B8"] };
  if (a.in) return { label: "園にいます", sub: `${hmText(a.in)} に登園しました`, pill: ["#DFF6E5", "#1E8E3E"] };
  return { label: "まだ登園していません", sub: a.hint || "", pill: ["#F2F2F7", "#6E6E73"] };
}
const PAGES = {};
PAGES.home = k => {
  const t = todayISO(), day = getDay(t), st = dayStatus(k, t), a = attOf(k.id, t), h = day.home[k.id], closed = closedReason(t);
  const news = myNews(k).filter(b => !b.reads?.[k.id]).slice(0, 3);
  const doc = myDocus(k)[0];
  const evs = eventsOf(t).filter(e => e.cls === "all" || e.cls === k.cls);
  const lunch = enabledMeals().map(m => ({ m, d: dishList(dishesOf(t, m.key, kidVariant(k, m.key))) })).filter(x => x.d.length);
  let cta = "";
  if (!closed && a.st !== "absent") {
    cta = h && h.by === "parent"
      ? `<button class="cta" data-go="morning">${icBox("check", "#DFF6E5", "#1E8E3E")}<div class="main"><div class="t">今朝の様子を送りました</div><div class="s">${whenText(h.sentAt)}・体温 ${esc(h.temp)}℃${h.checked ? "・園が確認しました" : ""}</div></div>${chev}</button>`
      : `<button class="cta warn" data-go="morning">${icBox("thermo", "#FF9500", "#fff")}<div class="main"><div class="t">今朝の様子を送ってください</div><div class="s">体温・睡眠・朝ごはん・機嫌など</div></div>${chev}</button>`;
  }
  return {
    top: topTitle(`<img src="../icons/app/icon.svg" alt="" width="28" height="28" style="vertical-align:-6px;margin-right:8px;border-radius:7px">にじいろノート`, meBtn()),
    main: `
      <div class="card today"><div class="d">${dLabel(t)}　${esc(clsOf(k).name)}</div>
        <div class="st">${esc(k.mei)}${esc(k.honor)}<span class="pill" style="background:${st.pill[0]};color:${st.pill[1]}">${st.label}</span></div>
        ${st.sub ? `<div class="s muted" style="font-size:13px;margin-top:4px">${esc(st.sub)}</div>` : ""}
        ${closed ? "" : `<div class="kv"><div><span>登園</span><b>${a.in ? hmText(a.in) : "—"}</b></div><div><span>降園</span><b>${a.out ? hmText(a.out) : "—"}</b></div><div><span>朝の体温</span><b>${h?.temp ? esc(h.temp) + "℃" : "—"}</b></div></div>`}
      </div>
      ${cta ? `<div style="margin-top:10px">${cta}</div>` : ""}
      ${(() => { const u = billsOfKid(k.id).filter(b => !b.inv.paid); if (!u.length) return ""; const tot = u.reduce((a, b) => a + b.total, 0);
        return `<div style="margin-top:10px"><button class="cta pay" data-go="${u.length === 1 ? `bill/${u[0].ym}` : "pay"}">${icBox("yen", "#F5B82E", "#fff")}<div class="main"><div class="t">お支払いのお願い ${yen(tot)}</div><div class="s">${u.map(b => `${+b.ym.slice(5)}月分`).join("・")}・期限 ${dShort(u[0].mon.due)}</div></div>${chev}</button></div>`; })()}
      <div class="tiles" style="margin-top:10px">
        <button class="tile" data-go="contact">${icBox("send", "#FFE5E3", "#D70015")}欠席・遅刻</button>
        <button class="tile" data-go="morning">${icBox("thermo", "#DFF6E5", "#1E8E3E")}家庭での様子</button>
        <button class="tile" data-go="cal">${icBox("cal", "#E3EEFF", "#0060DF")}行事・献立</button>
        <button class="tile" data-go="day/docu">${icBox("photo", "#F3E5FB", "#8E35B8")}<span>ドキュメン<br>テーション</span>${unreadDocu(k) ? `<span class="badge">${unreadDocu(k)}</span>` : ""}</button>
      </div>
      <div class="sec-t">新しいお知らせ<button data-go="news">すべて見る</button></div>
      <div class="card">${news.length ? news.map(newsRow(k)).join("") : `<div class="empty" style="padding:20px">新しいお知らせはありません</div>`}</div>
      ${doc ? `<div class="sec-t">ドキュメンテーション<button data-go="day/docu">すべて見る</button></div><div class="card">${docuRow(k)(doc)}</div>` : ""}
      <div class="sec-t">今日の行事・給食<button data-go="cal">今月の予定</button></div>
      <div class="card pad">${closed ? `<div class="muted">${esc(closed)}のため、お休みです</div>` : `
        ${evs.length ? evs.map(e => `<div class="ev" style="font-weight:700">${esc(e.name)}${e.time ? `<span class="muted" style="font-weight:600"> ${hmText(e.time)}〜</span>` : ""}</div>`).join("") : `<div class="muted" style="font-size:14px">今日の行事はありません</div>`}
        ${lunch.map(x => `<div style="margin-top:10px"><span class="pill" style="background:#FFF0DB;color:#B25E00">${x.m.label}</span><div style="font-size:14.5px;margin-top:6px;line-height:1.6">${x.d.map(esc).join("、")}</div></div>`).join("")}`}
      </div>`,
  };
};

/* ───────── 連絡（欠席・遅刻など） ───────── */
const TYPE_ICON = { absence: "休", late: "遅", leaveEarly: "早", pickup: "迎", health: "体", other: "連" };
function msgSummary(m) {
  const f = m.f || {};
  switch (m.type) {
    case "absence": return `${dShort(f.dateFrom)}${f.dateTo && f.dateTo !== f.dateFrom ? `〜${dShort(f.dateTo)}` : ""}・${f.reason}${symText(f, false)}`;
    case "late": return `${dShort(f.date)} ${hmText(f.time)}ごろ登園${rsn(f.reason)}`;
    case "leaveEarly": return `${dShort(f.date)} ${hmText(f.time)}にお迎え・${f.who}${rsn(f.reason)}`;
    case "pickup": return `${dShort(f.date)} ${hmText(f.time)}・${f.who}`;
    case "health": return `${dShort(f.date)}${f.temp ? `・体温 ${f.temp}℃` : ""}`;
    default: return dShort(f.date);
  }
}
const typeTitle = t => (t === "other" ? "園への連絡" : `${MSG_TYPES[t].label}の連絡`);
const typePill = t => `<span class="pill" style="background:${MSG_TYPES[t].soft};color:${MSG_TYPES[t].text}">${MSG_TYPES[t].label}</span>`;
function msgState(m) {
  const sr = (m.replies || []).filter(r => r.by === "staff");
  if (sr.length) return { text: "園から返事があります", color: "#0060DF", fresh: sr.some(r => !r.seen) };
  if (m.confirmed) return { text: `園が確認しました（${whenText(m.confirmed.at)}）`, color: "#1E8E3E" };
  return { text: "送信済み・園の確認待ち", color: "#6E6E73" };
}
PAGES.contact = k => {
  const list = myMsgs(k);
  return {
    top: topTitle("連絡", meBtn()),
    main: `
      <div class="sec-t" style="margin-top:8px">園へ連絡する</div>
      <button class="cta" data-go="morning" style="margin-bottom:8px">${icBox("thermo", "#DFF6E5", "#1E8E3E")}<div class="main"><div class="t">今朝の様子（家庭での様子）</div><div class="s">体温・睡眠・朝ごはん・機嫌など、毎朝送ります</div></div>${chev}</button>
      <div class="types">${Object.entries(MSG_TYPES).map(([id, t]) => `<button class="type" data-go="form/${id}"><i style="background:${t.color}">${TYPE_ICON[id]}</i>${t.label}</button>`).join("")}</div>
      <div class="sec-t">これまでの連絡</div>
      <div class="card">${list.length ? list.map(m => { const s = msgState(m); return `<button class="row" data-go="msg/${m.id}">
        <div class="main"><div class="t">${typePill(m.type)} <span style="margin-left:4px">${esc(msgSummary(m))}</span></div>
        <div class="s" style="color:${s.color};font-weight:600">${s.fresh ? `<span class="dot" style="display:inline-block;margin-right:5px;vertical-align:1px"></span>` : ""}${s.text}</div>
        <div class="s">${whenText(m.sentAt)} 送信・${esc(m.from?.name || "")}</div></div>${chev}</button>`; }).join("") : `<div class="empty">まだ連絡はありません</div>`}</div>`,
  };
};

/* 連絡の入力フォーム */
let form = {};
function whoOptions(k) {
  const o = k.guardians.map(g => `${g.rel}（${g.name}）`);
  const gm = k.emergency.find(e => /祖/.test(e.rel));
  if (gm) o.push(`${gm.rel.split("・")[0]}（${gm.name}）`);
  o.push("そのほか");
  return o;
}
const REASONS = {
  absence: ["体調不良", "家庭の都合", "そのほか"],
  leaveEarly: ["通院", "体調不良", "家庭の都合", "そのほか"],
};
// 体調不良の原因（主な病気。登園の再開に登園届・意見書が必要なものを含む）
const ILLNESSES = ["かぜ", "インフルエンザ", "新型コロナウイルス", "胃腸炎（ノロ・ロタなど）", "RSウイルス", "溶連菌感染症", "手足口病", "ヘルパンギーナ", "アデノウイルス（プール熱）", "水ぼうそう", "おたふくかぜ", "とびひ", "結膜炎", "受診前・わからない"];
const SYMPTOMS = ["発熱", "せき", "鼻水", "嘔吐", "下痢", "発疹", "そのほか"];
const opts = (key, list, multi) => `<div class="opts" data-opts="${key}" ${multi ? "data-multi" : ""}>${list.map(o => `<button type="button" class="opt ${(multi ? (form[key] || []).includes(o) : form[key] === o) ? "on" : ""}" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div>`;
PAGES.form = (k, type) => {
  if (!MSG_TYPES[type]) return PAGES.contact(k);
  const t = todayISO(), fam = account().kids.filter(id => id !== k.id).map(id => K[id]);
  if (form._type !== type || form._kid !== k.id) form = { _type: type, _kid: k.id, dateFrom: t, dateTo: t, date: t, time: "", reason: "", illness: "", symptom: "", temp: "", who: "", whoOther: "", body: "", sib: [] };
  const fld = (label, html, req) => `<div class="fld"><div class="lb">${label}${req ? `<span class="req">必須</span>` : ""}</div>${html}</div>`;
  const date = key => `<input class="inp" type="date" data-f="${key}" min="${t}" value="${form[key]}">`;
  let f = "";
  if (type === "absence") f = fld("お休みする日", `<div class="two">${date("dateFrom")}<span class="muted">〜</span>${date("dateTo")}</div>`, true)
    + fld("理由", opts("reason", REASONS.absence), true)
    + (form.reason === "体調不良" ? fld("病名（わかれば）", opts("illness", ILLNESSES)) + fld("症状", opts("symptom", SYMPTOMS)) + fld("体温", `<div class="two"><input class="inp" inputmode="decimal" data-f="temp" placeholder="例：38.2" value="${esc(form.temp)}"><span class="muted">℃</span></div>`) : "");
  if (type === "late") f = fld("日にち", date("date"), true) + fld("登園の予定時刻", `<input class="inp" type="time" data-f="time" value="${form.time}">`, true);
  if (type === "leaveEarly") f = fld("日にち", date("date"), true) + fld("お迎えの時刻", `<input class="inp" type="time" data-f="time" value="${form.time}">`, true) + fld("お迎えに行く人", opts("who", whoOptions(k)), true)
    + (form.who === "そのほか" ? fld("お名前と続柄", `<input class="inp" data-f="whoOther" placeholder="例：叔母 佐藤 恵子" value="${esc(form.whoOther)}">`, true) : "") + fld("理由", opts("reason", REASONS.leaveEarly));
  if (type === "pickup") f = fld("日にち", date("date"), true) + fld("お迎えの時刻", `<input class="inp" type="time" data-f="time" value="${form.time}">`, true) + fld("お迎えに行く人", opts("who", whoOptions(k)), true)
    + (form.who === "そのほか" ? fld("お名前と続柄", `<input class="inp" data-f="whoOther" placeholder="例：叔母 佐藤 恵子" value="${esc(form.whoOther)}">`, true) : "");
  if (type === "health") f = fld("日にち", date("date"), true) + fld("体温", `<div class="two"><input class="inp" inputmode="decimal" data-f="temp" placeholder="例：36.8" value="${esc(form.temp)}"><span class="muted">℃</span></div>`);
  if (type === "other") f = fld("日にち", date("date"), true);
  const bodyReq = type === "health" || type === "other";
  f += fld("園へのメッセージ", `<textarea class="inp" data-f="body" placeholder="${bodyReq ? "様子や園へのお願いを書いてください" : "任意：補足があれば書いてください"}">${esc(form.body)}</textarea>`, bodyReq);
  if (fam.length && ["absence", "late", "pickup", "leaveEarly"].includes(type))
    f += fld("兄弟も同じ連絡をする", opts("sib", fam.map(x => `${x.mei}${x.honor}`), true));
  return {
    kids: false,
    top: `${back("contact", "連絡")}<span class="spacer"></span><b>${typeTitle(type)}</b><span class="spacer"></span><span style="width:52px"></span>`,
    main: `<div style="margin:6px 4px 10px;font-size:14px" class="muted">${esc(k.name)}（${esc(clsOf(k).name)}）</div>
      <div class="card form" id="cform">${f}</div><div id="ferr"></div>
      <div class="foot"><button class="btn primary block" data-act="sendMsg">送信する</button></div>
      <p class="note">送信すると担任と園の職員に届きます。園へのお願いや相談は「連絡」から送ってください。急ぎの場合や当日の朝8時30分以降は、園にお電話もお願いします。</p>`,
  };
};
function readForm() { document.querySelectorAll("#cform [data-f]").forEach(el => (form[el.dataset.f] = el.value.trim())); }
function sendMsg() {
  readForm();
  const k = kid(), type = form._type, errs = [], t = todayISO();
  const need = (v, msg) => { if (!v) errs.push(msg); };
  if (type === "absence") { need(form.dateFrom && form.dateTo, "お休みする日を選んでください"); if (form.dateTo < form.dateFrom) errs.push("終わりの日は、始まりの日より後にしてください"); need(form.reason, "理由を選んでください"); }
  else need(form.date, "日にちを選んでください");
  if (["late", "leaveEarly", "pickup"].includes(type)) need(form.time, "時刻を入れてください");
  if (["leaveEarly", "pickup"].includes(type)) { need(form.who, "お迎えに行く人を選んでください"); if (form.who === "そのほか") need(form.whoOther, "お迎えに行く人の名前と続柄を書いてください"); }
  if ((type === "health" || type === "other")) need(form.body, "園へのメッセージを書いてください");
  if ((form.dateFrom && form.dateFrom < t && type === "absence") || (form.date && form.date < t && type !== "absence")) errs.push("今日より前の日は選べません");
  if (form.temp && !(+form.temp >= 34 && +form.temp <= 42)) errs.push("体温は 36.5 のように数字で入れてください");
  if (errs.length) { $("#ferr").innerHTML = errs.map(e => `<div class="err" style="margin:8px 4px 0">${esc(e)}</div>`).join(""); return; }
  const a = account(), who = form.who === "そのほか" ? form.whoOther : form.who;
  const f = type === "absence" ? { dateFrom: form.dateFrom, dateTo: form.dateTo, reason: form.reason, illness: form.reason === "体調不良" ? form.illness : "", symptom: form.reason === "体調不良" ? form.symptom : "", temp: form.reason === "体調不良" ? form.temp : "" }
    : type === "late" ? { date: form.date, time: form.time, reason: "" }
    : type === "leaveEarly" ? { date: form.date, time: form.time, who, reason: form.reason }
    : type === "pickup" ? { date: form.date, time: form.time, who }
    : type === "health" ? { date: form.date, temp: form.temp } : { date: form.date };
  const targets = [k, ...a.kids.map(id => K[id]).filter(x => x.id !== k.id && (form.sib || []).includes(`${x.mei}${x.honor}`))];
  let seq = Math.max(0, ...MESSAGES.map(m => +m.id.slice(1) || 0));
  for (const x of targets) MESSAGES.push({ id: "M" + String(++seq).padStart(4, "0"), kid: x.id, type, sentAt: nowAt(), from: { name: a.name, rel: a.rel }, f: { ...f }, body: form.body, read: false, confirmed: null, replies: [] });
  persistMessages();
  form = {};
  toast(targets.length > 1 ? `${targets.length}人分の連絡を送りました` : "連絡を送りました");
  go("contact");
}

/* 連絡の詳細 */
PAGES.msg = (k, id) => {
  const m = MESSAGES.find(x => x.id === id);
  if (!m) return PAGES.contact(k);
  let changed = false;
  (m.replies || []).forEach(r => { if (r.by === "staff" && !r.seen) { r.seen = nowAt(); changed = true; } });
  if (changed) persistMessages();
  const f = m.f || {}, rows = [];
  const kv = (l, v) => v ? rows.push(`<div class="row" style="padding:10px 16px"><div class="s" style="width:96px;margin:0">${l}</div><div class="main" style="font-size:15px">${esc(v)}</div></div>`) : 0;
  if (m.type === "absence") { kv("お休みする日", `${dShort(f.dateFrom)}${f.dateTo !== f.dateFrom ? `〜${dShort(f.dateTo)}` : ""}`); kv("理由", f.reason); kv("病名", f.illness); kv("症状", f.symptom); kv("体温", f.temp && f.temp + "℃"); }
  else { kv("日にち", f.date && dShort(f.date)); kv("時刻", f.time && hmText(f.time)); kv("お迎え", f.who); kv("理由", f.reason); kv("体温", f.temp && f.temp + "℃"); }
  const s = msgState(m);
  return {
    kids: false,
    top: `${back("contact", "連絡")}<span class="spacer"></span><b>${typeTitle(m.type)}</b><span class="spacer"></span><span style="width:52px"></span>`,
    main: `<div class="card"><div class="pad" style="padding-bottom:4px">${typePill(m.type)}<div class="s muted" style="font-size:12.5px;margin-top:6px">${esc(K[m.kid]?.name)}・${whenText(m.sentAt)} ${esc(m.from?.name || "")}が送信</div></div>${rows.join("")}</div>
      <div class="sec-t">やりとり</div>
      <div class="thread">
        ${m.body ? `<div class="bub me">${esc(m.body)}</div><div class="meta me">${whenText(m.sentAt)}</div>` : ""}
        ${(m.replies || []).map(r => `<div class="bub ${r.by === "parent" ? "me" : "you"}">${esc(r.text)}</div><div class="meta ${r.by === "parent" ? "me" : "you"}">${r.by === "staff" ? esc(r.name) + "・" : ""}${whenText(r.at)}</div>`).join("")}
        ${m.confirmed && !(m.replies || []).some(r => r.by === "staff") ? `<div class="daysep">${esc(m.confirmed.by)}先生が確認しました（${whenText(m.confirmed.at)}）</div>` : ""}
        ${!m.confirmed ? `<div class="daysep">${s.text}</div>` : ""}
      </div>
      <div class="card" style="margin-top:14px"><div class="pad"><textarea class="inp" id="msgReply" placeholder="この連絡について、追加で伝えること" style="min-height:70px"></textarea>
        <div style="display:flex;gap:8px;margin-top:10px">${!m.confirmed ? `<button class="btn danger small" data-act="cancelMsg" data-id="${m.id}">この連絡を取り消す</button>` : ""}<span class="spacer"></span><button class="btn primary small" data-act="replyMsg" data-id="${m.id}">送信</button></div></div></div>`,
  };
};

/* 今朝の様子（家庭での様子）→ デイリーボードの「家庭での様子」に届く */
let morning = null;
PAGES.morning = k => {
  const t = todayISO(), h = getDay(t).home[k.id], closed = closedReason(t);
  if (!morning || morning._kid !== k.id) morning = { _kid: k.id, temp: h?.temp || "", bed: h?.sleep?.bed || "", wake: h?.sleep?.wake || "", breakfast: h?.breakfast || "", mood: h?.mood || "", ben: h?.ben || "", memo: (h?.memo ?? (h && h.by === "parent" && !h.sleep ? h.health : "")) || "" };
  const m = morning;
  const o = (key, list) => `<div class="opts" data-mopt="${key}">${list.map(x => `<button type="button" class="opt ${m[key] === x ? "on" : ""}" data-v="${x}">${x}</button>`).join("")}</div>`;
  const fld = (label, html, req) => `<div class="fld"><div class="lb">${label}${req ? `<span class="req">必須</span>` : ""}</div>${html}</div>`;
  return {
    kids: true,
    top: `${back("contact", "連絡")}<span class="spacer"></span><b>今朝の様子</b><span class="spacer"></span><span style="width:52px"></span>`,
    main: closed ? `<div class="empty">今日は${esc(closed)}のため、お休みです</div>` : `
      <div style="margin:6px 4px 10px;font-size:14px" class="muted">${dLabel(t)}・${esc(k.name)}${h && h.by === "parent" ? `<br><span style="color:#1E8E3E;font-weight:700">${whenText(h.sentAt)}に送信済み${h.checked ? "・園が確認しました" : ""}（直して送り直せます）</span>` : ""}</div>
      <div class="card form" id="mform">
        ${fld("体温", `<div class="two"><input class="inp" inputmode="decimal" data-m="temp" placeholder="例：36.6" value="${esc(m.temp)}"><span class="muted">℃</span></div>`, true)}
        ${fld("睡眠", `<div class="two"><input class="inp" type="time" data-m="bed" value="${m.bed}"><span class="muted">に寝て</span><input class="inp" type="time" data-m="wake" value="${m.wake}"><span class="muted">に起床</span></div>`)}
        ${fld("朝ごはん", o("breakfast", ["しっかり食べた", "少し食べた", "食べていない"]))}
        ${fld("機嫌", o("mood", ["良い", "ふつう", "悪い"]))}
        ${fld("うんち（今朝）", o("ben", ["出た", "出ていない", "ゆるい"]))}
        ${fld("園への連絡", `<textarea class="inp" data-m="memo" placeholder="例：少し鼻水が出ています。">${esc(m.memo)}</textarea>`)}
      </div><div id="ferr"></div>
      <div class="foot"><button class="btn primary block" data-act="sendMorning">送信する</button></div>
      <p class="note">37.5℃以上のときは、登園を控えてください。お休みするときは「欠席」から連絡してください。</p>`,
  };
};
function sendMorning() {
  const m = morning, k = kid(), t = todayISO();
  document.querySelectorAll("#mform [data-m]").forEach(el => (m[el.dataset.m] = el.value.trim()));
  if (!m.temp || !(+m.temp >= 34 && +m.temp <= 42)) { $("#ferr").innerHTML = `<div class="err" style="margin:8px 4px 0">体温を 36.5 のように数字で入れてください</div>`; return; }
  const parts = [m.bed && m.wake ? `睡眠 ${hmText(m.bed)}〜${hmText(m.wake)}` : "", m.breakfast && `朝ごはん ${m.breakfast}`, m.mood && `機嫌 ${m.mood}`, m.ben && `うんち ${m.ben}`].filter(Boolean);
  const day = editDay(t);
  day.home[k.id] = { temp: (+m.temp).toFixed(1), pool: day.home[k.id]?.pool || "", health: [parts.join("／"), m.memo].filter(Boolean).join("\n"),
    sentAt: nowAt(), by: "parent", checked: false, sleep: { bed: m.bed, wake: m.wake }, breakfast: m.breakfast, mood: m.mood, ben: m.ben, memo: m.memo };
  persistDaily();
  morning = null;
  toast(+m.temp >= 37.5 ? "送信しました。熱があるため、園から連絡することがあります" : "今朝の様子を送りました");
  go("home");
}

/* ───────── お知らせ・アンケート ───────── */
const newsRow = k => b => `<button class="row" data-go="b/${b.id}">${icBox(b.requireAck && !b.reads?.[k.id] ? "bell" : "news", b.reads?.[k.id] ? "#F2F2F7" : "#E3EEFF", b.reads?.[k.id] ? "#8E8E93" : "#0060DF")}
  <div class="main"><div class="t clip" style="${b.reads?.[k.id] ? "font-weight:500" : ""}">${esc(b.title)}</div><div class="s">${whenText(b.sentAt)}${b.requireAck && !b.reads?.[k.id] ? `・<b style="color:#D70015">確認をお願いします</b>` : ""}</div></div>
  ${b.reads?.[k.id] ? "" : `<span class="dot"></span>`}${chev}</button>`;
PAGES.news = (k, seg) => {
  const sv = seg === "survey";
  const list = myNews(k), svs = mySurveys(k);
  const ntodo = unreadNews(k), stodo = todoSurvey(k);
  return {
    top: topTitle("お知らせ", meBtn()),
    main: `<div class="seg"><button class="${sv ? "" : "on"}" data-go="news">お知らせ${ntodo ? `<span class="badge">${ntodo}</span>` : ""}</button><button class="${sv ? "on" : ""}" data-go="news/survey">アンケート${stodo ? `<span class="badge">${stodo}</span>` : ""}</button></div>
      ${sv ? `<div class="card">${svs.length ? svs.map(s => { const ans = surveyAnswered(s, k.id), op = surveyOpen(s); return `<button class="row" data-go="survey/${s.id}">${icBox("survey", op && !ans ? "#FFF0DB" : "#F2F2F7", op && !ans ? "#B25E00" : "#8E8E93")}
          <div class="main"><div class="t clip">${esc(s.title)}</div><div class="s">${op ? `回答期限 ${dShort(s.deadline)}` : "締め切りました"}${s.anonymous ? "・匿名" : ""}・${ans ? `<span style="color:#1E8E3E;font-weight:700">回答済み</span>` : op ? `<b style="color:#D70015">未回答</b>` : "未回答"}</div></div>${chev}</button>`; }).join("") : `<div class="empty">アンケートはありません</div>`}</div>`
      : `<div class="card">${list.length ? list.map(newsRow(k)).join("") : `<div class="empty">お知らせはありません</div>`}</div>`}`,
  };
};
PAGES.b = (k, id) => {
  const b = BROADCASTS.find(x => x.id === id);
  if (!b) return PAGES.news(k);
  // 確認が必要ないお知らせは、開いたら既読にする
  if (!b.requireAck && !b.reads?.[k.id]) { (b.reads ||= {})[k.id] = nowAt(); persistBroadcasts(); }
  const done = b.reads?.[k.id];
  return {
    kids: false,
    top: `${back("news", "お知らせ")}<span class="spacer"></span>`,
    main: `<div class="card pad article">${b.requireAck ? `<span class="pill" style="background:#FFE5E3;color:#D70015">確認をお願いします</span>` : ""}
      <h2>${esc(b.title)}</h2><div class="by">${whenText(b.sentAt)}・${esc(b.author || "みどりの森こども園")}</div>
      <div class="body">${esc(b.body)}</div>
      ${(b.attachments || []).map(f => `<div class="att">${svg("clip", 18)}<span>${esc(f)}</span><span class="spacer"></span><span class="muted" style="font-size:12px">試作版では開けません</span></div>`).join("")}
      ${b.requireAck ? `<div class="ack">${done ? `<div class="done-ack">${svg("check", 18)}確認しました（${whenText(done)}）</div>` : `<button class="btn primary block" data-act="ack" data-id="${b.id}">確認しました</button><p class="note" style="text-align:center">このお知らせは、確認したことを園に伝えてください</p>`}</div>` : ""}
    </div>`,
  };
};

PAGES.survey = (k, id) => {
  const s = SURVEYS.find(x => x.id === id);
  if (!s) return PAGES.news(k, "survey");
  const anon = s.anonymous, done = surveyAnswered(s, k.id);
  const ans = anon ? null : s.answers[k.id];
  const open = surveyOpen(s) && !(anon && done); // 匿名は、回答と人を結びつけないので、あとから直せない
  const v = ans?.values || {};
  const q = (x, i) => {
    let inp = "";
    if (!open) inp = anon ? "" : `<div style="font-size:15px">${esc(Array.isArray(v[x.id]) ? v[x.id].join("、") : v[x.id]) || `<span class="muted">（回答なし）</span>`}</div>`;
    else if (x.type === "single" || x.type === "multi") inp = `<div class="opts" data-sq="${x.id}" ${x.type === "multi" ? "data-multi" : ""}>${x.options.map(o => `<button type="button" class="opt ${(x.type === "multi" ? (v[x.id] || []).includes(o) : v[x.id] === o) ? "on" : ""}" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div>`;
    else if (x.type === "number") inp = `<input class="inp" inputmode="numeric" data-sq="${x.id}" value="${esc(v[x.id] || "")}" style="max-width:140px">`;
    else inp = `<textarea class="inp" data-sq="${x.id}" style="min-height:70px">${esc(v[x.id] || "")}</textarea>`;
    return `<div class="fld"><div class="lb">${i + 1}. ${esc(x.label)}${x.required ? `<span class="req">必須</span>` : ""}${x.type === "multi" && open ? `<span class="muted" style="font-weight:600">（いくつでも）</span>` : ""}</div>${inp}</div>`;
  };
  return {
    kids: false,
    top: `${back("news/survey", "アンケート")}<span class="spacer"></span>`,
    main: `<div class="card pad article"><span class="pill" style="background:#FFF0DB;color:#B25E00">アンケート</span>${anon ? ` <span class="pill" style="background:#E3EEFF;color:#0060DF">匿名</span>` : ""}<h2>${esc(s.title)}</h2>
        <div class="by">${esc(s.author)}・回答期限 ${dShort(s.deadline)}${!surveyOpen(s) ? "（締め切りました）" : ""}</div>
        <div class="body" style="margin-top:10px;font-size:14.5px">${esc(s.desc)}</div>
        ${anon ? `<div class="att" style="background:#E3EEFF;color:#0060DF;line-height:1.5">匿名のアンケートです。回答した人の名前は、園に伝わりません。送ったあとは直せません。</div>` : ""}</div>
      ${anon && done ? `<div class="done-ack" style="margin-top:14px">${svg("check", 18)}回答しました（匿名）</div>` : `
      <div style="margin:14px 4px 8px" class="muted">${anon ? "" : `<b style="color:var(--text)">${esc(k.name)}</b> について回答`}${ans ? `<span style="color:#1E8E3E;font-weight:700">・${whenText(ans.at)} 回答済み${open ? "（期限まで直せます）" : ""}</span>` : ""}</div>
      ${open || ans ? `<div class="card form" id="sform" data-id="${s.id}">${s.questions.map(q).join("")}</div>` : `<div class="empty">締め切りました</div>`}<div id="ferr"></div>`}
      ${open ? `<div class="foot"><button class="btn primary block" data-act="answer" data-id="${s.id}">${ans ? "回答を直して送る" : "回答する"}</button></div>` : ""}`,
  };
};
function answerSurvey(id) {
  const s = SURVEYS.find(x => x.id === id), k = kid(), values = {}, errs = [];
  for (const q of s.questions) {
    const el = document.querySelector(`#sform [data-sq="${q.id}"]`);
    if (!el) continue;
    if (q.type === "single") values[q.id] = el.querySelector(".opt.on")?.dataset.v || "";
    else if (q.type === "multi") values[q.id] = [...el.querySelectorAll(".opt.on")].map(b => b.dataset.v);
    else values[q.id] = el.value.trim();
    if (q.type === "number" && values[q.id] && !/^\d+$/.test(values[q.id])) errs.push(`「${q.label}」は数字で入れてください`);
    if (q.required && (!values[q.id] || (Array.isArray(values[q.id]) && !values[q.id].length))) errs.push(`「${q.label}」に答えてください`);
  }
  if (errs.length) { $("#ferr").innerHTML = errs.map(e => `<div class="err" style="margin:8px 4px 0">${esc(e)}</div>`).join(""); return; }
  if (s.anonymous && surveyAnswered(s, k.id)) return;
  saveSurveyAnswer(s, k.id, account().name, values);
  toast(s.anonymous ? "回答を送りました（匿名）" : "回答を送りました");
  go("news/survey");
}

/* ───────── 園での様子・ドキュメンテーション ───────── */
let viewDate = todayISO();
const docuRow = k => d => {
  const p = d.photos[0];
  return `<button class="row" data-go="docu/${d.id}">${p ? `<img class="dthumb" data-photo="${p.id}" ${p.sample ? `src="${sampleSrc(p.sample)}"` : ""} alt="">` : icBox("photo", "#F3E5FB", "#8E35B8")}
    <div class="main"><div class="t clip" style="${d.reads?.[k.id] ? "font-weight:500" : ""}">${esc(d.title)}</div><div class="s clip2">${esc(d.body.replace(/\n/g, " "))}</div><div class="s">${dShort(d.date)}・${esc(docuTargetLabel(d.target))}・写真${d.photos.length}枚</div></div>
    ${d.reads?.[k.id] ? "" : `<span class="dot"></span>`}${chev}</button>`;
};
function loadPhotos(root = document) {
  root.querySelectorAll("img[data-photo]:not([src])").forEach(async img => {
    try { const b = await PhotoDB.get(img.dataset.photo); if (b) { const u = URL.createObjectURL(b); photoURLs.push(u); img.src = u; } } catch (e) {}
  });
}
PAGES.day = (k, seg) => {
  if (seg === "docu") {
    const list = myDocus(k);
    return {
      top: topTitle("園での様子", meBtn()),
      main: `${daySeg(k, true)}<div class="card">${list.length ? list.map(docuRow(k)).join("") : `<div class="empty">まだありません</div>`}</div>`,
      after: () => loadPhotos(),
    };
  }
  const iso = viewDate, t = todayISO(), day = getDay(iso), closed = closedReason(iso), a = attOf(k.id, iso);
  const hm = day.home[k.id], hc = day.health?.[k.id], ml = day.meal?.[k.id] || {}, diary = day.diary?.[k.cls];
  let body;
  if (iso > t) body = `<div class="empty">まだこの日の記録はありません</div>`;
  else if (closed) body = `<div class="empty">${esc(closed)}のため、お休みです</div>`;
  else if (a.st === "absent") body = `<div class="empty">この日はお休みでした${a.note ? `（${esc(a.note)}）` : ""}</div>`;
  else {
    const meals = enabledMeals().map(m => {
      const r = ml[m.key], dishes = dishList(dishesOf(iso, m.key, kidVariant(k, m.key)));
      const lv = { all: 5, most: 4, half: 3, little: 2, none: 0 }[r?.amt] ?? -1;
      return `<div class="row" style="align-items:flex-start"><div class="main"><div class="meal"><span class="t">${m.label}</span><span class="spacer"></span>
        ${r ? `<span class="meter">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= lv ? "on" : ""}"></i>`).join("")}</span><span class="amt">${ML[r.amt].label}</span>${r.more ? `<span class="pill" style="background:#DFF6E5;color:#1E8E3E">おかわり</span>` : ""}` : `<span class="muted" style="font-size:13px">まだ記録がありません</span>`}</div>
        ${dishes.length ? `<div class="s" style="margin-top:6px">${dishes.map(esc).join("、")}</div>` : ""}</div></div>`;
    }).join("");
    const temps = [hc?.t1 && `${hc.t1}℃（${hmText(hc.t1at) || "朝"}）`, hc?.t2 && `${hc.t2}℃（${hmText(hc.t2at) || "午後"}）`].filter(Boolean);
    body = `
      <div class="card"><div class="kv pad" style="margin:0"><div><span>登園</span><b>${a.in ? hmText(a.in) : "—"}</b></div><div><span>降園</span><b>${a.out ? hmText(a.out) : "—"}</b></div><div><span>園での体温</span><b>${hc?.t1 ? esc(hc.t1) + "℃" : "—"}</b></div></div></div>
      <div class="sec-t">体調</div>
      <div class="card">
        <div class="row"><div class="s" style="width:80px;margin:0">検温</div><div class="main" style="font-size:15px">${temps.length ? temps.map(esc).join("　") : `<span class="muted">まだ記録がありません</span>`}</div></div>
        <div class="row"><div class="s" style="width:80px;margin:0">機嫌</div><div class="main" style="font-size:15px">${esc(hc?.mood || "—")}</div></div>
        ${hc?.sym?.length ? `<div class="row"><div class="s" style="width:80px;margin:0">気になる様子</div><div class="main">${hc.sym.map(s => `<span class="tag">${esc(s)}</span>`).join("")}</div></div>` : ""}
        ${hc?.ben ? `<div class="row"><div class="s" style="width:80px;margin:0">うんち</div><div class="main" style="font-size:15px">${esc(hc.ben)}</div></div>` : ""}
        ${hc?.memo ? `<div class="row"><div class="s" style="width:80px;margin:0">先生から</div><div class="main" style="font-size:15px;white-space:pre-wrap">${esc(hc.memo)}</div></div>` : ""}
      </div>
      ${meals ? `<div class="sec-t">食事</div><div class="card">${meals}</div>` : ""}
      ${diary?.activity ? `<div class="sec-t">${esc(clsOf(k).name)}の${iso === t ? "今日" : "この日"}の活動</div><div class="card pad" style="font-size:15px;line-height:1.7;white-space:pre-wrap">${esc(diary.activity)}</div>` : ""}
      ${hm ? `<div class="sec-t">家庭から送った様子</div><div class="card pad" style="font-size:14px;line-height:1.7"><b>${esc(hm.temp)}℃</b>　<span class="muted">${whenText(hm.sentAt)}</span><div style="white-space:pre-wrap">${esc(hm.health)}</div></div>` : ""}`;
  }
  const rel = iso === t ? "今日" : iso === addDays(t, -1) ? "昨日" : "";
  return {
    top: topTitle("園での様子", meBtn()),
    main: `${daySeg(k, false)}
      <div class="dnav"><button data-step="-1">‹</button><div class="lbl">${dLabel(iso)}<small>${rel || "&nbsp;"}</small><input type="date" data-vdate value="${iso}" max="${t}"></div><button data-step="1" ${iso >= t ? "disabled" : ""}>›</button></div>
      ${body}`,
  };
};
const daySeg = (k, docu) => { const n = unreadDocu(k); return `<div class="seg"><button class="${docu ? "" : "on"}" data-go="day">その日の様子</button><button class="${docu ? "on" : ""}" data-go="day/docu">ドキュメンテーション${n ? `<span class="badge">${n}</span>` : ""}</button></div>`; };
PAGES.docu = (k, id) => {
  const d = DOCU.list.find(x => x.id === id);
  if (!d) return PAGES.day(k, "docu");
  if (!d.reads?.[k.id]) { (d.reads ||= {})[k.id] = nowAt(); persistDocu(); }
  return {
    kids: false,
    top: `${back("day/docu", "一覧")}<span class="spacer"></span>`,
    main: `<div class="card pad article"><span class="pill" style="background:#F3E5FB;color:#8E35B8">ドキュメンテーション</span>
      <h2>${esc(d.title)}</h2><div class="by">${dLabel(d.date)}・${esc(docuTargetLabel(d.target))}・${esc(d.author)}</div>
      <div class="body">${esc(d.body)}</div>
      <div class="photos">${d.photos.map(p => `<div class="photo"><img data-photo="${p.id}" ${p.sample ? `src="${sampleSrc(p.sample)}"` : ""} alt="${esc(p.cmt)}">${p.cmt ? `<div class="cmt">${esc(p.cmt)}</div>` : ""}</div>`).join("")}</div>
      <p class="note">写真の保存・SNSへの投稿はご遠慮ください。ほかのお子さんが写っていることがあります。</p></div>`,
    after: () => loadPhotos(),
  };
};

/* ───────── 行事・献立 ───────── */
let calMonth = todayISO().slice(0, 7);
PAGES.cal = k => {
  const [y, m] = calMonth.split("-").map(Number), t = todayISO();
  const days = [], d = new Date(y, m - 1, 1);
  while (d.getMonth() === m - 1) { days.push(isoOf(d)); d.setDate(d.getDate() + 1); }
  const rows = days.map(iso => {
    const w = new Date(iso + "T00:00:00").getDay(), md = MENU.days[iso];
    const evs = eventsOf(iso).filter(e => e.cls === "all" || e.cls === k.cls);
    const meals = enabledMeals().map(x => ({ x, d: dishList(dishesOf(iso, x.key, kidVariant(k, x.key))) })).filter(o => o.d.length);
    const hol = HOLIDAYS[iso], closed = md?.closed;
    if (!evs.length && !meals.length && !hol && !closed) return "";
    return `<div class="cal-day ${w === 6 ? "sat" : w === 0 || hol ? "sun" : ""} ${iso === t ? "today-row" : ""}"><div class="dd"><b>${+iso.slice(8)}</b><span>${WK[w]}</span></div>
      <div class="main" style="flex:1;min-width:0">${hol ? `<div class="ev" style="color:#D70015">${esc(hol)}</div>` : ""}${closed ? `<div class="ev muted">${esc(md.note || "休園日")}</div>` : ""}
      ${evs.map(e => `<div class="ev">${esc(e.name)}${e.time ? `<small>${hmText(e.time)}〜</small>` : ""}${e.cls !== "all" ? `<small>${esc(evClassLabel(e.cls))}</small>` : ""}</div>`).join("")}
      ${meals.map(o => `<div class="ln">${enabledMeals().length > 1 ? `<b>${o.x.short}</b> ` : ""}${o.d.map(esc).join("、")}</div>`).join("")}</div></div>`;
  }).join("");
  return {
    kids: true,
    top: `${back("home", "ホーム")}<span class="spacer"></span><b>行事・献立</b><span class="spacer"></span><span style="width:60px"></span>`,
    main: `<div class="mnav"><button data-month="-1">‹ 前の月</button><b>${y}年${m}月</b><button data-month="1">次の月 ›</button></div>
      <div class="card">${rows || `<div class="empty">この月の予定・献立は、まだ公開されていません</div>`}</div>
      <p class="note">アレルギーのあるお子さんの除去食・代替食は、園の栄養士と確認したうえで提供しています。</p>`,
  };
};

/* ───────── お支払い（試作版：本物のお金は動かない） ───────── */
PAGES.pay = k => {
  const list = billsOfKid(k.id), un = list.filter(b => !b.inv.paid), done = list.filter(b => b.inv.paid);
  const row = b => `<button class="row" data-go="bill/${b.ym}"><div class="main"><div class="t">${ymLabelB(b.ym)}分</div>
    <div class="s">${b.inv.paid ? `${whenText(b.inv.paid.at)} 支払い済み・${esc(PAY_METHODS[b.inv.paid.method] || "")}` : `支払期限 ${dShort(b.mon.due)}${b.mon.due < todayISO() ? "（期限を過ぎています）" : ""}`}</div></div>
    <b style="font-size:16px;${b.inv.paid ? "" : "color:#D70015"}">${yen(b.total)}</b>${chev}</button>`;
  return {
    kids: false,
    top: `${back("home", "ホーム")}<span class="spacer"></span><b>お支払い</b><span class="spacer"></span><span style="width:60px"></span>`,
    main: `<p class="note" style="margin:0 4px 10px">${esc(list[0]?.fam.map(x => x.mei).join("・") || "")}${list.length ? "の分を、まとめて請求しています。" : ""}</p>
      <div class="sec-t">お支払いが必要なもの</div>
      <div class="card">${un.map(row).join("") || `<div class="empty" style="padding:20px">お支払いが必要なものはありません</div>`}</div>
      ${done.length ? `<div class="sec-t">支払い済み</div><div class="card">${done.map(row).join("")}</div>` : ""}
      <p class="note">クレジットカード・QRコード決済で支払えます。口座振替を使いたいときは、園にご相談ください。</p>`,
  };
};
let payMethod = "card";
PAGES.bill = (k, ym) => {
  const b = billsOfKid(k.id).find(x => x.ym === ym);
  if (!b) return PAGES.pay(k);
  const { inv, fam, mon } = b;
  const lines = fam.map(x => {
    const ls = inv.lines.filter(l => l.kid === x.id); if (!ls.length) return "";
    return `<div class="sec-t">${esc(x.name)}（${esc(clsOf(x).name)}）</div><div class="card pad">${ls.map(l => `<div class="bl"><div>${esc(l.name)}${l.ext ? `<small>${l.ext.days}日・合計${l.ext.mins}分</small>` : ""}</div><b>${yen(l.amount)}</b></div>`).join("")}</div>`;
  }).join("") + ((inv.adds || []).length ? `<div class="sec-t">そのほか</div><div class="card pad">${inv.adds.map(l => `<div class="bl"><div>${esc(l.name)}</div><b>${yen(l.amount)}</b></div>`).join("")}</div>` : "");
  const m = (id, label, sub) => `<button class="method ${payMethod === id ? "on" : ""}" data-pm="${id}"><span class="rd"></span><div>${label}<small>${sub}</small></div></button>`;
  return {
    kids: false,
    top: `${back("pay", "お支払い")}<span class="spacer"></span><b>${ymLabelB(ym)}分</b><span class="spacer"></span><span style="width:60px"></span>`,
    main: `<div class="card pad"><div class="bill-total"><span>${inv.paid ? "お支払い済み" : "お支払い金額"}</span><b>${yen(b.total)}</b></div>
        <div class="muted" style="font-size:13px;margin-top:4px">${inv.paid ? `${whenText(inv.paid.at)}・${esc(PAY_METHODS[inv.paid.method] || "")}` : `支払期限 ${dShort(mon.due)}`}</div></div>
      ${lines}
      ${inv.paid ? `<div class="foot"><button class="btn block" data-act="receipt" data-id="${ym}">領収書を見る</button></div>`
        : `<div class="sec-t">支払い方法</div><div class="methods">${m("card", "クレジットカード", "Visa・Mastercard・JCB など")}${m("qr", "QRコード決済", "PayPay など")}</div>
          <div class="foot"><button class="btn primary block" data-act="pay" data-id="${ym}">${yen(b.total)}を支払う</button></div>
          <p class="note" style="text-align:center">試作版です。ボタンを押しても、本物のお金は動きません。</p>`}`,
  };
};
function openReceipt(ym) {
  const b = billsOfKid(kid().id).find(x => x.ym === ym); if (!b?.inv.paid) return;
  const s = sheet("領収書", `<div class="receipt"><h2>領収書</h2>
      <div>${esc(b.fam[0].guardians[0]?.name || "")} 様</div>
      <div class="amt">${yen(b.total)}</div>
      <div>但し　${ymLabelB(ym)}分 保育料等として（${esc(b.fam.map(x => x.name).join("・"))}）</div>
      <div>上記の金額を、正に領収いたしました。</div>
      <div style="margin-top:10px">受領日：${b.inv.paid.at.slice(0, 4)}年${+b.inv.paid.at.slice(5, 7)}月${+b.inv.paid.at.slice(8, 10)}日　支払い方法：${esc(PAY_METHODS[b.inv.paid.method] || "")}</div>
      <div style="margin-top:14px;text-align:right">${esc(ORG.school.corp)}<br>${esc(ORG.school.name)}</div>
      <div class="muted" style="font-size:11.5px;margin-top:10px">※ 試作版の見本です（架空の園）。</div></div>
    <button class="btn primary block" data-print style="margin-top:12px">印刷・PDFで保存</button>`);
  s.el.querySelector("[data-print]").onclick = () => { document.body.classList.add("print-rcpt"); addEventListener("afterprint", () => document.body.classList.remove("print-rcpt"), { once: true }); window.print(); };
}
function payNow(ym) {
  const b = billsOfKid(kid().id).find(x => x.ym === ym); if (!b || b.inv.paid) return;
  dialog({ title: `${yen(b.total)}を支払いますか？`, html: `${PAY_METHODS[payMethod]}で支払います。<br><br><span style="font-size:13px">本番では、ここから決済代行会社の画面に移ってカードやQRコードで支払います（園のアプリはカード番号を持ちません）。試作版のため、本物のお金は動かず、支払い済みとして記録だけします。</span>`, buttons: [
    { label: "やめる" },
    { label: "支払う（試作）", cls: "primary", onClick: () => { payBill(ym, famId(b.fam), payMethod, account().name); toast("お支払いが完了しました"); render(); } },
  ] });
}

/* ───────── 設定（アカウント・通知） ───────── */
PAGES.me = k => {
  const a = account();
  const sw = (key, label, sub) => `<div class="row"><div class="main"><div class="t">${label}</div><div class="s">${sub}</div></div><label class="switch"><input type="checkbox" data-notify="${key}" ${PARENT.notify[key] ? "checked" : ""}><span></span></label></div>`;
  return {
    kids: false,
    top: `${back("home", "ホーム")}<span class="spacer"></span><b>設定</b><span class="spacer"></span><span style="width:60px"></span>`,
    main: `<div class="card"><div class="row"><span class="av" style="background:#8E8E93;width:44px;height:44px;font-size:18px">${esc(a.name.split(" ")[1]?.[0] || a.name[0])}</span>
        <div class="main"><div class="t">${esc(a.name)}（${esc(a.rel)}）</div><div class="s">${esc(a.email)}</div></div></div></div>
      <div class="sec-t">お子さん</div>
      <div class="card">${a.kids.map(id => K[id]).map(x => `<div class="row"><span class="av" style="background:${clsOf(x).color}">${esc(x.mei[0])}</span><div class="main"><div class="t">${esc(x.name)}</div><div class="s">${esc(clsOf(x).name)}・${esc(x.nintei)}</div></div></div>`).join("")}</div>
      <div class="sec-t">通知</div>
      <div class="card">${sw("push", "アプリの通知", "お知らせや、連絡への返事が届いたとき")}${sw("mail", "メールでも知らせる", "アプリの通知が届かないときのため")}</div>
      <p class="note">iPhoneでは、Safariの共有ボタンから「ホーム画面に追加」したアプリで、通知を受け取れます。</p>
      <div class="sec-t">そのほか</div>
      <div class="card">
        <button class="row" data-go="pay"><div class="main"><div class="t">お支払い</div><div class="s">園への請求・支払い・領収書</div></div>${chev}</button>
        <button class="row" data-act="howto"><div class="main"><div class="t">ホーム画面に追加する方法</div></div>${chev}</button>
        <div class="row"><div class="main"><div class="t">プライバシーポリシー</div><div class="s">本番の公開までに用意します</div></div></div>
        <div class="row"><div class="main"><div class="t muted">ログアウト</div><div class="s">試作版にはログインがありません</div></div></div>
      </div>
      <p class="note" style="text-align:center">にじいろノート 保護者アプリ（試作版）<br>みどりの森こども園</p>`,
  };
};

/* ───────── 操作 ───────── */
function sheet(title, html) {
  const el = document.createElement("div");
  el.className = "sheet-bg";
  el.innerHTML = `<div class="sheet"><div class="grab"></div><h3>${title}</h3>${html}</div>`;
  document.body.appendChild(el); document.body.classList.add("modal-open");
  const close = () => { el.remove(); document.body.classList.remove("modal-open"); };
  el.addEventListener("click", e => { if (e.target === el) close(); });
  return { el, close };
}
function demoSwitch() {
  const cur = account();
  const s = sheet("見本の家庭を切り替え", `<p class="note" style="margin:-4px 4px 12px">本番では、それぞれの保護者が自分のアカウントでログインします。試作版では、園児台帳の保護者に切り替えて表示を確かめられます。</p>
    <div class="card">${ACCOUNTS.map(a => `<button class="row" data-acc="${a.id}"><div class="main"><div class="t">${esc(a.name)}（${esc(a.rel)}）${a.id === cur.id ? `<span class="pill" style="background:#E3EEFF;color:#0060DF;margin-left:6px">表示中</span>` : ""}</div>
      <div class="s">${a.kids.map(id => `${esc(K[id].name)}・${esc(clsOf(K[id]).name)}`).join("／")}</div></div></button>`).join("")}</div>`);
  s.el.addEventListener("click", e => {
    const b = e.target.closest("[data-acc]"); if (!b) return;
    const a = ACCOUNTS.find(x => x.id === b.dataset.acc);
    PARENT.account = a.id; PARENT.kid = a.kids[0]; persistParent(); form = {}; morning = null;
    s.close(); toast(`${a.name}さんの画面にしました`); go("home");
  });
}

document.addEventListener("click", e => {
  const g = e.target.closest("[data-go]");
  if (g) { e.preventDefault(); go(g.dataset.go); return; }
  const kb = e.target.closest("[data-kid]");
  if (kb) { PARENT.kid = kb.dataset.kid; persistParent(); form = {}; morning = null; render(); return; }
  // 選択肢（連絡フォーム）
  const ob = e.target.closest("[data-opts] .opt");
  if (ob) {
    readForm();
    const box = ob.parentElement, key = box.dataset.opts, v = ob.dataset.v;
    if (box.hasAttribute("data-multi")) { const arr = form[key] ||= []; const i = arr.indexOf(v); i < 0 ? arr.push(v) : arr.splice(i, 1); }
    else form[key] = form[key] === v ? "" : v;
    render(); return;
  }
  const mb = e.target.closest("[data-mopt] .opt");
  if (mb) {
    document.querySelectorAll("#mform [data-m]").forEach(el => (morning[el.dataset.m] = el.value.trim()));
    const key = mb.parentElement.dataset.mopt; morning[key] = morning[key] === mb.dataset.v ? "" : mb.dataset.v; render(); return;
  }
  const sb = e.target.closest("[data-sq] .opt");
  if (sb) {
    const box = sb.parentElement;
    if (box.hasAttribute("data-multi")) sb.classList.toggle("on");
    else { const on = sb.classList.contains("on"); box.querySelectorAll(".opt").forEach(x => x.classList.remove("on")); if (!on) sb.classList.add("on"); }
    return;
  }
  const st = e.target.closest("[data-step]");
  if (st && !st.disabled) { viewDate = addDays(viewDate, +st.dataset.step); if (viewDate > todayISO()) viewDate = todayISO(); render(); return; }
  const mo = e.target.closest("[data-month]");
  if (mo) { const [y, m] = calMonth.split("-").map(Number), d = new Date(y, m - 1 + +mo.dataset.month, 1); calMonth = isoOf(d).slice(0, 7); render(); return; }
  const pm = e.target.closest("[data-pm]");
  if (pm) { payMethod = pm.dataset.pm; render(); return; }
  const act = e.target.closest("[data-act]");
  if (!act) return;
  const id = act.dataset.id;
  switch (act.dataset.act) {
    case "sendMsg": sendMsg(); break;
    case "pay": payNow(id); break;
    case "receipt": openReceipt(id); break;
    case "sendMorning": sendMorning(); break;
    case "answer": answerSurvey(id); break;
    case "ack": { const b = BROADCASTS.find(x => x.id === id); (b.reads ||= {})[kid().id] = nowAt(); persistBroadcasts(); toast("確認したことを園に伝えました"); render(); break; }
    case "replyMsg": {
      const text = $("#msgReply").value.trim(); if (!text) return;
      const m = MESSAGES.find(x => x.id === id); (m.replies ||= []).push({ by: "parent", name: account().name, text, at: nowAt() }); m.read = false;
      persistMessages(); toast("送信しました"); render(); break;
    }
    case "cancelMsg": dialog({ title: "この連絡を取り消しますか？", html: "園にはまだ確認されていません。取り消すと、園の画面からも消えます。", buttons: [
      { label: "やめる" },
      { label: "取り消す", cls: "danger", onClick: () => { MESSAGES = MESSAGES.filter(x => x.id !== id); persistMessages(); toast("連絡を取り消しました"); go("contact"); } },
    ] }); break;
    case "howto": sheet("ホーム画面に追加する方法", `<div class="card pad" style="font-size:14.5px;line-height:1.8">
      <b>iPhone（Safari）</b><br>1. Safariでこのページを開きます<br>2. 画面下の共有ボタン（四角から上向きの矢印）をタップ<br>3.「ホーム画面に追加」を選び、「追加」をタップ<br>4. ホーム画面の「にじいろノート」から開くと、通知を受け取れます<br><br>
      <b>Android（Chrome）</b><br>1. Chromeでこのページを開きます<br>2. 右上の︙メニューから「ホーム画面に追加」または「アプリをインストール」を選びます</div>`); break;
  }
});
document.addEventListener("change", e => {
  if (e.target.matches("[data-vdate]") && e.target.value) { viewDate = e.target.value > todayISO() ? todayISO() : e.target.value; render(); }
  if (e.target.matches("[data-notify]")) { PARENT.notify[e.target.dataset.notify] = e.target.checked; persistParent(); toast(e.target.checked ? "オンにしました" : "オフにしました"); }
  if (e.target.matches("#cform [data-f]")) readForm();
});
$("#demoSwitch").addEventListener("click", demoSwitch);
render();
