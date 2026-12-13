"use strict";
/* ───────── アンケート（職員）：作成・配信・集計 ─────────
   データは ../parent/store.js（保護者アプリと同じ）。匿名のアンケートは、回答と園児を結びつけずに集計する。 */

const SV_STAFF = typeof ME !== "undefined" ? ME.name : "山田 花子"; // ログイン中の職員（ログイン機能ができるまでの仮）
const STATE = { open: { label: "受付中", cls: "p-open" }, pending: { label: "承認待ち", cls: "p-draft" }, draft: { label: "下書き", cls: "p-draft" }, closed: { label: "締め切り", cls: "p-closed" } };
let filter = "open";

const dShort = iso => { const d = new Date(iso + "T00:00:00"); return `${d.getMonth() + 1}/${d.getDate()}（${WK[d.getDay()]}）`; };
const atText = at => (at ? `${dShort(at.slice(0, 10))}${at.length > 10 ? " " + hmText(at.slice(11)) : ""}` : "");
const targetText = t => (t.all ? "全園児" : t.classes.map(c => C[c]?.name).filter(Boolean).join("・") || "（クラス未選択）");
const pill = s => { const st = STATE[surveyState(s)]; return `<span class="pill ${st.cls}">${st.label}</span>${s.anonymous ? ` <span class="pill p-anon">匿名</span>` : ""}`; };
function rateOf(s) {
  const kids = surveyKids(s), n = kids.filter(k => surveyAnswered(s, k.id)).length;
  return { n, total: kids.length, p: kids.length ? Math.round((n / kids.length) * 100) : 0, kids };
}
const valText = v => (Array.isArray(v) ? v.join("、") : v ?? "");
const go = h => { if (location.hash === "#" + h) render(); else location.hash = h; };
window.addEventListener("hashchange", () => { window.scrollTo(0, 0); render(); });

function render() {
  const [route, id] = location.hash.slice(1).split("/");
  $("#newBtn").hidden = route === "edit" || route === "new";
  const back = $("#backLink");
  const toRes = route === "edit" && id && SURVEYS.find(x => x.id === id)?.status !== "draft";
  if (route === "s" || route === "edit" || route === "new") { back.href = toRes ? `#s/${id}` : "#"; back.lastChild.textContent = toRes ? "結果" : "一覧"; }
  else { back.href = "../home/"; back.lastChild.textContent = "ホーム"; }
  if (route === "s") return renderResult(id);
  if (route === "edit" || route === "new") return renderEdit(route === "new" ? null : id);
  renderList();
}

/* ───────── 一覧 ───────── */
function renderList() {
  const cnt = st => SURVEYS.filter(s => surveyState(s) === st).length;
  const list = SURVEYS.filter(s => filter === "all" || surveyState(s) === filter)
    .sort((a, b) => (b.sentAt || b.createdAt).localeCompare(a.sentAt || a.createdAt));
  $("#main").innerHTML = `
    <div class="filters"><div class="seg" id="seg">${[["open", "受付中"], ["pending", "承認待ち"], ["draft", "下書き"], ["closed", "締め切り"], ["all", "すべて"]].map(([k, l]) =>
      `<button class="${filter === k ? "on" : ""}" data-f="${k}">${l}${k !== "all" ? `<small>${cnt(k)}</small>` : ""}</button>`).join("")}</div></div>
    ${list.length ? `<div class="grid">${list.map(s => {
      const r = rateOf(s), st = surveyState(s);
      return `<button class="scard" data-go="${st === "draft" ? "edit" : "s"}/${s.id}"><div>${pill(s)}</div><div class="t">${esc(s.title)}</div>
        <div class="m">${esc(targetText(s.target))}・${st === "draft" ? `作成 ${atText(s.createdAt)}` : `締め切り ${dShort(s.deadline)}`}・${esc(s.author)}</div>
        ${st === "pending" ? `<div class="m">${atText(s.requestedAt)} に承認を依頼しました。承認されると配信されます。</div>` : st === "draft" ? `<div class="m">${s.returnNote ? `<b style="color:#B25E00">差し戻し：${esc(s.returnNote)}</b>` : "まだ配信していません。開いて編集・配信します。"}</div>` : `<div class="rate"><div class="bar"><span style="width:${r.p}%;${r.p < 50 && st === "open" ? "background:var(--orange)" : ""}"></span></div><b>${r.p}%</b><span class="muted">${r.n}/${r.total}名</span></div>`}
      </button>`; }).join("")}</div>` : `<div class="empty">${filter === "draft" ? "下書きはありません" : filter === "pending" ? "承認待ちはありません" : "アンケートはありません"}</div>`}
    <p class="note" style="margin-top:16px">アンケートは保護者アプリの「お知らせ」→「アンケート」に届きます。回答は園児ごとに1つです。</p>`;
  $("#seg").onclick = e => { const b = e.target.closest("[data-f]"); if (b) { filter = b.dataset.f; renderList(); } };
}

