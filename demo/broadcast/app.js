"use strict";
/* ───────── お知らせ一斉配信：一覧・詳細・作成 ───────── */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const W = ["日", "月", "火", "水", "木", "金", "土"];
const tm = t => (t ? t.replace(/^0(\d)/, "$1") : "");
function dayText(iso) {
  const t = todayISO();
  if (iso === t) return "今日";
  if (iso === addDays(t, -1)) return "昨日";
  if (iso === addDays(t, 1)) return "明日";
  const d = new Date(iso + "T00:00:00");
  return `${d.getMonth() + 1}月${d.getDate()}日（${W[d.getDay()]}）`;
}
const dtText = dt => { const [d, t] = dt.split("T"); return `${dayText(d)} ${tm(t)}`; };
function dtFull(dt) { const [d, t] = dt.split("T"); const x = new Date(d + "T00:00:00"); return `${x.getMonth() + 1}月${x.getDate()}日（${W[x.getDay()]}）${tm(t)}`; }
// お知らせの種類は使わない（ユーザー決定）。古いデータの cat は残っていても表示しない
const catPill = () => "";
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
let toastTimer;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600); }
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
  el.querySelector(".btn:last-child").focus();
}

/* ───────── 一覧 ───────── */
const VIEWS = { sent: "配信済み", scheduled: "予約", pending: "承認待ち", draft: "下書き" };
const state = { view: "sent", cat: "all", q: "", sel: null };
const sortKey = b => b.sentAt || b.scheduledAt || b.updatedAt || "";

function filtered() {
  const q = state.q.replace(/\s/g, "");
  return BROADCASTS.filter(b => b.status === state.view && (state.cat === "all" || b.cat === state.cat) &&
      (!q || (b.title + b.body).replace(/\s/g, "").includes(q)))
    .sort((a, b) => state.view === "scheduled" ? sortKey(a).localeCompare(sortKey(b)) : sortKey(b).localeCompare(sortKey(a)));
}
function renderFilters() {
  $("#views").innerHTML = Object.entries(VIEWS).map(([id, l]) =>
    `<button class="${state.view === id ? "on" : ""}" data-v="${id}">${l}<small>${BROADCASTS.filter(b => b.status === id).length}</small></button>`).join("");
  $("#views").querySelectorAll("button").forEach(b => b.onclick = () => { state.view = b.dataset.v; renderAll(); });
}
function readStat(b) {
  const total = recipientsOf(b).length, read = Object.keys(b.reads).filter(id => K[id]).length;
  return { total, read, p: pct(read, total) };
}
function renderList() {
  const list = filtered();
  if (!list.length) {
    $("#list").innerHTML = `<div class="empty">${{ sent: "配信済みのお知らせはありません", scheduled: "予約中のお知らせはありません", pending: "承認待ちのお知らせはありません", draft: "下書きはありません" }[state.view]}</div>`;
    return;
  }
  $("#list").innerHTML = list.map(b => {
    const n = recipientsOf(b).length;
    let stat;
    if (b.status === "sent") {
      const s = readStat(b);
      stat = `<div class="num">${b.requireAck ? "確認済み" : "既読"} <b>${s.p}%</b>　${s.read}/${s.total}名</div><div class="bar"><span style="width:${s.p}%;${s.p < 60 ? "background:var(--orange)" : ""}"></span></div>`;
    } else if (b.status === "scheduled") stat = `<div class="plan">配信予定<br><b>${dtFull(b.scheduledAt)}</b></div>`;
    else if (b.status === "pending") stat = `<div class="plan"><span class="pill orange">承認待ち</span><br>${dtText(b.requestedAt)} 依頼</div>`;
    else stat = `<div class="plan">${b.updatedAt ? `${dtText(b.updatedAt)} 保存` : "下書き"}</div>`;
    return `<div class="item" data-id="${b.id}" role="button" tabindex="0">
      <div style="min-width:0">
        <div class="l1">${catPill(b.cat)}${b.status === "draft" && b.returnNote ? `<span class="pill orange">差し戻し</span>` : ""}<span>宛先：${esc(targetLabel(b.target))}（${n}名）</span>${b.requireAck ? `<span class="pill blue">確認ボタンあり</span>` : ""}
          ${b.status === "sent" ? `<span>${dtText(b.sentAt)} 配信</span>` : ""}<span>${esc(b.author)}</span></div>
        <h3>${esc(b.title || "（タイトルなし）")}</h3>
        <div class="ex">${esc(b.body.replace(/\n+/g, " "))}</div>
        ${b.attachments.length ? `<div class="att">📎 ${b.attachments.map(esc).join("、")}</div>` : ""}
      </div>
      <div class="stat">${stat}</div>
    </div>`;
  }).join("");
}
$("#list").addEventListener("click", e => { const it = e.target.closest(".item"); if (it) openDetail(it.dataset.id); });
$("#list").addEventListener("keydown", e => { const it = e.target.closest(".item"); if (it && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openDetail(it.dataset.id); } });

