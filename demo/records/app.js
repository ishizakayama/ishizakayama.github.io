"use strict";
/* ───────── 記録と計画：一覧・様式の入力・承認・印刷・身体測定 ───────── */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const WD = ["日", "月", "火", "水", "木", "金", "土"];
const mdText = iso => { if (!iso) return ""; const d = new Date(iso.slice(0, 10) + "T00:00:00"); return `${d.getMonth() + 1}/${d.getDate()}（${WD[d.getDay()]}）`; };
const atText = dt => (dt ? `${mdText(dt)} ${dt.slice(11).replace(/^0/, "")}` : "");
const ymText = ym => `${Number(ym.slice(0, 4))}年${Number(ym.slice(5))}月`;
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
    if (b && buttons[b.dataset.i].keep?.(el)) return;
    el.remove();
    if (b) buttons[b.dataset.i].onClick?.(el);
  });
  return el;
}

const TABS = [
  { key: "plan", label: "指導案" },
  { key: "measure", label: "身体測定" },
  { key: "incident", label: "ヒヤリハット・事故", short: "ヒヤリハット" },
  { key: "complaint", label: "苦情受付" },
];
const ui = { tab: "plan", status: "all", cls: "all", q: "", mCls: REC_STAFF.cls, mYm: ymOfISO(todayISO()) };
{
  const h = location.hash.slice(1);
  if (TABS.some(t => t.key === h)) ui.tab = h;
  if (!fyMonths().includes(ui.mYm)) ui.mYm = fyMonths().at(-1);
}

/* ───────── タブ ───────── */
function renderTabs() {
  $("#tabs").innerHTML = TABS.map(t => {
    const n = t.key === "measure" ? 0 : REC.docs.filter(d => d.kind === t.key && d.status === "submitted").length;
    return `<button class="${ui.tab === t.key ? "on" : ""}" data-tab="${t.key}"><span class="lg">${t.label}</span><span class="sm">${t.short || t.label}</span>${n ? `<em>${n}</em>` : ""}</button>`;
  }).join("");
  $("#newBtn").style.display = ui.tab === "measure" ? "none" : "";
  $("#newLabel").textContent = ui.tab === "measure" ? "" : `新しい${REC_DEFS[ui.tab].title}`;
}
$("#tabs").addEventListener("click", e => {
  const b = e.target.closest("[data-tab]");
  if (!b) return;
  ui.tab = b.dataset.tab; ui.status = "all";
  history.replaceState(null, "", "#" + ui.tab);
  renderAll();
});