/* ───────── 結果（集計・回答一覧・未回答） ───────── */
let resTab = "sum";
function renderResult(id) {
  const s = SURVEYS.find(x => x.id === id);
  if (!s) return go("");
  const st = surveyState(s), r = rateOf(s), resp = surveyResponses(s);
  if (st === "pending") return renderPending(s, r);
  if (s.anonymous && resTab !== "sum") resTab = "sum";
  const clsRows = !s.anonymous ? CLASSES.filter(c => r.kids.some(k => k.cls === c.id)).map(c => {
    const ks = r.kids.filter(k => k.cls === c.id), n = ks.filter(k => surveyAnswered(s, k.id)).length, p = Math.round((n / ks.length) * 100);
    return `<div class="cls-row"><span>${esc(c.name)}</span><div class="bar"><span style="width:${p}%;background:${c.color}"></span></div><span class="n">${n}/${ks.length}名</span></div>`;
  }).join("") : "";
  const tabs = s.anonymous ? "" : `<div class="seg" id="rtab" style="margin-top:18px">${[["sum", "集計"], ["list", `回答一覧`], ["un", `未回答`]].map(([k, l]) =>
    `<button class="${resTab === k ? "on" : ""}" data-t="${k}">${l}${k === "list" ? `<small>${r.n}</small>` : k === "un" ? `<small>${r.total - r.n}</small>` : ""}</button>`).join("")}</div>`;
  let body = "";
  if (resTab === "sum") body = `<div class="card">${s.questions.map((q, i) => qSummary(s, q, i, resp)).join("") || `<div class="muted">質問がありません</div>`}</div>`;
  if (resTab === "list") body = `<div class="card"><div class="twrap"><table class="ans"><thead><tr><th>園児</th><th>回答者</th><th>回答日時</th>${s.questions.map((q, i) => `<th>${i + 1}. ${esc(q.label)}</th>`).join("")}</tr></thead><tbody>
    ${resp.sort((a, b) => (K[a.kid].cls + K[a.kid].kana).localeCompare(K[b.kid].cls + K[b.kid].kana)).map(a => { const k = K[a.kid]; return `<tr><td><span class="who"><span class="av" style="background:${C[k.cls].color}">${esc(k.mei[0])}</span>${esc(k.name)}<small class="muted">${esc(C[k.cls].name)}</small></span></td><td>${esc(a.by)}</td><td style="white-space:nowrap">${atText(a.at)}</td>${s.questions.map(q => `<td>${esc(valText(a.values[q.id]))}</td>`).join("")}</tr>`; }).join("") || `<tr><td colspan="9" class="muted">まだ回答はありません</td></tr>`}
    </tbody></table></div></div>`;
  if (resTab === "un") {
    const un = r.kids.filter(k => !surveyAnswered(s, k.id));
    body = `<div class="card"><h3>未回答の園児（${un.length}名）<span class="spacer"></span>${un.length && st === "open" ? `<button class="btn small primary" data-act="remind">未回答の方に再通知</button>` : ""}</h3>
      ${un.length ? CLASSES.filter(c => un.some(k => k.cls === c.id)).map(c => `<div style="margin-top:10px"><div class="note" style="font-weight:700;margin-bottom:6px">${esc(c.name)}</div><div class="unans">${un.filter(k => k.cls === c.id).map(k => `<span class="who"><span class="av" style="background:${c.color}">${esc(k.mei[0])}</span>${esc(k.name)}</span>`).join("")}</div></div>`).join("") : `<div class="muted">全員が回答しました</div>`}
      ${remindLog(s)}</div>`;
  }
  $("#main").innerHTML = `
    <div class="card" style="margin-top:0"><div>${pill(s)}</div><h2>${esc(s.title)}</h2>
      <div class="note">${esc(targetText(s.target))}・配信 ${atText(s.sentAt)}・締め切り ${dShort(s.deadline)}・作成 ${esc(s.author)}</div>
      ${s.desc ? `<div class="desc">${esc(s.desc)}</div>` : ""}
      <div class="acts">
        <button class="btn small" data-go="edit/${s.id}">編集</button>
        ${st === "open" ? `<button class="btn small" data-act="close">締め切る</button>` : `<button class="btn small" data-act="reopen">受付を再開</button>`}
        <button class="btn small" data-act="csv">CSVで書き出す</button>
        <button class="btn small" data-act="copy">複製して新しく作る</button>
        <span class="spacer"></span><button class="btn small danger" data-act="del">削除</button>
      </div></div>
    <div class="card"><div class="stats"><div><div class="note">回答</div><div class="big">${r.n}<small>/ ${r.total}名</small></div></div>
      <div style="flex:1;min-width:200px"><div class="rate"><div class="bar"><span style="width:${r.p}%"></span></div><b>${r.p}%</b></div></div>
      ${s.anonymous && st === "open" && r.n < r.total ? `<button class="btn small primary" data-act="remind">未回答の方に再通知</button>` : ""}</div>
      ${s.anonymous ? `<p class="note" style="margin:12px 0 0">匿名のアンケートです。だれが回答したか・だれが未回答かは表示しません。再通知は、未回答の保護者にだけ届きます。${remindLog(s, true)}</p>` : `<div class="cls-rows">${clsRows}</div>`}
    </div>
    ${tabs}${body}`;
  const rt = $("#rtab"); if (rt) rt.onclick = e => { const b = e.target.closest("[data-t]"); if (b) { resTab = b.dataset.t; renderResult(id); } };
}
const remindLog = (s, inline) => (s.remind?.length ? `${inline ? " " : `<div class="note" style="margin-top:12px">`}再通知：${s.remind.map(x => `${atText(x.at)}（${x.count}名）`).join("、")}${inline ? "" : "</div>"}` : "");