/* ───────── 詳細 ───────── */
function sheet(id, side, inner) {
  closeSheet(id);
  const el = document.createElement("div");
  el.className = `backdrop ${side}`; el.id = id;
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${inner}</div>`;
  document.body.appendChild(el);
  document.body.classList.add("modal-open");
  return el;
}
function closeSheet(id) {
  $("#" + id)?.remove();
  if (!document.querySelector(".backdrop")) document.body.classList.remove("modal-open");
}

function openDetail(id) {
  state.sel = id;
  history.replaceState(null, "", "#" + id);
  const el = sheet("detail", "right", `<div class="sheet-head">
      <button class="back" data-close><svg viewBox="0 0 12 20"><path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>一覧</button>
      <div class="t">お知らせの詳細</div><span style="width:60px"></span></div>
    <div class="sheet-body" id="detailBody"></div>`);
  el.addEventListener("click", e => { if (e.target === el || e.target.closest("[data-close]")) closeDetail(); });
  renderDetail();
}
function closeDetail() { closeSheet("detail"); state.sel = null; history.replaceState(null, "", location.pathname); }

function renderDetail() {
  const b = BROADCASTS.find(x => x.id === state.sel);
  if (!b || !$("#detailBody")) return;
  const kids = recipientsOf(b);
  const word = b.requireAck ? "確認済み" : "既読";
  let statusCard = "", actions = "";
  if (b.status === "sent") {
    const s = readStat(b);
    const classes = CLASSES.map(c => ({ c, kids: kids.filter(k => k.cls === c.id) })).filter(x => x.kids.length);
    const unread = kids.filter(k => !b.reads[k.id]);
    statusCard = `<section class="card"><h4>${word}の状況<span class="spacer"></span><span class="h-hint" style="font-weight:500">保護者が${b.requireAck ? "「確認しました」を押した" : "開いた"}数</span></h4><div class="pad">
      <div class="big-stat"><b>${s.p}%</b><span>${s.read} / ${s.total}名（未${b.requireAck ? "確認" : "読"} ${s.total - s.read}名）</span></div>
      <div class="bar big"><span style="width:${s.p}%"></span></div>
      <div class="cls-rows">${classes.map(({ c, kids: ks }) => { const r = ks.filter(k => b.reads[k.id]).length, p = pct(r, ks.length);
        return `<div class="cls-row"><span>${c.name}</span><div class="bar"><span style="width:${p}%;background:${c.color}"></span></div><span class="n">${r}/${ks.length}名</span></div>`; }).join("")}</div>
    </div></section>
    <section class="card"><h4>未${b.requireAck ? "確認" : "読"}の園児（${unread.length}名）<span class="spacer"></span>${unread.length ? `<button class="btn small primary" id="remind">未${b.requireAck ? "確認" : "読"}の方に再通知</button>` : ""}</h4>
      <div class="pad">${unread.length ? `<div class="unread">${unread.map(k => `<span class="who"><span class="av" style="background:${C[k.cls].color}">${esc(k.mei[0])}</span>${esc(k.name)}<small style="color:var(--sub)">${C[k.cls].name}</small></span>`).join("")}</div>`
        : `<div style="color:#1E8E3E;font-weight:700">全員の保護者が${word}です 🎉</div>`}
      ${b.remind.length ? `<div class="remind-log">再通知の記録：${b.remind.map(r => `${dtText(r.at)}（${r.count}名）`).join("、")}</div>` : ""}</div></section>`;
    actions = `<button class="btn" id="dup">複製して新しく作る</button>`;
  } else if (b.status === "scheduled") {
    statusCard = `<section class="card"><h4>配信予定</h4><div class="pad"><div class="big-stat"><b style="font-size:24px">${dtFull(b.scheduledAt)}</b></div>
      <div style="color:var(--sub);font-size:13.5px;margin-top:6px">園児${kids.length}名の保護者に、この時刻に自動で配信されます。</div></div></section>`;
    actions = `<button class="btn primary" id="edit">編集</button><button class="btn green" id="sendNow">今すぐ配信</button><button class="btn" id="unschedule">予約を取り消して下書きに戻す</button>`;
  } else if (b.status === "pending") {
    statusCard = `<section class="card"><h4>承認待ち</h4><div class="pad"><div style="font-size:14px;line-height:1.7">${esc(b.author)}さんが ${dtText(b.requestedAt)} に承認を依頼しました。<br>${esc(approverText())}が承認すると、${b.scheduledAt ? `${dtFull(b.scheduledAt)}に` : "すぐに"}保護者に配信されます。</div></div></section>`;
    actions = canApprove() ? `<button class="btn green" id="approve">承認して配信</button><button class="btn danger" id="ret">差し戻す</button><button class="btn" id="edit">内容を直す</button>`
      : `<button class="btn" id="cancelReq">依頼を取り消して下書きに戻す</button>`;
  } else {
    if (b.returnNote) statusCard = `<section class="card"><h4>差し戻されました</h4><div class="pad"><div style="font-size:14px;line-height:1.7;color:#B25E00">${esc(b.returnNote)}</div>${b.returnedBy ? `<div style="font-size:12.5px;color:var(--sub);margin-top:4px">${esc(b.returnedBy)}</div>` : ""}</div></section>`;
    actions = `<button class="btn primary" id="edit">編集して${needsApproval("broadcast") ? "承認を依頼" : "配信"}</button><button class="btn danger" id="del">削除</button>`;
  }
  $("#detailBody").innerHTML = `
    <div class="d-head">${catPill(b.cat)}<span>宛先：${esc(targetLabel(b.target))}（${kids.length}名）</span>${b.requireAck ? `<span class="pill blue">確認ボタンあり</span>` : ""}</div>
    <h2 class="d-title">${esc(b.title || "（タイトルなし）")}</h2>
    <div class="d-head">${b.status === "sent" ? `${dtFull(b.sentAt)} 配信` : b.status === "scheduled" ? "予約中" : b.status === "pending" ? "承認待ち" : "下書き"}・作成者 ${esc(b.author)}${b.approvedBy ? `・承認 ${esc(b.approvedBy)}` : ""}</div>
    ${statusCard}
    <section class="card"><h4>本文</h4><div class="pad"><div class="body-text">${esc(b.body) || '<span style="color:var(--sub)">（本文なし）</span>'}</div>
      ${b.attachments.length ? `<div class="files">${b.attachments.map(f => `<span class="file">📎 ${esc(f)}</span>`).join("")}</div>` : ""}</div></section>
    <div class="d-actions">${actions}</div>`;

  const on = (sel, fn) => { const x = $(sel); if (x) x.onclick = fn; };
  on("#remind", () => {
    const n = kids.filter(k => !b.reads[k.id]).length;
    dialog({ title: "再通知しますか？", html: `<p>未${b.requireAck ? "確認" : "読"}の園児${n}名の保護者に、もう一度通知を送ります。</p>`,
      buttons: [{ label: "キャンセル" }, { label: "再通知する", cls: "primary", onClick: () => { b.remind.push({ at: nowISO(), count: n }); persistBroadcasts(); renderDetail(); toast(`${n}名の保護者に再通知しました`); } }] });
  });
  on("#dup", () => openComposer(null, b));
  on("#edit", () => openComposer(b.id));
  on("#sendNow", () => confirmSend(b, () => { b.status = "sent"; b.sentAt = nowISO(); delete b.scheduledAt; b.reads = {}; persistBroadcasts(); state.view = "sent"; renderAll(); toast("配信しました"); }));
  on("#approve", () => dialog({ title: "承認して配信しますか？", html: `<p><b>${esc(b.title)}</b></p><p>${b.scheduledAt && b.scheduledAt > nowISO() ? `${dtFull(b.scheduledAt)}に配信されます。` : `園児${kids.length}名の保護者に、すぐに届きます。`}</p>`,
    buttons: [{ label: "キャンセル" }, { label: "承認する", cls: "primary", onClick: () => { approveBroadcast(b, ME.name); aprLog({ kind: "broadcast", title: b.title, by: b.author, decision: "approved" }); state.view = b.status; renderAll(); toast("承認しました"); } }] }));
  on("#ret", () => dialog({ title: "差し戻しますか？", html: `<p>作成者に、直してほしいところを伝えます。</p><textarea id="retNote" rows="3" style="width:100%;margin-top:8px;border:1px solid rgba(60,60,67,.2);border-radius:10px;padding:8px 10px;font:inherit;font-size:14px" placeholder="例：持ち物をもう少しくわしく書いてください"></textarea>`,
    buttons: [{ label: "キャンセル" }, { label: "差し戻す", cls: "danger", keep: true, onClick: close => { const note = $("#retNote").value.trim(); if (!note) { $("#retNote").focus(); return; } close(); returnBroadcast(b, note, ME.name); aprLog({ kind: "broadcast", title: b.title, by: b.author, decision: "returned", note }); state.view = "draft"; renderAll(); toast("差し戻しました"); } }] }));
  on("#cancelReq", () => { b.status = "draft"; b.updatedAt = nowISO(); persistBroadcasts(); state.view = "draft"; renderAll(); toast("下書きに戻しました"); });
  on("#unschedule", () => { b.status = "draft"; b.updatedAt = nowISO(); delete b.scheduledAt; persistBroadcasts(); state.view = "draft"; renderAll(); toast("下書きに戻しました"); });
  on("#del", () => dialog({ title: "下書きを削除しますか？", html: `<p>「${esc(b.title || "（タイトルなし）")}」を削除します。元に戻せません。</p>`,
    buttons: [{ label: "キャンセル" }, { label: "削除", cls: "danger", onClick: () => { BROADCASTS = BROADCASTS.filter(x => x !== b); persistBroadcasts(); closeDetail(); renderAll(); toast("削除しました"); } }] }));
}
function confirmSend(b, onOk) {
  const n = recipientsOf(b).length;
  dialog({ title: "配信しますか？",
    html: `<p><b>${esc(b.title)}</b></p><p>宛先：${esc(targetLabel(b.target))}<br>園児${n}名の保護者に、すぐに届きます。配信後は取り消せません。</p>`,
    buttons: [{ label: "キャンセル" }, { label: "配信する", cls: "primary", onClick: onOk }] });
}

/* ───────── 作成・編集 ───────── */
let draft = null, editingId = null, original = "", errors = {};
const nextScheduleDefault = () => `${addDays(todayISO(), 1)}T08:00`;

function openComposer(id, copyFrom) {
  editingId = id;
  const src = id ? BROADCASTS.find(b => b.id === id) : copyFrom;
  draft = src ? {
    cat: src.cat, target: { all: src.target.all, classes: [...(src.target.classes || [])], ...(src.target.kids ? { kids: [...src.target.kids] } : {}) }, title: copyFrom ? src.title : src.title, body: src.body,
    attachments: [...src.attachments], requireAck: src.requireAck,
    when: src.status === "scheduled" ? "later" : "now", scheduledAt: src.scheduledAt || nextScheduleDefault(),
  } : { cat: "info", target: { all: true, classes: [] }, title: "", body: "", attachments: [], requireAck: false, when: "now", scheduledAt: nextScheduleDefault() };
  original = JSON.stringify(draft); errors = {}; kidQ = ""; kidOpen = !(draft.target.kids && draft.target.kids.length);
  const el = sheet("composer", "center", `<div class="sheet-head">
      <button class="linkbtn" data-cancel>キャンセル</button>
      <div class="t">${id ? "お知らせを編集" : "新しいお知らせ"}</div>
      <span style="width:84px"></span></div>
    <div class="sheet-body"><div class="compose"><div id="form"></div>
      <div><button class="btn ph-toggle" id="phToggle">保護者アプリでの見え方を表示</button>
      <div class="preview" id="preview"><div class="lb">保護者アプリでの見え方</div><div class="phone"><div class="ph-top">お知らせ</div><div class="ph-body" id="phBody"></div></div></div></div>
    </div></div>
    <div class="foot"><span class="sum" id="sendSum"></span>
      <button class="btn" id="saveDraft">下書き保存</button>
      <button class="btn primary" id="sendBtn"></button></div>`);
  el.addEventListener("click", e => { if (e.target.closest("[data-cancel]")) closeComposer(); });
  el.addEventListener("keydown", e => { if (e.key === "Escape" && !$(".dialog-backdrop")) closeComposer(); });
  $("#phToggle").onclick = () => { const p = $("#preview"); p.classList.toggle("show"); $("#phToggle").textContent = p.classList.contains("show") ? "見え方を閉じる" : "保護者アプリでの見え方を表示"; };
  $("#saveDraft").onclick = () => saveComposer("draft");
  $("#sendBtn").onclick = () => saveComposer(draft.when === "later" ? "scheduled" : "sent");
  renderForm();
  setTimeout(() => $("#fTitle")?.focus(), 50);
}
function closeComposer(force) {
  if (!force && JSON.stringify(draft) !== original) {
    dialog({ title: "編集内容を破棄しますか？", html: "<p>保存していない入力内容は失われます。下書き保存もできます。</p>",
      buttons: [{ label: "編集を続ける" }, { label: "破棄する", cls: "danger", onClick: () => closeComposer(true) }] });
    return;
  }
  closeSheet("composer"); draft = null;
}

let kidQ = "", kidOpen = true; // kidOpen：園児を選ぶ一覧を開いているか
const targetMode = t => (t.kids ? "kids" : t.all ? "all" : "cls");
function kidListHTML(d) {
  const q = kidQ.replace(/\s/g, "");
  const kids = KIDS.filter(k => k.status === "enrolled" && (!q || (k.sei + k.mei + k.seiK + k.meiK).includes(q)));
  if (!kids.length) return `<div class="sub-hint" style="padding:10px">該当する園児がいません</div>`;
  return CLASSES.map(c => {
    const ks = kids.filter(k => k.cls === c.id);
    return ks.length ? `<div class="kl-cls"><i style="background:${c.color}"></i>${c.name}</div>` + ks.map(k => {
      const on = d.target.kids.includes(k.id);
      return `<button type="button" class="kl-row ${on ? "on" : ""}" data-kid="${k.id}"><span class="ck">${on ? "✓" : ""}</span>
        <span class="av" style="background:${c.color}">${esc(k.mei[0])}</span><span class="kn">${esc(k.name)}<small>${esc(k.kana)}</small></span></button>`;
    }).join("") : "";
  }).join("");
}
function kidPicker(d) {
  const sel = d.target.kids.filter(id => K[id]);
  const chips = sel.map(id => `<span class="file"><span class="dot" style="background:${C[K[id].cls].color}"></span>${esc(K[id].name)}<button type="button" data-kid="${id}" aria-label="${esc(K[id].name)}を外す">✕</button></span>`).join("");
  if (!kidOpen) return `<div class="kid-picker done">
    <div class="sel">${chips}</div>
    <div class="kp-foot"><span class="sub-hint" style="margin:0">選択した園児：<b>${sel.length}名</b></span><button type="button" class="btn small" id="kidEdit">園児を選び直す</button></div>
  </div>`;
  return `<div class="kid-picker">
    <div class="sel">${chips || `<span class="sub-hint" style="margin:0">下の一覧から園児を選んでください</span>`}</div>
    <input type="search" id="kidQ" placeholder="園児名・ふりがなで検索" value="${esc(kidQ)}" autocomplete="off">
    <div class="kid-list" id="kidList">${kidListHTML(d)}</div>
    <div class="kp-foot"><span class="sub-hint" style="margin:0">選択中：<b>${sel.length}名</b></span>
      <button type="button" class="btn primary" id="kidDone" ${sel.length ? "" : "disabled"}>完了</button></div>
  </div>`;
}

function renderForm() {
  const d = draft, mode = targetMode(d.target), counts = Object.fromEntries(CLASSES.map(c => [c.id, KIDS.filter(k => k.status === "enrolled" && k.cls === c.id).length]));
  const all = KIDS.filter(k => k.status === "enrolled").length;
  $("#form").innerHTML = `
    <div class="fsec"><div class="lb">宛先<span class="req">必須</span></div>
      <div class="seg mode">${[["all", "全園児"], ["cls", "クラスを選ぶ"], ["kids", "園児を個別に選ぶ"]].map(([m, l]) => `<button type="button" data-mode="${m}" class="${mode === m ? "on" : ""}">${l}</button>`).join("")}</div>
      ${mode === "all" ? `<div class="sub-hint">在園児 ${all}名すべての保護者に届きます。</div>` : ""}
      ${mode === "cls" ? `<div class="pick" style="margin-top:10px">${CLASSES.map(c => `<button type="button" data-cls="${c.id}" class="${d.target.classes.includes(c.id) ? "on" : ""}"><i style="background:${c.color}"></i>${c.name}<small>${counts[c.id]}名</small></button>`).join("")}</div>
        <div class="sub-hint">クラスは複数選べます。</div>` : ""}
      ${mode === "kids" ? kidPicker(d) : ""}
      <div class="sub-hint">在園児の保護者に届きます（きょうだいがいる家庭には、それぞれの子の分が届きます）。</div>
      ${errors.target ? `<div class="errmsg">${errors.target}</div>` : ""}
    </div>
    <div class="fsec"><label for="fTitle">タイトル<span class="req">必須</span></label>
      <input type="text" id="fTitle" maxlength="40" value="${esc(d.title)}" placeholder="例：クリスマス会のご案内" class="${errors.title ? "err" : ""}">
      <div class="count"><span id="tCount">${d.title.length}</span>/40</div>
      ${errors.title ? `<div class="errmsg">${errors.title}</div>` : ""}
      <label for="fBody" style="margin-top:12px;display:block;font-size:13px;font-weight:700;color:var(--sub);margin-bottom:8px">本文<span class="req">必須</span></label>
      <textarea id="fBody" placeholder="保護者に伝えたい内容を入力してください" class="${errors.body ? "err" : ""}">${esc(d.body)}</textarea>
      ${errors.body ? `<div class="errmsg">${errors.body}</div>` : ""}
      <div class="lb" style="margin:12px 0 8px;font-size:13px;font-weight:700;color:var(--sub)">添付ファイル</div>
      <div class="files-edit">${d.attachments.map((f, i) => `<span class="file">📎 ${esc(f)}<button type="button" data-rmfile="${i}" aria-label="${esc(f)}を外す">✕</button></span>`).join("")}
        <button type="button" class="addfile" id="addFile">＋ ファイルを追加</button><input type="file" id="fileIn" multiple hidden accept=".pdf,image/*"></div>
      <div class="sub-hint">PDF・画像を添付できます（試作版のため、ファイル名だけを保存します）。</div>
    </div>
    <div class="fsec">
      <div class="opt"><div class="tx">「確認しました」ボタンを表示<small>保護者が押すと、誰が確認したかがわかります。大事なお知らせに。</small></div>
        <label class="switch"><input type="checkbox" id="fAck" ${d.requireAck ? "checked" : ""}><span></span></label></div>
      <div class="opt"><div class="tx">配信のタイミング</div>
        <div class="pick"><button type="button" data-when="now" class="${d.when === "now" ? "on" : ""}">今すぐ</button><button type="button" data-when="later" class="${d.when === "later" ? "on" : ""}">日時を指定</button></div></div>
      ${d.when === "later" ? `<input type="datetime-local" id="fAt" value="${esc(d.scheduledAt)}" step="300" class="${errors.at ? "err" : ""}">${errors.at ? `<div class="errmsg">${errors.at}</div>` : ""}` : ""}
    </div>`;
  const f = $("#form");
  f.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => {
    const m = b.dataset.mode;
    if (m === "all") d.target = { all: true, classes: [] };
    if (m === "cls") d.target = { all: false, classes: d.target.classes || [] };
    if (m === "kids") { d.target = { all: false, classes: [], kids: d.target.kids || [] }; kidOpen = !d.target.kids.length; }
    delete errors.target; renderForm();
  });
  f.querySelectorAll("[data-cls]").forEach(b => b.onclick = () => {
    const c = b.dataset.cls, cur = d.target.classes;
    const next = cur.includes(c) ? cur.filter(x => x !== c) : [...cur, c];
    d.target = { all: false, classes: CLASSES.map(x => x.id).filter(x => next.includes(x)) };
    delete errors.target; renderForm();
  });
  f.onclick = e => { // 何度描画しても1回だけ動くよう onclick にする
    const t = e.target.closest("[data-kid]");
    if (!t) return;
    const id = t.dataset.kid, cur = d.target.kids;
    d.target.kids = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
    if (!d.target.kids.length) kidOpen = true;
    delete errors.target;
    const y = $("#kidList")?.scrollTop;
    renderForm();
    if ($("#kidList")) $("#kidList").scrollTop = y;
  };
  if ($("#kidDone")) $("#kidDone").onclick = () => { kidOpen = false; kidQ = ""; renderForm(); toast(`${d.target.kids.length}名を宛先にしました`); };
  if ($("#kidEdit")) $("#kidEdit").onclick = () => { kidOpen = true; renderForm(); setTimeout(() => $("#kidQ")?.focus(), 30); };
  if ($("#kidQ")) $("#kidQ").oninput = e => { kidQ = e.target.value; $("#kidList").innerHTML = kidListHTML(d); };
  f.querySelectorAll("[data-when]").forEach(b => b.onclick = () => { d.when = b.dataset.when; delete errors.at; renderForm(); });
  f.querySelectorAll("[data-rmfile]").forEach(b => b.onclick = () => { d.attachments.splice(+b.dataset.rmfile, 1); renderForm(); });
  $("#addFile").onclick = () => $("#fileIn").click();
  $("#fileIn").onchange = e => { d.attachments.push(...[...e.target.files].map(x => x.name)); renderForm(); };
  $("#fTitle").oninput = e => { d.title = e.target.value; $("#tCount").textContent = d.title.length; if (errors.title) { delete errors.title; e.target.classList.remove("err"); } renderPreview(); };
  $("#fBody").oninput = e => { d.body = e.target.value; if (errors.body) { delete errors.body; e.target.classList.remove("err"); } renderPreview(); };
  $("#fAck").onchange = e => { d.requireAck = e.target.checked; renderPreview(); };
  if ($("#fAt")) $("#fAt").onchange = e => { d.scheduledAt = e.target.value; delete errors.at; renderForm(); };
  renderPreview();
}
function renderPreview() {
  const d = draft, n = recipientsOf(d).length;
  $("#phBody").innerHTML = `<div class="ph-card">
    <div class="from"><span>${SCHOOL}</span><span>${d.when === "later" && d.scheduledAt ? dtText(d.scheduledAt.slice(0, 16)) : "今"}</span></div>
    <h5>${d.title ? esc(d.title) : '<span class="ph-empty">タイトル</span>'}</h5>
    <div class="tx">${d.body ? esc(d.body) : '<span class="ph-empty">本文</span>'}</div>
    ${d.attachments.map(f => `<div class="file">📎 ${esc(f)}</div>`).join("")}
    ${d.requireAck ? `<button class="ack" type="button" tabindex="-1">確認しました</button>` : ""}
  </div>`;
  $("#sendSum").innerHTML = `宛先：<b>${esc(targetLabel(d.target))}</b>（園児${n}名の保護者）`;
  $("#sendBtn").textContent = needsApproval("broadcast") ? "承認を依頼" : d.when === "later" ? "予約する" : "配信する";
  $("#sendBtn").className = "btn primary";
}

function validate(full) {
  const d = draft; errors = {};
  if (full) {
    if (!d.title.trim()) errors.title = "タイトルを入力してください";
    if (!d.body.trim()) errors.body = "本文を入力してください";
    if (d.target.kids && !d.target.kids.length) errors.target = "宛先の園児を選んでください";
    else if (!d.target.kids && !d.target.all && !d.target.classes.length) errors.target = "宛先のクラスを選んでください";
    if (d.when === "later") {
      if (!d.scheduledAt) errors.at = "配信する日時を入力してください";
      else if (d.scheduledAt.slice(0, 16) <= nowISO()) errors.at = "これから先の日時を指定してください";
    }
  }
  return !Object.keys(errors).length;
}
function saveComposer(status) {
  if (!validate(status !== "draft")) {
    renderForm();
    toast("入力内容を確認してください");
    $("#form .err, #form .errmsg")?.scrollIntoView({ block: "center", behavior: "smooth" });
    return;
  }
  const d = draft;
  const commit = () => {
    let b = editingId ? BROADCASTS.find(x => x.id === editingId) : null;
    if (!b) {
      const id = "B" + String(Math.max(0, ...BROADCASTS.map(x => parseInt(x.id.slice(1), 10))) + 1).padStart(4, "0");
      b = { id, author: BC_STAFF.name, remind: [], reads: {} };
      BROADCASTS.push(b);
    }
    const asking = status !== "draft" && needsApproval("broadcast") && b.status !== "pending";
    if (asking) status = "pending";
    Object.assign(b, { cat: d.cat, target: d.target, title: d.title.trim(), body: d.body.trim(), attachments: d.attachments, requireAck: d.requireAck, status });
    delete b.sentAt; delete b.scheduledAt; delete b.updatedAt;
    if (status === "sent") { b.sentAt = nowISO(); b.reads = {}; }
    if (status === "scheduled") b.scheduledAt = d.scheduledAt.slice(0, 16);
    if (status === "draft") b.updatedAt = nowISO();
    if (status === "pending") { b.requestedAt = nowISO(); b.author = b.author || BC_STAFF.name; delete b.returnNote; if (d.when === "later") b.scheduledAt = d.scheduledAt.slice(0, 16); }
    else if (status !== "draft") delete b.returnNote;
    persistBroadcasts();
    closeComposer(true);
    state.view = status; state.cat = "all";
    renderAll();
    openDetail(b.id);
    toast({ sent: "配信しました", scheduled: `${dtFull(b.scheduledAt || "")}に配信を予約しました`, draft: "下書きを保存しました", pending: "承認を依頼しました" }[status]);
  };
  if (status !== "draft" && needsApproval("broadcast")) return dialog({ title: "承認を依頼しますか？", html: `<p><b>${esc(d.title.trim())}</b></p><p>${esc(approverText())}が承認すると、保護者に${d.when === "later" ? "予約の日時に" : ""}配信されます。</p>`,
    buttons: [{ label: "キャンセル" }, { label: "依頼する", cls: "primary", onClick: commit }] });
  if (status === "sent") confirmSend({ ...d, title: d.title.trim() }, commit); else commit();
}

function renderAll() { renderFilters(); renderList(); renderDetail(); }

/* ───────── 起動 ───────── */
$("#q").oninput = e => { state.q = e.target.value.trim(); renderList(); };
$("#resetBc").onclick = () => { resetBroadcasts(); closeDetail(); renderAll(); toast("サンプルに戻しました"); };
renderFilters();
renderList();
const initial = location.hash.slice(1);
const ib = BROADCASTS.find(b => b.id === initial);
if (ib) { state.view = ib.status; renderAll(); openDetail(ib.id); }