/* ───────── 一覧（指導案・ヒヤリハット・苦情） ───────── */
const docClsName = d => d.values.cls || "";
function docsOf(kind) {
  const q = ui.q.trim();
  return REC.docs.filter(d => d.kind === kind)
    .filter(d => ui.cls === "all" || docClsName(d) === C[ui.cls].name)
    .filter(d => !q || JSON.stringify(d.values).includes(q) || d.by.includes(q))
    .sort((a, b) => (b.values.date || b.createdAt).localeCompare(a.values.date || a.createdAt) || b.createdAt.localeCompare(a.createdAt));
}
const pillOf = st => `<span class="pill ${st === "approved" ? "green" : st === "submitted" ? "orange" : "gray"}">${REC_STATUS[st]}</span>`;
function itemHTML(d) {
  const v = d.values;
  let title, tags = "", meta = [];
  if (d.kind === "plan") {
    title = esc(v.activity || "（活動名は未入力）");
    tags = `<span class="pill blue">${esc(v.type)}</span>`;
    meta = [v.date ? `実施 ${mdText(v.date)}${v.time ? " " + esc(v.time) : ""}` : "", esc(v.cls)];
  } else if (d.kind === "incident") {
    title = `${v.kid ? esc(v.kid) : "（対象園児は未入力）"}${v.place ? `・${esc(v.place === "その他" ? v.place_other || "その他" : v.place)}` : ""}`;
    tags = `<span class="pill ${v.kind === "事故" ? "red" : "yellow"}">${esc(v.kind)}</span>${v.kind === "事故" && v.degree ? `<span class="pill gray">${esc(v.degree)}</span>` : ""}`;
    meta = [v.date ? `発生 ${mdText(v.date)}${v.time ? " " + esc(v.time) : ""}` : "", esc(v.cls)];
  } else {
    title = (v.content || "（内容は未入力）").split("\n")[0];
    tags = (v.category || []).map(c => `<span class="pill blue">${esc(c)}</span>`).join("") + `<span class="pill ${v.result === "解決" ? "green" : "red"}">${v.result === "解決" ? "解決" : "対応中"}</span>`;
    meta = [v.date ? `受付 ${mdText(v.date)}` : "", esc(v.method === "その他" ? v.method_other : v.method), esc(v.cls)];
  }
  return `<div class="item" data-open="${d.id}" tabindex="0">
    <div class="main"><div class="l1">${tags}</div>
      <h3>${d.kind === "complaint" ? esc(title) : title}</h3>
      <div class="meta">${meta.filter(Boolean).join("<i></i>")}</div></div>
    <div class="side">${pillOf(d.status)}<div class="by">${esc(d.by)}・${atText(d.updatedAt)}</div>
      ${d.status === "approved" ? `<div class="by">✓ ${esc(d.approvedBy)}</div>` : ""}${d.returnNote && d.status === "draft" ? `<div class="by ret">差し戻し：${esc(d.returnNote)}</div>` : ""}</div>
  </div>`;
}
function renderDocList() {
  const all = docsOf(ui.tab);
  const cnt = st => all.filter(d => st === "all" || d.status === st).length;
  $("#filters").innerHTML = `
    <div class="chips">${["all", "draft", "submitted", "approved"].map(st => `<button class="${ui.status === st ? "on" : ""}" data-st="${st}">${st === "all" ? "すべて" : REC_STATUS[st]}<small>${cnt(st)}</small></button>`).join("")}</div>
    <span class="spacer"></span>
    <select id="clsSel" class="sel" aria-label="クラス"><option value="all">すべてのクラス</option>${CLASSES.map(c => `<option value="${c.id}" ${ui.cls === c.id ? "selected" : ""}>${c.name}</option>`).join("")}</select>
    <label class="field search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
      <input id="q" type="search" placeholder="キーワードで検索" value="${esc(ui.q)}" autocomplete="off"></label>`;
  const list = all.filter(d => ui.status === "all" || d.status === ui.status);
  $("#content").innerHTML = `<div class="list">${list.map(itemHTML).join("") || `<div class="empty">${ui.q ? "見つかりませんでした" : `${REC_DEFS[ui.tab].label}の記録はまだありません。<br><button class="btn primary" style="margin-top:14px" data-new>＋ 新しく作成</button>`}</div>`}</div>`;
}
$("#filters").addEventListener("click", e => { const b = e.target.closest("[data-st]"); if (b) { ui.status = b.dataset.st; renderAll(); } });
$("#filters").addEventListener("change", e => { if (e.target.id === "clsSel") { ui.cls = e.target.value; renderAll(); } });
$("#filters").addEventListener("input", e => {
  if (e.target.id !== "q") return;
  ui.q = e.target.value;
  renderDocList();
  const q = $("#q"); q.focus(); q.setSelectionRange(q.value.length, q.value.length);
});