function qSummary(s, q, i, resp) {
  const vals = resp.map(a => a.values?.[q.id]).filter(v => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length));
  const head = `<div class="ql">${i + 1}. ${esc(q.label)}<small>${Q_TYPES[q.type].label}・${vals.length}件の回答</small></div>`;
  if (Q_TYPES[q.type].choice) {
    const total = q.type === "single" ? vals.length : resp.length;
    const max = Math.max(1, ...q.options.map(o => vals.filter(v => (Array.isArray(v) ? v.includes(o) : v === o)).length));
    return `<div class="q">${head}${q.options.map(o => {
      const n = vals.filter(v => (Array.isArray(v) ? v.includes(o) : v === o)).length, p = total ? Math.round((n / total) * 100) : 0;
      return `<div class="opt-row"><span>${esc(o)}</span><div class="bar"><span style="width:${(n / max) * 100}%;${n === max && n ? "" : "opacity:.55"}"></span></div><span class="n">${n}<small>件・${p}%</small></span></div>`;
    }).join("")}${q.type === "multi" ? `<div class="note" style="margin-top:6px">％は回答者${total}名に対する割合です（いくつでも選べる質問）</div>` : ""}</div>`;
  }
  if (q.type === "number") {
    const nums = vals.map(Number).filter(n => !isNaN(n)), sum = nums.reduce((a, b) => a + b, 0);
    return `<div class="q">${head}<div class="stats"><div><div class="note">合計</div><div class="big" style="font-size:26px">${sum}</div></div><div><div class="note">平均</div><div class="big" style="font-size:26px">${nums.length ? (sum / nums.length).toFixed(1) : "—"}</div></div></div></div>`;
  }
  const rows = resp.filter(a => a.values?.[q.id]).map(a => `<div>${esc(a.values[q.id])}${a.kid ? `<small>${esc(K[a.kid].name)}（${esc(C[K[a.kid].cls].name)}）・${esc(a.by)}</small>` : ""}</div>`);
  return `<div class="q">${head}<div class="texts">${rows.join("") || `<span class="muted">回答はありません</span>`}</div></div>`;
}

function exportCSV(s) {
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = s.anonymous ? ["回答番号"] : ["園児", "クラス", "回答者", "回答日時"];
  const rows = [head.concat(s.questions.map((x, i) => `${i + 1}. ${x.label}`))];
  surveyResponses(s).forEach((a, i) => rows.push((s.anonymous ? [i + 1] : [K[a.kid].name, C[K[a.kid].cls].name, a.by, a.at.replace("T", " ")]).concat(s.questions.map(x => valText(a.values?.[x.id])))));
  const blob = new Blob(["﻿" + rows.map(r => r.map(q).join(",")).join("\r\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `アンケート_${s.title.replace(/[\\/:*?"<>|]/g, "")}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ───────── 作成・編集 ───────── */
let draft = null;
const newQ = () => ({ id: Math.random().toString(36).slice(2, 7), type: "single", label: "", options: ["", ""], required: true });
function renderEdit(id) {
  const orig = id ? SURVEYS.find(x => x.id === id) : null;
  if (id && !orig) return go("");
  if (!draft || draft._for !== (id || "new")) {
    draft = orig ? JSON.parse(JSON.stringify(orig)) : { title: "", desc: "", target: { all: true, classes: [] }, deadline: addDays(todayISO(), 7), anonymous: false, questions: [newQ()] };
    draft._for = id || "new"; draft._errs = [];
  }
  const d = draft, sent = orig && orig.status !== "draft", hasAns = orig && surveyResponses(orig).length > 0, qLock = sent && hasAns;
  const qed = (q, i) => `<div class="qed" data-qi="${i}">
      <div class="qed-top"><span class="no">${i + 1}.</span>
        <select class="inp" data-qf="type" ${qLock ? "disabled" : ""}>${Object.entries(Q_TYPES).map(([k, t]) => `<option value="${k}" ${q.type === k ? "selected" : ""}>${t.label}</option>`).join("")}</select>
        <span class="spacer"></span>
        <button class="icon-btn" data-qa="up" ${i === 0 || qLock ? "disabled" : ""} title="上へ">↑</button><button class="icon-btn" data-qa="down" ${i === d.questions.length - 1 || qLock ? "disabled" : ""} title="下へ">↓</button><button class="icon-btn" data-qa="del" ${d.questions.length < 2 || qLock ? "disabled" : ""} title="削除">✕</button></div>
      <input class="inp" style="margin-top:8px" data-qf="label" placeholder="質問（例：参加しますか）" value="${esc(q.label)}" ${qLock ? "disabled" : ""}>
      ${Q_TYPES[q.type].choice ? `<div style="margin-top:8px;display:grid;gap:6px">${q.options.map((o, j) => `<div style="display:flex;gap:6px"><input class="inp" data-opt="${j}" placeholder="選択肢 ${j + 1}" value="${esc(o)}" ${qLock ? "disabled" : ""}><button class="icon-btn" data-qa="odel" data-j="${j}" ${q.options.length < 3 || qLock ? "disabled" : ""}>✕</button></div>`).join("")}
        ${qLock ? "" : `<button class="btn small" data-qa="oadd" style="justify-self:start">＋ 選択肢を追加</button>`}</div>` : ""}
      <div class="row2"><label><input type="checkbox" data-qf="required" ${q.required ? "checked" : ""} ${qLock ? "disabled" : ""}>回答を必須にする</label></div>
    </div>`;
  $("#main").innerHTML = `
    <div class="card" style="margin-top:0" id="ed">
      <h3>${orig ? (sent ? "アンケートを編集" : "下書きを編集") : "新しいアンケート"}${orig ? pill(orig) : ""}</h3>
      <div class="fld"><label>タイトル<span class="req">必須</span></label><input class="inp" data-f="title" value="${esc(d.title)}" placeholder="例：クリスマス会の参加について"></div>
      <div class="fld"><label>説明</label><textarea class="inp" data-f="desc" placeholder="アンケートの目的や、回答のお願い">${esc(d.desc)}</textarea></div>
      <div class="fld"><div class="lb">配信先<span class="req">必須</span></div><div class="chips" id="tgt">
        <button class="chip ${d.target.all ? "on" : ""}" data-all ${sent ? "disabled" : ""}>全園児</button>
        ${CLASSES.map(c => `<button class="chip ${!d.target.all && d.target.classes.includes(c.id) ? "on" : ""}" data-cls="${c.id}" ${sent ? "disabled" : ""}><i style="background:${c.color}"></i>${esc(c.name)}</button>`).join("")}</div>
        ${sent ? `<div class="note" style="margin-top:6px">配信したあとは、配信先を変えられません。</div>` : ""}</div>
      <div class="fld"><label>回答の締め切り<span class="req">必須</span></label><input class="inp" type="date" data-f="deadline" value="${d.deadline}" style="max-width:200px"></div>
      <div class="fld"><div class="toggle"><div class="tx"><b>匿名で回答してもらう</b>回答した保護者の名前を、園に見せません。集計と自由記述は見られますが、だれの回答かはわかりません。だれが未回答かも表示しません。<br><span class="muted">保護者は、送ったあとに回答を直せません。配信したあとは切り替えられません。</span></div>
        <label class="switch"><input type="checkbox" data-f="anonymous" ${d.anonymous ? "checked" : ""} ${sent ? "disabled" : ""}><span></span></label></div></div>
    </div>
    <div class="card"><h3>質問</h3>
      ${qLock ? `<div class="locked">すでに回答があるため、質問は変えられません。変える場合は「複製して新しく作る」から作り直してください。</div>` : ""}
      <div id="qs">${d.questions.map(qed).join("")}</div>
      ${qLock ? "" : `<button class="btn" data-qa="add" style="margin-top:12px">＋ 質問を追加</button>`}
    </div>
    <div id="errs">${(d._errs || []).map(e => `<div class="err">${esc(e)}</div>`).join("")}</div>
    <div class="foot">
      ${orig && !sent ? `<button class="btn danger" data-act="delDraft">削除</button>` : ""}<span class="spacer"></span>
      <button class="btn" data-act="cancel">やめる</button>
      ${sent ? `<button class="btn primary" data-act="saveSent">保存する</button>` : `<button class="btn" data-act="saveDraft">下書き保存</button><button class="btn primary" data-act="publish">${needsApproval("survey") ? "承認を依頼" : "配信する"}</button>`}
    </div>`;
}
function readEdit() {
  const d = draft; if (!d) return;
  document.querySelectorAll("#ed [data-f]").forEach(el => (d[el.dataset.f] = el.type === "checkbox" ? el.checked : el.value.trim()));
  document.querySelectorAll("#qs .qed").forEach(box => {
    const q = d.questions[+box.dataset.qi];
    box.querySelectorAll("[data-qf]").forEach(el => (q[el.dataset.qf] = el.type === "checkbox" ? el.checked : el.value.trim()));
    box.querySelectorAll("[data-opt]").forEach(el => (q.options[+el.dataset.opt] = el.value.trim()));
  });
}
function validate(d, publishing) {
  const e = [];
  if (!d.title) e.push("タイトルを入れてください");
  if (!d.target.all && !d.target.classes.length) e.push("配信先を選んでください");
  if (!d.deadline) e.push("締め切りの日を選んでください");
  else if (publishing && d.deadline < todayISO()) e.push("締め切りは今日以降の日にしてください");
  d.questions.forEach((q, i) => {
    if (!q.label) e.push(`${i + 1}問目の質問を入れてください`);
    if (Q_TYPES[q.type].choice) { const o = q.options.filter(Boolean); if (o.length < 2) e.push(`${i + 1}問目の選択肢を2つ以上入れてください`); if (new Set(o).size !== o.length) e.push(`${i + 1}問目に同じ選択肢があります`); }
  });
  return e;
}
function renderPending(s, r) {
  $("#main").innerHTML = `
    <div class="card" style="margin-top:0"><div>${pill(s)}</div><h2>${esc(s.title)}</h2>
      <div class="note">${esc(targetText(s.target))}（${r.total}名）・締め切り ${dShort(s.deadline)}・作成 ${esc(s.author)}・${atText(s.requestedAt)} 承認を依頼</div>
      ${s.desc ? `<div class="desc">${esc(s.desc)}</div>` : ""}
      <div class="locked">${esc(approverText())}が承認すると、保護者に配信されます。</div>
      <div class="acts">${canApprove() ? `<button class="btn primary" data-act="approve">承認して配信</button><button class="btn danger" data-act="ret">差し戻す</button><button class="btn" data-go="edit/${s.id}">内容を直す</button>`
        : `<button class="btn" data-act="cancelReq">依頼を取り消して下書きに戻す</button>`}</div></div>
    <div class="card"><h3>質問</h3>${s.questions.map((q, i) => `<div class="q"><div class="ql">${i + 1}. ${esc(q.label)}<small>${Q_TYPES[q.type].label}${q.required ? "・必須" : ""}</small></div>${q.options.length ? `<div class="note">${q.options.map(esc).join("　/　")}</div>` : ""}</div>`).join("")}</div>`;
}
function commit(status) {
  readEdit();
  const asking = status === "open" && needsApproval("survey") && SURVEYS.find(x => x.id === draft._for)?.status !== "open";
  const d = draft, publishing = status === "open" && !asking;
  d._errs = validate(d, publishing);
  if (d._errs.length) { renderEdit(d._for === "new" ? null : d._for); $("#errs").scrollIntoView({ block: "center" }); return; }
  const clean = { ...d, questions: d.questions.map(q => ({ ...q, options: Q_TYPES[q.type].choice ? q.options.filter(Boolean) : [] })) };
  delete clean._for; delete clean._errs;
  let s = SURVEYS.find(x => x.id === d._for);
  if (!s) {
    const seq = Math.max(0, ...SURVEYS.map(x => +x.id.slice(1) || 0)) + 1;
    s = { id: "Q" + String(seq).padStart(4, "0"), author: SV_STAFF, createdAt: nowAt(), answers: {}, answered: {}, responses: [] };
    SURVEYS.push(s);
  }
  const keep = { id: s.id, author: s.author, createdAt: s.createdAt, answers: s.answers || {}, answered: s.answered || {}, responses: s.responses || [], sentAt: s.sentAt, remind: s.remind, status: s.status };
  Object.assign(s, clean, keep);
  if (status === "draft") s.status = "draft";
  if (asking) { s.status = "pending"; s.requestedAt = nowAt(); delete s.returnNote; }
  if (publishing) { s.status = "open"; s.sentAt = nowAt(); delete s.returnNote; }
  if (status === "keep" && s.status === "closed" && s.deadline >= todayISO()) s.status = "open";
  persistSurveys();
  draft = null;
  toast(asking ? "承認を依頼しました" : publishing ? `配信しました（${rateOf(s).total}名）` : status === "draft" ? "下書きを保存しました" : "保存しました");
  if (status === "draft") { filter = "draft"; go(""); } else go(`s/${s.id}`);
}

/* ───────── 操作 ───────── */
document.addEventListener("click", e => {
  const g = e.target.closest("[data-go]");
  if (g) { if (g.dataset.go.startsWith("s/")) resTab = "sum"; go(g.dataset.go); return; }
  // 作成・編集
  if (draft && e.target.closest("#tgt .chip")) {
    readEdit();
    const b = e.target.closest(".chip"), t = draft.target;
    if (b.hasAttribute("data-all")) { t.all = !t.all; if (t.all) t.classes = []; }
    else { t.all = false; const c = b.dataset.cls, i = t.classes.indexOf(c); i < 0 ? t.classes.push(c) : t.classes.splice(i, 1); }
    renderEdit(draft._for === "new" ? null : draft._for); return;
  }
  const qa = e.target.closest("[data-qa]");
  if (qa && draft) {
    readEdit();
    const qs = draft.questions, i = +qa.closest(".qed")?.dataset.qi;
    switch (qa.dataset.qa) {
      case "add": qs.push(newQ()); break;
      case "del": qs.splice(i, 1); break;
      case "up": [qs[i - 1], qs[i]] = [qs[i], qs[i - 1]]; break;
      case "down": [qs[i + 1], qs[i]] = [qs[i], qs[i + 1]]; break;
      case "oadd": qs[i].options.push(""); break;
      case "odel": qs[i].options.splice(+qa.dataset.j, 1); break;
    }
    renderEdit(draft._for === "new" ? null : draft._for); return;
  }
  const a = e.target.closest("[data-act]");
  if (!a) return;
  const id = location.hash.split("/")[1], s = SURVEYS.find(x => x.id === id);
  switch (a.dataset.act) {
    case "publish": readEdit(); {
      draft._errs = validate(draft, true);
      if (draft._errs.length) { renderEdit(draft._for === "new" ? null : draft._for); $("#errs").scrollIntoView({ block: "center" }); break; }
      const n = KIDS.filter(k => k.status === "enrolled" && (draft.target.all || draft.target.classes.includes(k.cls))).length;
      if (needsApproval("survey")) { dialog({ title: "承認を依頼しますか？", html: `${esc(approverText())}が承認すると、${esc(targetText(draft.target))}（${n}名）の保護者に配信されます。`, buttons: [{ label: "やめる" }, { label: "依頼する", cls: "primary", onClick: () => commit("open") }] }); break; }
      dialog({ title: "配信しますか？", html: `${esc(targetText(draft.target))}（${n}名）の保護者に届きます。${draft.anonymous ? "<br><b>匿名</b>のアンケートとして配信します。" : ""}`, buttons: [{ label: "やめる" }, { label: "配信する", cls: "primary", onClick: () => commit("open") }] });
    } break;
    case "saveDraft": commit("draft"); break;
    case "approve": dialog({ title: "承認して配信しますか？", html: `${esc(targetText(s.target))}（${rateOf(s).total}名）の保護者に届きます。`, buttons: [{ label: "やめる" }, { label: "承認する", cls: "primary", onClick: () => { approveSurvey(s, ME.name); aprLog({ kind: "survey", title: s.title, by: s.author, decision: "approved" }); toast("承認して配信しました"); render(); } }] }); break;
    case "ret": { const el = dialog({ title: "差し戻しますか？", html: `作成者に、直してほしいところを伝えます。<textarea class="inp" id="retNote" rows="3" style="margin-top:8px" placeholder="例：締め切りを1週間のばしてください"></textarea>`, buttons: [{ label: "やめる" }, { label: "差し戻す", cls: "danger", keep: true, onClick: close => {
      const note = el.querySelector("#retNote").value.trim(); if (!note) return el.querySelector("#retNote").focus(); close(); returnSurvey(s, note, ME.name); aprLog({ kind: "survey", title: s.title, by: s.author, decision: "returned", note }); toast("差し戻しました"); filter = "draft"; go(""); } }] }); } break;
    case "cancelReq": s.status = "draft"; persistSurveys(); toast("下書きに戻しました"); filter = "draft"; go(""); break;
    case "saveSent": commit("keep"); break;
    case "cancel": { const f = draft?._for; draft = null; go(f && f !== "new" && SURVEYS.find(x => x.id === f)?.status !== "draft" ? `s/${f}` : ""); } break;
    case "delDraft": dialog({ title: "下書きを削除しますか？", html: "元に戻せません。", buttons: [{ label: "やめる" }, { label: "削除", cls: "danger", onClick: () => { SURVEYS = SURVEYS.filter(x => x.id !== id); persistSurveys(); draft = null; toast("削除しました"); go(""); } }] }); break;
    case "close": dialog({ title: "締め切りますか？", html: "保護者は回答できなくなります。あとから再開もできます。", buttons: [{ label: "やめる" }, { label: "締め切る", cls: "primary", onClick: () => { s.status = "closed"; persistSurveys(); toast("締め切りました"); render(); } }] }); break;
    case "reopen": {
      const el = dialog({ title: "受付を再開", html: `新しい締め切りの日<br><input type="date" class="inp" id="newDl" value="${addDays(todayISO(), 3)}" min="${todayISO()}" style="margin-top:8px">`, buttons: [{ label: "やめる" }, { label: "再開する", cls: "primary", keep: true, onClick: close => {
        const v = el.querySelector("#newDl").value; if (!v || v < todayISO()) return;
        s.status = "open"; s.deadline = v; persistSurveys(); close(); toast("受付を再開しました"); render(); } }] });
    } break;
    case "remind": { const n = rateOf(s).total - rateOf(s).n; (s.remind ||= []).push({ at: nowAt(), count: n }); persistSurveys(); toast(`未回答の${n}名に再通知しました`); render(); } break;
    case "csv": exportCSV(s); break;
    case "copy": {
      draft = { title: s.title + "（コピー）", desc: s.desc, target: JSON.parse(JSON.stringify(s.target)), deadline: addDays(todayISO(), 7), anonymous: s.anonymous,
        questions: s.questions.map(q => ({ ...q, options: [...q.options], id: Math.random().toString(36).slice(2, 7) })), _for: "new", _errs: [] };
      go("new");
    } break;
    case "del": dialog({ title: "このアンケートを削除しますか？", html: `回答（${surveyResponses(s).length}件）もすべて消えます。元に戻せません。`, buttons: [{ label: "やめる" }, { label: "削除", cls: "danger", onClick: () => { SURVEYS = SURVEYS.filter(x => x.id !== id); persistSurveys(); toast("削除しました"); go(""); } }] }); break;
  }
});
document.addEventListener("change", e => { if (draft && e.target.matches('#qs [data-qf="type"]')) { readEdit(); const q = draft.questions[+e.target.closest(".qed").dataset.qi]; if (Q_TYPES[q.type].choice && q.options.length < 2) q.options = ["", ""]; renderEdit(draft._for === "new" ? null : draft._for); } });
$("#newBtn").addEventListener("click", () => { draft = null; go("new"); });
render();