/* ───────── 様式を開く・保存・承認・印刷 ───────── */
let cur = null; // { id, kind, values, original }
function openRec(id, kind) {
  const d = id ? REC.docs.find(x => x.id === id) : null;
  kind = d ? d.kind : kind;
  const def = REC_DEFS[kind];
  const values = d ? JSON.parse(JSON.stringify(d.values)) : initialValues(def, { staff: REC_STAFF.name, cls: ui.cls !== "all" ? ui.cls : REC_STAFF.cls });
  cur = { id: d?.id || null, kind, values, original: JSON.stringify(values) };
  let el = $("#recSheet");
  if (!el) {
    el = document.createElement("div");
    el.className = "backdrop center"; el.id = "recSheet";
    el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-head"><button class="linkbtn" data-act="close">閉じる</button><div class="t" id="recTitle"></div><button class="linkbtn" data-act="print">PDF・印刷</button></div>
      <div class="sheet-body paper-bg" id="recBody"></div>
      <div class="doc-foot" id="recFoot"></div></div>`;
    document.body.appendChild(el);
    document.body.classList.add("modal-open");
    el.addEventListener("input", onRecInput);
    el.addEventListener("change", onRecInput);
    el.addEventListener("click", e => {
      if (e.target === el) return closeRec();
      const a = e.target.closest("[data-act]")?.dataset.act;
      if (a) recAction(a);
    });
  }
  renderRec();
  $("#recBody").scrollTop = 0;
}
const curDoc = () => (cur?.id ? REC.docs.find(x => x.id === cur.id) : null);
function renderRec() {
  const def = REC_DEFS[cur.kind], d = curDoc(), st = d?.status || "new";
  const locked = st === "approved";
  $("#recTitle").innerHTML = `${def.title}<small>${d ? `${REC_STATUS[st]}・${esc(d.by)}` : "新規作成"}</small>`;
  const meta = d ? `${REC_STATUS[st]}・更新 ${atText(d.updatedAt)}（${esc(d.by)}）` : "未保存";
  $("#recBody").innerHTML = (d?.returnNote && st === "draft" ? `<div class="ret-box">差し戻し：${esc(d.returnNote)}</div>` : "")
    + (locked ? `<div class="lock-box">✓ ${esc(d.approvedBy)} が ${atText(d.approvedAt)} に承認しました。内容を直すときは「承認を取り消す」を押してください。</div>` : "")
    + paperHTML(def, cur.values, !locked, meta);
  const status = d ? `${REC_STATUS[st]}・最終更新 ${atText(d.updatedAt)}` : "まだ保存していません";
  let btns;
  if (st === "new" || st === "draft") btns = `${d ? `<button class="btn danger" data-act="delete">削除</button>` : ""}<button class="btn" data-act="save">下書き保存</button><button class="btn primary" data-act="submit">提出（承認依頼）</button>`;
  else if (st === "submitted") btns = typeof canApprove === "function" && !canApprove() ? `<span class="by" style="align-self:center">${esc(approverText())}の承認を待っています</span>` : `<button class="btn" data-act="save">保存</button><button class="btn danger" data-act="return">差し戻す</button><button class="btn green" data-act="approve">承認する</button>`;
  else btns = `<button class="btn" data-act="unapprove">承認を取り消す</button><button class="btn primary" data-act="print">PDF・印刷</button>`;
  $("#recFoot").innerHTML = `<span class="doc-status">${status}${st === "submitted" ? "　※ 承認は園長・主任が行います" : ""}</span>${btns}`;
}
function onRecInput(e) {
  const t = e.target, k = t.dataset.k;
  if (!k || !cur) return;
  const v = cur.values;
  if (t.dataset.r !== undefined) v[k][t.dataset.r][t.dataset.c] = t.value;
  else if (t.type === "checkbox") v[k] = t.checked ? [...new Set([...v[k], t.value])] : v[k].filter(x => x !== t.value);
  else v[k] = t.value;
}
function storeCur(status) {
  let d = curDoc();
  const now = recNow();
  if (!d) {
    REC.seq = (REC.seq || REC.docs.length) + 1;
    d = { id: `R${String(REC.seq).padStart(4, "0")}`, kind: cur.kind, by: REC_STAFF.name, createdAt: now, approvedBy: "", approvedAt: "" };
    REC.docs.push(d);
    cur.id = d.id;
  }
  d.values = JSON.parse(JSON.stringify(cur.values));
  d.updatedAt = now;
  if (status) d.status = status;
  if (status === "submitted") d.returnNote = "";
  if (!persistRec()) { toast("保存できませんでした（容量がいっぱいです）"); return false; }
  cur.original = JSON.stringify(cur.values);
  renderAll(); renderRec();
  return true;
}
function missingFor(kind, v) {
  const need = { plan: [["activity", "活動名"], ["date", "実施日"], ["aim", "ねらい"]], incident: [["kid", "対象園児"], ["date", "発生日"], ["situation", "発生状況"]], complaint: [["date", "受付日"], ["content", "苦情の内容"]] }[kind];
  return need.filter(([k]) => !String(v[k] || "").trim()).map(([, l]) => l);
}
function recAction(a) {
  const d = curDoc(), def = REC_DEFS[cur.kind];
  if (a === "close") return closeRec();
  if (a === "print") return printRec();
  if (a === "save") { if (storeCur(d?.status || "draft")) toast(d?.status === "submitted" ? "保存しました" : "下書きを保存しました"); return; }
  if (a === "submit") {
    const miss = missingFor(cur.kind, cur.values);
    if (miss.length) { dialog({ title: "まだ入力されていない項目があります", html: `<p>${miss.join("・")} を入力してから提出してください。</p>`, buttons: [{ label: "OK", cls: "primary" }] }); return; }
    dialog({ title: `${def.title}を提出しますか？`, html: "<p>園長・主任の承認待ちになります。承認されるまでは、提出後も内容を直せます。</p>",
      buttons: [{ label: "キャンセル" }, { label: "提出する", cls: "primary", onClick: () => { if (storeCur("submitted")) toast("提出しました（承認待ち）"); } }] });
    return;
  }
  if (a === "approve") {
    dialog({ title: "承認しますか？", html: `<p>${esc(def.title)}を承認済みにします。承認後は内容を直せなくなります。</p>`,
      buttons: [{ label: "キャンセル" }, { label: "承認する", cls: "green", onClick: () => {
        const dd = curDoc(); dd.approvedBy = typeof ME !== "undefined" ? `${ME.role} ${ME.name}` : "園長 佐藤 よしこ"; if (typeof aprLog === "function") aprLog({ kind: "record", title: REC_DEFS[dd.kind].title, by: dd.by, decision: "approved" }); dd.approvedAt = recNow();
        if (storeCur("approved")) toast("承認しました");
      } }] });
    return;
  }
  if (a === "return") {
    dialog({ title: "差し戻しますか？", html: `<p>作成者に、直してほしいところを伝えます。</p><textarea id="retNote" class="ret-in" rows="3" placeholder="例：ねらいをもう少し具体的に書いてください"></textarea>`,
      buttons: [{ label: "キャンセル" }, { label: "差し戻す", cls: "danger", onClick: el => {
        const note = el.querySelector("#retNote").value.trim() || "内容を確認してください";
        const dd = curDoc(); dd.returnNote = note; if (typeof aprLog === "function") aprLog({ kind: "record", title: REC_DEFS[dd.kind].title, by: dd.by, decision: "returned", note });
        if (storeCur("draft")) { curDoc().returnNote = note; persistRec(); renderAll(); renderRec(); toast("差し戻しました"); }
      } }] });
    setTimeout(() => $("#retNote")?.focus(), 50);
    return;
  }
  if (a === "unapprove") {
    dialog({ title: "承認を取り消しますか？", html: "<p>「承認待ち」に戻り、内容を直せるようになります。</p>",
      buttons: [{ label: "キャンセル" }, { label: "取り消す", cls: "danger", onClick: () => { const dd = curDoc(); dd.approvedBy = ""; dd.approvedAt = ""; if (storeCur("submitted")) toast("承認を取り消しました"); } }] });
    return;
  }
  if (a === "delete") {
    dialog({ title: "この下書きを削除しますか？", html: "<p>削除すると元に戻せません。</p>",
      buttons: [{ label: "キャンセル" }, { label: "削除", cls: "danger", onClick: () => { REC.docs = REC.docs.filter(x => x.id !== cur.id); persistRec(); closeRec(true); renderAll(); toast("削除しました"); } }] });
  }
}
function closeRec(force) {
  if (!cur) return;
  if (!force && JSON.stringify(cur.values) !== cur.original) {
    dialog({ title: "保存せずに閉じますか？", html: "<p>保存していない入力内容は失われます。</p>",
      buttons: [{ label: "入力を続ける" }, { label: "閉じる", cls: "danger", onClick: () => closeRec(true) }] });
    return;
  }
  $("#recSheet")?.remove();
  document.body.classList.remove("modal-open");
  cur = null;
}
function printWith(html, fileTitle) {
  $("#printArea").innerHTML = html;
  const title = document.title;
  document.title = fileTitle;
  addEventListener("afterprint", () => { document.title = title; }, { once: true });
  window.print();
}
function printRec() {
  const def = REC_DEFS[cur.kind], d = curDoc(), v = cur.values;
  const who = cur.kind === "plan" ? v.activity : cur.kind === "incident" ? v.kid : v.name;
  const date = (v.date || todayISO()).replace(/-/g, "");
  printWith(paperHTML(def, v, false, d ? `${REC_STATUS[d.status]}${d.status === "approved" ? `（${esc(d.approvedBy)}）` : ""}` : ""), `${def.title}_${date}${who ? "_" + who.replace(/\s/g, "") : ""}`);
}
addEventListener("keydown", e => { if (e.key === "Escape" && !$(".dialog-backdrop")) { if ($("#recSheet")) closeRec(); else if ($("#growSheet")) closeGrow(); } });

/* ───────── 身体測定 ───────── */
const mBucket = ym => (REC.measure[ym] = REC.measure[ym] || { date: {}, kids: {} });
const kidsOfCls = cls => KIDS.filter(k => k.status === "enrolled" && k.cls === cls);
const fmtDiff = (a, b, unit) => { if (a == null || b == null) return ""; const d = Math.round((a - b) * 10) / 10; return `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d).toFixed(1)}`; };
function warnOf(kind, val, prev) {
  if (val == null || isNaN(val)) return "";
  if (kind === "h" && (val < 40 || val > 140)) return "値を確認してください";
  if (kind === "w" && (val < 2 || val > 40)) return "値を確認してください";
  if (prev) {
    if (kind === "h" && (val < prev.h - 0.5 || val > prev.h + 4)) return "前回と大きく違います";
    if (kind === "w" && Math.abs(val - prev.w) > 2) return "前回と大きく違います";
  }
  return "";
}
function measureStats(cls, ym) {
  const kids = kidsOfCls(cls), b = REC.measure[ym]?.kids || {};
  const done = kids.filter(k => b[k.id] && (b[k.id].absent || (b[k.id].h && b[k.id].w))).length;
  return { total: kids.length, done, absent: kids.filter(k => b[k.id]?.absent).length };
}
function renderMeasure() {
  const months = fyMonths();
  $("#filters").innerHTML = `
    <div class="chips">${CLASSES.map(c => { const s = measureStats(c.id, ui.mYm); return `<button class="${ui.mCls === c.id ? "on" : ""}" data-mcls="${c.id}"><i style="background:${c.color}"></i>${c.name}<small>${s.done}/${s.total}</small></button>`; }).join("")}</div>
    <span class="spacer"></span>
    <select id="ymSel" class="sel" aria-label="測定月">${months.map(m => `<option value="${m}" ${m === ui.mYm ? "selected" : ""}>${ymText(m)}</option>`).join("")}</select>`;
  const cls = ui.mCls, ym = ui.mYm, b = mBucket(ym), kids = kidsOfCls(cls), s = measureStats(cls, ym);
  const date = b.date[cls] || "";
  $("#content").innerHTML = `
    <div class="mbar">
      <div><h2>${C[cls].name}　${ymText(ym)}の身体測定</h2>
        <div class="msub">入力済み <b>${s.done}</b> / ${s.total}名${s.absent ? `（欠席 ${s.absent}名）` : ""}　<span id="mSaved" class="saved"></span></div></div>
      <span class="spacer"></span>
      <label class="dt">測定日 <input type="date" id="mDate" value="${date}" max="${todayISO()}"></label>
      <button class="btn white" id="mPrint">印刷・PDF</button>
    </div>
    <div class="mtable">
      <div class="mrow mhead"><div>園児</div><div>前回</div><div>身長（cm）</div><div>体重（kg）</div><div class="c">欠席</div></div>
      ${kids.map((k, i) => {
        const r = b.kids[k.id] || {}, p = prevMeasure(k.id, ym), ab = !!r.absent;
        return `<div class="mrow ${ab ? "absent" : ""}" data-kid="${k.id}">
          <div class="kname"><button class="lnk" data-grow="${k.id}">${esc(k.name)}</button><small>${ageText(k.birth, date || `${ym}-15`)}</small></div>
          <div class="prev">${p ? `<b>${p.h.toFixed(1)}</b>cm・<b>${p.w.toFixed(1)}</b>kg<small>${Number(p.ym.slice(5))}月</small>` : "<small>記録なし</small>"}</div>
          <div class="cell" data-lb="身長（cm）"><input type="number" inputmode="decimal" step="0.1" data-m="h" data-i="${i * 2}" value="${r.h ?? ""}" ${ab ? "disabled" : ""} aria-label="${esc(k.name)}の身長"><span class="diff" data-d="h">${p ? fmtDiff(r.h, p.h) : ""}</span><div class="warn" data-wn="h">${ab ? "" : warnOf("h", r.h, p)}</div></div>
          <div class="cell" data-lb="体重（kg）"><input type="number" inputmode="decimal" step="0.1" data-m="w" data-i="${i * 2 + 1}" value="${r.w ?? ""}" ${ab ? "disabled" : ""} aria-label="${esc(k.name)}の体重"><span class="diff" data-d="w">${p ? fmtDiff(r.w, p.w) : ""}</span><div class="warn" data-wn="w">${ab ? "" : warnOf("w", r.w, p)}</div></div>
          <div class="c"><input type="checkbox" class="abs" data-abs ${ab ? "checked" : ""} aria-label="${esc(k.name)}は欠席"></div>
        </div>`;
      }).join("") || `<div class="empty">このクラスに在園児がいません</div>`}
    </div>
    <p class="hint">身長・体重を入れると自動で保存されます。Enterキーで次の欄に進みます。名前を押すと、その子の今年度の記録を見られます。</p>`;
}
let mTimer;
function mSaved() { $("#mSaved").textContent = "保存中…"; clearTimeout(mTimer); mTimer = setTimeout(() => { persistRec(); const el = $("#mSaved"); if (el) el.textContent = "✓ 保存しました"; renderTabsChipsOnly(); }, 400); }
function renderTabsChipsOnly() {
  document.querySelectorAll("[data-mcls]").forEach(btn => { const s = measureStats(btn.dataset.mcls, ui.mYm); btn.querySelector("small").textContent = `${s.done}/${s.total}`; });
  const s = measureStats(ui.mCls, ui.mYm), sub = $(".msub");
  if (sub) sub.querySelector("b").textContent = s.done;
}
$("#filters").addEventListener("click", e => { const b = e.target.closest("[data-mcls]"); if (b) { ui.mCls = b.dataset.mcls; renderAll(); } });
$("#filters").addEventListener("change", e => { if (e.target.id === "ymSel") { ui.mYm = e.target.value; renderAll(); } });
$("#content").addEventListener("input", e => {
  const t = e.target;
  if (ui.tab !== "measure") return;
  const b = mBucket(ui.mYm);
  if (t.id === "mDate") { b.date[ui.mCls] = t.value; mSaved(); return; }
  const row = t.closest("[data-kid]");
  if (!row || !t.dataset.m) return;
  const id = row.dataset.kid, r = b.kids[id] = b.kids[id] || {}, p = prevMeasure(id, ui.mYm);
  const val = t.value === "" ? null : Math.round(parseFloat(t.value) * 10) / 10;
  if (val == null || isNaN(val)) delete r[t.dataset.m]; else r[t.dataset.m] = val;
  if (!b.date[ui.mCls]) { b.date[ui.mCls] = todayISO() <= `${ui.mYm}-31` && todayISO().startsWith(ui.mYm) ? todayISO() : `${ui.mYm}-10`; $("#mDate").value = b.date[ui.mCls]; }
  row.querySelector(`[data-d="${t.dataset.m}"]`).textContent = p ? fmtDiff(r[t.dataset.m], p[t.dataset.m]) : "";
  row.querySelector(`[data-wn="${t.dataset.m}"]`).textContent = warnOf(t.dataset.m, r[t.dataset.m], p);
  mSaved();
});
$("#content").addEventListener("change", e => {
  const t = e.target;
  if (ui.tab !== "measure" || !t.matches("[data-abs]")) return;
  const id = t.closest("[data-kid]").dataset.kid, b = mBucket(ui.mYm);
  if (t.checked) b.kids[id] = { absent: true }; else delete b.kids[id];
  persistRec(); renderMeasure(); $("#mSaved").textContent = "✓ 保存しました";
});
$("#content").addEventListener("keydown", e => {
  if (e.key !== "Enter" || !e.target.matches("[data-m]")) return;
  e.preventDefault();
  const all = [...document.querySelectorAll("[data-m]:not(:disabled)")], i = all.indexOf(e.target);
  all[i + 1]?.focus(); all[i + 1]?.select();
});
function printMeasure() {
  const cls = ui.mCls, ym = ui.mYm, b = mBucket(ym), date = b.date[cls];
  const rows = kidsOfCls(cls).map((k, i) => {
    const r = b.kids[k.id] || {}, p = prevMeasure(k.id, ym);
    return `<tr><td>${i + 1}</td><td style="text-align:left">${esc(k.name)}</td><td>${esc(k.gender)}</td><td>${ageText(k.birth, date || `${ym}-15`)}</td>
      <td>${r.h ? r.h.toFixed(1) : ""}</td><td>${p && r.h ? fmtDiff(r.h, p.h) : ""}</td><td>${r.w ? r.w.toFixed(1) : ""}</td><td>${p && r.w ? fmtDiff(r.w, p.w) : ""}</td><td>${r.absent ? "欠席" : ""}</td></tr>`;
  }).join("");
  const blank = Math.max(0, 20 - kidsOfCls(cls).length);
  printWith(`<div class="paper">
    <div class="p-top"><span>${SCHOOL}</span><span>${ymText(ym)}</span></div>
    <h1 class="p-title">身体測定記録</h1>
    <section class="p-sec"><div class="p-grid">
      <div class="p-f half"><div class="p-l">クラス</div><div class="p-v">${C[cls].name}（${C[cls].age}歳児）</div></div>
      <div class="p-f half"><div class="p-l">測定日</div><div class="p-v">${date ? dateText(date) : "　　年　　月　　日"}</div></div>
      <div class="p-f half"><div class="p-l">担任</div><div class="p-v">${esc(C[cls].teacher)}</div></div>
      <div class="p-f half"><div class="p-l">在籍・測定</div><div class="p-v">在籍 ${kidsOfCls(cls).length}名・測定 ${measureStats(cls, ym).done - measureStats(cls, ym).absent}名</div></div>
    </div></section>
    <table class="p-table" style="margin-top:10px"><tr><th style="width:5%">No.</th><th style="width:22%">氏名</th><th style="width:6%">性別</th><th style="width:13%">年齢</th><th>身長（cm）</th><th>前回比</th><th>体重（kg）</th><th>前回比</th><th style="width:10%">備考</th></tr>
      ${rows}${"<tr>" + "<td></td>".repeat(9) + "</tr>"}${("<tr>" + "<td></td>".repeat(9) + "</tr>").repeat(Math.min(blank, 6))}</table>
    <div class="p-stamps"><div class="stamp"><div class="sl">園長</div><div class="sb"></div></div><div class="stamp"><div class="sl">主任</div><div class="sb"></div></div><div class="stamp"><div class="sl">担任</div><div class="sb"></div></div></div>
  </div>`, `身体測定記録_${C[cls].name}_${ymText(ym)}`);
}
$("#content").addEventListener("click", e => {
  if (e.target.closest("#mPrint")) return printMeasure();
  const g = e.target.closest("[data-grow]");
  if (g) return openGrow(g.dataset.grow);
  if (e.target.closest("[data-new]")) return openRec(null, ui.tab);
  const it = e.target.closest("[data-open]");
  if (it) openRec(it.dataset.open);
});
$("#content").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches(".item")) openRec(e.target.dataset.open); });

/* 個人の成長記録（今年度） */
function growSVG(pts, key, color, unit) {
  const vals = pts.filter(p => p[key] != null);
  if (vals.length < 2) return "";
  const W = 300, H = 110, pad = 26, xs = i => pad + (i * (W - pad * 2)) / 11;
  const min = Math.min(...vals.map(p => p[key])), max = Math.max(...vals.map(p => p[key])), span = Math.max(1, max - min);
  const ys = v => H - 18 - ((v - min) / span) * (H - 40);
  const path = vals.map((p, j) => `${j ? "L" : "M"}${xs(p.i).toFixed(1)} ${ys(p[key]).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${W} ${H}" class="gsvg" role="img" aria-label="${unit}の推移">
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${vals.map(p => `<circle cx="${xs(p.i).toFixed(1)}" cy="${ys(p[key]).toFixed(1)}" r="3.5" fill="#fff" stroke="${color}" stroke-width="2"/>`).join("")}
    <text x="${xs(vals[0].i)}" y="${ys(vals[0][key]) - 8}" font-size="10" fill="#6E6E73" text-anchor="start">${vals[0][key].toFixed(1)}</text>
    <text x="${xs(vals.at(-1).i)}" y="${ys(vals.at(-1)[key]) - 8}" font-size="10.5" font-weight="700" fill="${color}" text-anchor="end">${vals.at(-1)[key].toFixed(1)}${unit}</text>
    ${[0, 3, 6, 9].map(i => `<text x="${xs(i)}" y="${H - 3}" font-size="9.5" fill="#8E8E93" text-anchor="middle">${(i + 3) % 12 + 1}月</text>`).join("")}
  </svg>`;
}
function openGrow(id) {
  const k = K[id];
  const pts = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(FY, 3 + i, 1), ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, r = REC.measure[ym]?.kids?.[id];
    return { i, ym, h: r && !r.absent ? r.h ?? null : null, w: r && !r.absent ? r.w ?? null : null, absent: r?.absent };
  });
  const el = document.createElement("div");
  el.className = "backdrop right"; el.id = "growSheet";
  el.innerHTML = `<div class="sheet"><div class="sheet-head"><button class="linkbtn" data-gclose>閉じる</button><div class="t">${esc(k.name)}<small>${C[k.cls].name}・${ageText(k.birth, todayISO())}</small></div><span style="width:60px"></span></div>
    <div class="sheet-body">
      <div class="gcards"><div class="gcard"><div class="gl">身長（cm）</div>${growSVG(pts, "h", "#0A84FF", "cm") || '<div class="none">記録が2回以上になるとグラフが出ます</div>'}</div>
        <div class="gcard"><div class="gl">体重（kg）</div>${growSVG(pts, "w", "#FF9500", "kg") || '<div class="none">記録が2回以上になるとグラフが出ます</div>'}</div></div>
      <div class="gtable"><div class="grow-r gh"><div>月</div><div>身長</div><div>体重</div></div>
        ${pts.map((p, j) => { const prev = pts.slice(0, j).reverse().find(x => x.h != null);
          return `<div class="grow-r"><div>${Number(p.ym.slice(5))}月</div><div>${p.absent ? '<span class="none">欠席</span>' : p.h != null ? `${p.h.toFixed(1)} <small>${prev ? fmtDiff(p.h, prev.h) : ""}</small>` : '<span class="none">—</span>'}</div>
            <div>${p.absent ? "" : p.w != null ? `${p.w.toFixed(1)} <small>${prev?.w != null ? fmtDiff(p.w, prev.w) : ""}</small>` : '<span class="none">—</span>'}</div></div>`; }).join("")}</div>
    </div></div>`;
  document.body.appendChild(el);
  document.body.classList.add("modal-open");
  el.addEventListener("click", e => { if (e.target === el || e.target.closest("[data-gclose]")) closeGrow(); });
}
function closeGrow() { $("#growSheet")?.remove(); if (!$("#recSheet")) document.body.classList.remove("modal-open"); }

/* ───────── 全体 ───────── */
function renderAll() {
  renderTabs();
  document.body.dataset.tab = ui.tab;
  if (ui.tab === "measure") renderMeasure(); else renderDocList();
}
$("#newBtn").onclick = () => openRec(null, ui.tab);
$("#resetRec").onclick = () => dialog({ title: "サンプルに戻しますか？", html: "<p>入力した記録はすべて消えます。</p>",
  buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "danger", onClick: () => { resetRecords(); closeRec(true); renderAll(); toast("サンプルに戻しました"); } }] });
if (!localStorage.getItem(REC_KEY)) persistRec();
renderAll();
/* 承認トレイなどから開く：#open=R0001 */
{
  const m = location.hash.match(/open=(R\d+)/), d = m && REC.docs.find(x => x.id === m[1]);
  if (d) { ui.tab = d.kind; renderAll(); openRec(d.id); history.replaceState(null, "", location.pathname + "#" + d.kind); }
}
