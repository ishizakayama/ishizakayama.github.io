"use strict";
/* ───────── ドキュメンテーション：その日の様子を写真と文章で保護者に届ける ───────── */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const WK = ["日", "月", "火", "水", "木", "金", "土"];
const dLabel = iso => { const d = new Date(iso + "T00:00:00"); return `${d.getMonth() + 1}月${d.getDate()}日（${WK[d.getDay()]}）`; };
const tmText = t => (t ? t.replace(/^0(\d)/, "$1") : "");
const dtText = dt => (dt ? `${dLabel(dt.slice(0, 10))} ${tmText(dt.slice(11, 16))}` : "");
const nowAt = () => { const d = new Date(); return `${todayISO()}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const uid = () => "P" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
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

/* ───────── 写真の表示 ───────── */
const urlCache = {};
const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const imgTag = (p, cls = "") => p.sample ? `<img class="${cls}" src="${sampleSrc(p.sample)}" alt="">` : `<img class="${cls}" src="${urlCache[p.id] || BLANK}" data-pid="${p.id}" alt="">`;
async function hydrate(root = document) {
  for (const img of root.querySelectorAll("img[data-pid]")) {
    const id = img.dataset.pid;
    if (!urlCache[id]) {
      try { const b = await PhotoDB.get(id); if (b) urlCache[id] = URL.createObjectURL(b); } catch (e) {}
    }
    if (urlCache[id]) { img.src = urlCache[id]; img.removeAttribute("data-pid"); }
    else img.classList.add("missing");
  }
}
/* 写真を縮小して JPEG にする（長い辺 1600px） */
function shrink(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const s = Math.min(1, 1600 / Math.max(im.width, im.height)), cv = document.createElement("canvas");
      cv.width = Math.round(im.width * s); cv.height = Math.round(im.height * s);
      cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob(b => (b ? res(b) : rej(new Error("変換できませんでした"))), "image/jpeg", 0.82);
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("画像を読み込めませんでした")); };
    im.src = url;
  });
}

/* ───────── 一覧 ───────── */
const state = { view: "sent", cls: "all", q: "" };
function filtered() {
  const q = state.q.trim();
  return DOCU.list.filter(d => d.status === state.view && (state.cls === "all" || d.target.all || d.target.classes.includes(state.cls))
    && (!q || (d.title + d.body + d.photos.map(p => p.cmt).join(" ")).includes(q)))
    .sort((a, b) => (b.date + (b.sentAt || b.updatedAt)).localeCompare(a.date + (a.sentAt || a.updatedAt)));
}
const readStat = d => { const total = docuKids(d).length, read = Object.keys(d.reads || {}).filter(id => K[id] && docuKids(d).some(k => k.id === id)).length; return { total, read, p: total ? Math.round((read / total) * 100) : 0 }; };
const clsPills = t => (t.all ? `<span class="pill gray">全クラス</span>` : t.classes.map(c => `<span class="cpill"><i style="background:${C[c].color}"></i>${C[c].name}</span>`).join(""));
function renderFilters() {
  const n = v => DOCU.list.filter(d => d.status === v).length;
  $("#views").innerHTML = [["sent", "配信済み"], ["pending", "承認待ち"], ["draft", "下書き"]].map(([v, l]) => `<button class="${state.view === v ? "on" : ""}" data-view="${v}">${l}<small>${n(v)}</small></button>`).join("");
  $("#clsChips").innerHTML = [["all", "すべてのクラス"], ...CLASSES.map(c => [c.id, c.name])].map(([id, l]) => `<button class="${state.cls === id ? "on" : ""}" data-cls="${id}">${l}</button>`).join("");
}
function renderList() {
  const list = filtered();
  $("#list").innerHTML = list.map(d => {
    const s = readStat(d), cover = d.photos[0];
    return `<article class="dcard" data-id="${d.id}" tabindex="0">
      <div class="cover">${cover ? imgTag(cover) : `<div class="nophoto">写真なし</div>`}${d.photos.length > 1 ? `<span class="pc">写真 ${d.photos.length}枚</span>` : ""}</div>
      <div class="dc-body">
        <div class="l1"><span class="date">${dLabel(d.date)}</span>${clsPills(d.target)}</div>
        <h3>${esc(d.title || "（タイトルなし）")}</h3>
        <p class="ex">${esc(d.body.replace(/\n+/g, " "))}</p>
        <div class="l2">${d.status === "sent" ? `<span>既読 <b>${s.read}/${s.total}名</b></span><span class="bar"><i style="width:${s.p}%"></i></span>` : d.status === "pending" ? `<span class="pill orange">承認待ち</span><span>${dtText(d.requestedAt)} 依頼</span>` : `${d.returnNote ? `<span class="pill orange">差し戻し</span>` : ""}<span>${dtText(d.updatedAt)} 保存</span>`}<span class="by">${esc(d.author)}</span></div>
      </div></article>`;
  }).join("") || `<div class="empty">${state.q ? "見つかりませんでした" : state.view === "sent" ? "配信したドキュメンテーションはありません" : state.view === "pending" ? "承認待ちはありません" : "下書きはありません"}</div>`;
  hydrate($("#list"));
}
function renderAll() { renderFilters(); renderList(); }
$("#views").onclick = e => { const b = e.target.closest("[data-view]"); if (b) { state.view = b.dataset.view; renderAll(); } };
$("#clsChips").onclick = e => { const b = e.target.closest("[data-cls]"); if (b) { state.cls = b.dataset.cls; renderAll(); } };
$("#q").oninput = e => { state.q = e.target.value; renderList(); };
$("#list").addEventListener("click", e => { const c = e.target.closest(".dcard"); if (c) openDetail(c.dataset.id); });
$("#list").addEventListener("keydown", e => { const c = e.target.closest(".dcard"); if (c && e.key === "Enter") openDetail(c.dataset.id); });

/* ───────── シート ───────── */
function sheet(id, side, inner) {
  closeSheet(id);
  const el = document.createElement("div");
  el.className = `backdrop ${side}`; el.id = id;
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${inner}</div>`;
  document.body.appendChild(el);
  document.body.classList.add("modal-open");
  return el;
}
function closeSheet(id) { $("#" + id)?.remove(); if (!document.querySelector(".backdrop")) document.body.classList.remove("modal-open"); }
const backSvg = `<svg viewBox="0 0 12 20"><path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/* 保護者アプリで見たときの形（詳細・プレビュー共通） */
function docuView(d, preview) {
  return `<div class="dv">
    <div class="dv-meta"><span>${dLabel(d.date)}</span><span>${esc(docuTargetLabel(d.target))}</span></div>
    <h2>${d.title ? esc(d.title) : `<span class="ph-empty">タイトル</span>`}</h2>
    <div class="dv-tx">${d.body ? esc(d.body) : `<span class="ph-empty">本文</span>`}</div>
    <div class="dv-photos">${d.photos.map((p, i) => `<figure data-ph="${i}">${imgTag(p)}${p.cmt ? `<figcaption>${esc(p.cmt)}</figcaption>` : ""}</figure>`).join("")}</div>
    ${preview ? "" : `<div class="dv-from">${esc(SCHOOL)}・${esc(d.author)}</div>`}
  </div>`;
}

/* ───────── 詳細 ───────── */
let selId = null;
function openDetail(id) {
  selId = id;
  history.replaceState(null, "", "#" + id);
  const el = sheet("detail", "right", `<div class="sheet-head"><button class="back" data-close>${backSvg}一覧</button><div class="t">ドキュメンテーション</div><span style="width:60px"></span></div>
    <div class="sheet-body" id="detailBody"></div>`);
  el.addEventListener("click", e => {
    if (e.target === el || e.target.closest("[data-close]")) return closeDetail();
    const f = e.target.closest("[data-ph]"); if (f) return openLightbox(DOCU.list.find(x => x.id === selId), +f.dataset.ph);
    const a = e.target.closest("[data-act]")?.dataset.act, d = DOCU.list.find(x => x.id === selId);
    if (a === "edit") { closeDetail(); openComposer(d.id); }
    if (a === "copy") { closeDetail(); openComposer(null, d); }
    if (a === "approve") dialog({ title: "承認して配信しますか？", html: `<p><b>${esc(d.title)}</b></p><p>${esc(docuTargetLabel(d.target))}（園児${docuKids(d).length}名）の保護者に届きます。</p>`,
      buttons: [{ label: "キャンセル" }, { label: "承認する", cls: "primary", onClick: () => { approveDocu(d, ME.name); aprLog({ kind: "docu", title: d.title, by: d.author, decision: "approved" }); state.view = "sent"; renderAll(); renderDetail(); toast("承認して配信しました"); } }] });
    if (a === "ret") dialog({ title: "差し戻しますか？", html: `<p>作成者に、直してほしいところを伝えます。</p><textarea id="retNote" rows="3" style="width:100%;margin-top:8px;border:1px solid rgba(60,60,67,.2);border-radius:10px;padding:8px 10px;font:inherit;font-size:14px" placeholder="例：写真のコメントを入れてください"></textarea>`,
      buttons: [{ label: "キャンセル" }, { label: "差し戻す", cls: "danger", keep: true, onClick: close => { const note = $("#retNote").value.trim(); if (!note) return $("#retNote").focus(); close(); returnDocu(d, note, ME.name); aprLog({ kind: "docu", title: d.title, by: d.author, decision: "returned", note }); state.view = "draft"; renderAll(); renderDetail(); toast("差し戻しました"); } }] });
    if (a === "cancelReq") { d.status = "draft"; d.updatedAt = nowAt(); persistDocu(); state.view = "draft"; renderAll(); renderDetail(); toast("下書きに戻しました"); }
    if (a === "del") dialog({ title: "削除しますか？", html: `<p>「${esc(d.title)}」を削除します。${d.status === "sent" ? "保護者アプリからも見えなくなります。" : ""}元に戻せません。</p>`,
      buttons: [{ label: "キャンセル" }, { label: "削除", cls: "danger", onClick: () => { removeDocu(d); closeDetail(); renderAll(); toast("削除しました"); } }] });
  });
  renderDetail();
}
function closeDetail() { closeSheet("detail"); selId = null; history.replaceState(null, "", location.pathname); }
function renderDetail() {
  const d = DOCU.list.find(x => x.id === selId);
  if (!d) return closeDetail();
  const s = readStat(d), kids = docuKids(d), un = kids.filter(k => !d.reads?.[k.id]);
  $("#detailBody").innerHTML = `
    <div class="d-status">${d.status === "sent" ? `<div><b>${dtText(d.sentAt)} 配信</b><small>${esc(d.author)}</small></div>
        <div class="rd"><span>既読 <b>${s.read}/${s.total}名</b>（${s.p}%）</span><span class="bar"><i style="width:${s.p}%"></i></span>
        ${un.length ? `<details><summary>未読 ${un.length}名</summary><div class="unread">${un.map(k => `<span>${esc(k.name)}<small>${C[k.cls].name}</small></span>`).join("")}</div></details>` : ""}</div>`
      : d.status === "pending" ? `<div><b>承認待ち</b><small>${dtText(d.requestedAt)} 依頼・${esc(d.author)}・${esc(approverText())}が承認すると配信されます</small></div>`
      : `<div><b>下書き</b><small>${dtText(d.updatedAt)} 保存・${esc(d.author)}</small>${d.returnNote ? `<div class="ret-note">差し戻し：${esc(d.returnNote)}${d.returnedBy ? `（${esc(d.returnedBy)}）` : ""}</div>` : ""}</div>`}
      <div class="acts">${d.status === "pending" ? (canApprove() ? `<button class="btn primary" data-act="approve">承認して配信</button><button class="btn" data-act="ret">差し戻す</button><button class="btn" data-act="edit">内容を直す</button>` : `<button class="btn" data-act="cancelReq">依頼を取り消す</button>`)
        : `<button class="btn ${d.status === "draft" ? "primary" : ""}" data-act="edit">${d.status === "draft" ? "続きを書く" : "修正する"}</button><button class="btn" data-act="copy">複製</button><button class="btn danger-text" data-act="del">削除</button>`}</div>
    </div>
    <div class="lbl">保護者アプリでの見え方</div>
    <div class="dv-wrap">${docuView(d)}</div>`;
  hydrate($("#detailBody"));
}
function removeDocu(d) {
  DOCU.list = DOCU.list.filter(x => x !== d);
  persistDocu();
  PhotoDB.del(d.photos.filter(p => !p.sample).map(p => p.id)).catch(() => {});
}

/* ───────── 写真を大きく見る ───────── */
function openLightbox(d, i) {
  const el = document.createElement("div");
  el.className = "lightbox"; el.tabIndex = -1;
  const show = () => {
    const p = d.photos[i];
    el.innerHTML = `<button class="lb-x" aria-label="閉じる">✕</button><div class="lb-n">${i + 1} / ${d.photos.length}</div>
      ${i > 0 ? `<button class="lb-nav prev" aria-label="前の写真">‹</button>` : ""}${i < d.photos.length - 1 ? `<button class="lb-nav next" aria-label="次の写真">›</button>` : ""}
      <figure>${imgTag(p)}${p.cmt ? `<figcaption>${esc(p.cmt)}</figcaption>` : ""}</figure>`;
    hydrate(el);
  };
  const close = () => el.remove();
  el.addEventListener("click", e => {
    if (e.target.closest(".prev")) { i--; show(); } else if (e.target.closest(".next")) { i++; show(); } else if (e.target.closest(".lb-x") || e.target === el) close();
  });
  el.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Escape") close();
    if (e.key === "ArrowLeft" && i > 0) { i--; show(); }
    if (e.key === "ArrowRight" && i < d.photos.length - 1) { i++; show(); }
  });
  document.body.appendChild(el); show(); el.focus();
}

/* ───────── 作成・編集 ───────── */
let draft = null, editingId = null, original = "", errors = {}, addedIds = [];
function openComposer(id, copyFrom) {
  editingId = id;
  const src = id ? DOCU.list.find(x => x.id === id) : copyFrom;
  draft = src ? { date: copyFrom ? todayISO() : src.date, target: { all: src.target.all, classes: [...src.target.classes] }, title: src.title, body: src.body,
    photos: copyFrom ? [] : src.photos.map(p => ({ ...p })) }
    : { date: todayISO(), target: { all: false, classes: [DOCU_STAFF.cls] }, title: "", body: "", photos: [] };
  original = JSON.stringify(draft); errors = {}; addedIds = [];
  const wasSent = src && !copyFrom && src.status === "sent";
  const el = sheet("composer", "center", `<div class="sheet-head"><button class="linkbtn" data-cancel>キャンセル</button>
      <div class="t">${id ? (wasSent ? "配信済みを修正" : "下書きを編集") : copyFrom ? "複製して作成" : "新しいドキュメンテーション"}</div><span style="width:84px"></span></div>
    <div class="sheet-body"><div class="compose"><div id="form"></div>
      <div><button class="btn ph-toggle" id="phToggle">保護者アプリでの見え方を表示</button>
      <div class="preview" id="preview"><div class="lb">保護者アプリでの見え方</div><div class="phone"><div class="ph-top">ドキュメンテーション</div><div class="ph-body" id="phBody"></div></div></div></div>
    </div></div>
    <div class="foot"><span class="sum" id="sendSum"></span>
      ${wasSent ? "" : `<button class="btn" id="saveDraft">下書き保存</button>`}
      <button class="btn primary" id="sendBtn">${wasSent ? "修正を配信" : needsApproval("docu") ? "承認を依頼" : "配信する"}</button></div>`);
  el.addEventListener("click", e => { if (e.target.closest("[data-cancel]")) closeComposer(); });
  el.addEventListener("keydown", e => { if (e.key === "Escape" && !$(".dialog-backdrop") && !$(".lightbox")) closeComposer(); });
  $("#phToggle").onclick = () => { const p = $("#preview"); p.classList.toggle("show"); $("#phToggle").textContent = p.classList.contains("show") ? "見え方を閉じる" : "保護者アプリでの見え方を表示"; };
  if ($("#saveDraft")) $("#saveDraft").onclick = () => saveComposer("draft");
  $("#sendBtn").onclick = () => saveComposer("sent");
  renderForm();
  setTimeout(() => $("#fTitle")?.focus(), 50);
}
function closeComposer(force) {
  if (!force && JSON.stringify(draft) !== original) {
    dialog({ title: "編集内容を破棄しますか？", html: "<p>保存していない入力内容と、追加した写真は失われます。下書き保存もできます。</p>",
      buttons: [{ label: "編集を続ける" }, { label: "破棄する", cls: "danger", onClick: () => closeComposer(true) }] });
    return;
  }
  if (force) PhotoDB.del(addedIds).catch(() => {}); // 保存しなかった写真を消す
  closeSheet("composer"); draft = null;
}
function photoTiles() {
  const d = draft;
  return d.photos.map((p, i) => `<div class="ptile" data-i="${i}">
    <div class="pimg">${imgTag(p)}${i === 0 ? `<span class="cover-tag">表紙</span>` : ""}
      <div class="pbtns"><button type="button" data-mv="-1" ${i === 0 ? "disabled" : ""} aria-label="前へ">‹</button><button type="button" data-mv="1" ${i === d.photos.length - 1 ? "disabled" : ""} aria-label="後ろへ">›</button><button type="button" data-rm aria-label="この写真を外す">✕</button></div></div>
    <input type="text" data-cmt maxlength="60" value="${esc(p.cmt)}" placeholder="一言コメント"></div>`).join("");
}
function renderForm() {
  const d = draft, left = DOCU_MAX_PHOTOS - d.photos.length;
  $("#form").innerHTML = `
    <div class="fsec two">
      <div><label for="fDate">日付</label><input type="date" id="fDate" value="${d.date}"></div>
      <div><div class="lb">クラス<span class="req">必須</span></div>
        <div class="pick">${CLASSES.map(c => `<button type="button" data-cls="${c.id}" class="${!d.target.all && d.target.classes.includes(c.id) ? "on" : ""}"><i style="background:${c.color}"></i>${c.name}</button>`).join("")}
          <button type="button" data-cls="all" class="${d.target.all ? "on" : ""}">全クラス</button></div>
        ${errors.target ? `<div class="errmsg">${errors.target}</div>` : ""}</div>
    </div>
    <div class="fsec"><label for="fTitle">タイトル<span class="req">必須</span></label>
      <input type="text" id="fTitle" maxlength="40" value="${esc(d.title)}" placeholder="例：どんぐりでリース作り" class="${errors.title ? "err" : ""}">
      <div class="count"><span id="tCount">${d.title.length}</span>/40</div>
      ${errors.title ? `<div class="errmsg">${errors.title}</div>` : ""}
      <label for="fBody" style="margin-top:6px">本文<span class="req">必須</span></label>
      <textarea id="fBody" placeholder="今日の活動の様子や、子どもたちの姿、育ちを伝えましょう" class="${errors.body ? "err" : ""}">${esc(d.body)}</textarea>
      <div class="count"><span id="bCount">${d.body.length}</span>文字</div>
      ${errors.body ? `<div class="errmsg">${errors.body}</div>` : ""}
    </div>
    <div class="fsec"><div class="lb">写真<small class="pnum">${d.photos.length} / ${DOCU_MAX_PHOTOS}枚</small></div>
      <div class="pgrid" id="pgrid">${photoTiles()}
        ${left > 0 ? `<button type="button" class="padd" id="addPhoto"><span>＋</span>写真を追加<small>あと${left}枚</small></button>` : ""}</div>
      <input type="file" id="photoIn" accept="image/*" multiple hidden>
      <div class="sub-hint">最大${DOCU_MAX_PHOTOS}枚まで。1枚目が表紙になります（‹ › で並べ替え）。写真の下に一言コメントを付けられます。${matchMedia("(pointer:fine)").matches ? "パソコンでは、ここに写真をドラッグして追加することもできます。" : ""}</div>
      <div class="busy" id="busy" hidden>写真を取り込んでいます…</div>
    </div>`;
  const f = $("#form");
  $("#fDate").onchange = e => { d.date = e.target.value || todayISO(); renderPreview(); };
  f.querySelectorAll("[data-cls]").forEach(b => b.onclick = () => {
    const c = b.dataset.cls;
    if (c === "all") d.target = { all: !d.target.all, classes: [] };
    else { const cur = d.target.all ? [] : d.target.classes; const next = cur.includes(c) ? cur.filter(x => x !== c) : [...cur, c]; d.target = { all: false, classes: CLASSES.map(x => x.id).filter(x => next.includes(x)) }; }
    delete errors.target; renderForm();
  });
  $("#fTitle").oninput = e => { d.title = e.target.value; $("#tCount").textContent = d.title.length; if (errors.title) { delete errors.title; e.target.classList.remove("err"); } renderPreview(); };
  $("#fBody").oninput = e => { d.body = e.target.value; $("#bCount").textContent = d.body.length; autosize(e.target); if (errors.body) { delete errors.body; e.target.classList.remove("err"); } renderPreview(); };
  autosize($("#fBody"));
  if ($("#addPhoto")) $("#addPhoto").onclick = () => $("#photoIn").click();
  $("#photoIn").onchange = e => { addPhotos([...e.target.files]); e.target.value = ""; };
  const g = $("#pgrid");
  g.oninput = e => { const t = e.target.closest("[data-cmt]"); if (t) { d.photos[+t.closest(".ptile").dataset.i].cmt = t.value; renderPreview(); } };
  g.onclick = e => {
    const tile = e.target.closest(".ptile"); if (!tile) return;
    const i = +tile.dataset.i, mv = e.target.closest("[data-mv]");
    if (mv) { const j = i + +mv.dataset.mv; [d.photos[i], d.photos[j]] = [d.photos[j], d.photos[i]]; renderForm(); }
    else if (e.target.closest("[data-rm]")) { d.photos.splice(i, 1); renderForm(); }
    else if (e.target.closest(".pimg img")) openLightbox(d, i);
  };
  const fsec = g.closest(".fsec");
  fsec.ondragover = e => { if ([...e.dataTransfer.items].some(x => x.kind === "file")) { e.preventDefault(); fsec.classList.add("drop"); } };
  fsec.ondragleave = () => fsec.classList.remove("drop");
  fsec.ondrop = e => { e.preventDefault(); fsec.classList.remove("drop"); addPhotos([...e.dataTransfer.files]); };
  hydrate(f);
  renderPreview();
}
function autosize(t) { t.style.height = "auto"; t.style.height = Math.max(200, t.scrollHeight + 4) + "px"; }
async function addPhotos(files) {
  const d = draft, imgs = files.filter(f => f.type.startsWith("image/"));
  if (!imgs.length) return toast("画像ファイルを選んでください");
  const left = DOCU_MAX_PHOTOS - d.photos.length, take = imgs.slice(0, left);
  if (!left) return toast(`写真は${DOCU_MAX_PHOTOS}枚までです`);
  $("#busy").hidden = false;
  let ok = 0;
  for (const f of take) {
    try {
      const blob = await shrink(f), id = uid();
      await PhotoDB.put(id, blob);
      urlCache[id] = URL.createObjectURL(blob);
      addedIds.push(id);
      if (draft !== d) return; // 途中で閉じた
      d.photos.push({ id, cmt: "" }); ok++;
    } catch (e) { toast(`${f.name} を取り込めませんでした`); }
  }
  renderForm();
  if (imgs.length > left) toast(`写真は${DOCU_MAX_PHOTOS}枚までなので、${imgs.length - left}枚は追加しませんでした`);
  else if (ok) toast(`${ok}枚追加しました`);
}
function renderPreview() {
  const d = draft, n = docuKids(d).length;
  $("#phBody").innerHTML = docuView(d, true);
  hydrate($("#phBody"));
  $("#sendSum").innerHTML = `宛先：<b>${esc(docuTargetLabel(d.target))}</b>（園児${n}名の保護者）・写真${d.photos.length}枚`;
}
function validate() {
  errors = {};
  if (!draft.target.all && !draft.target.classes.length) errors.target = "クラスを選んでください";
  if (!draft.title.trim()) errors.title = "タイトルを入力してください";
  if (!draft.body.trim()) errors.body = "本文を入力してください";
  return !Object.keys(errors).length;
}
function saveComposer(status) {
  const d = draft;
  if (status === "draft" && !d.title.trim() && !d.body.trim() && !d.photos.length) return toast("何も入力されていません");
  if (status === "sent" && !validate()) { renderForm(); $(".errmsg")?.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
  const commit = () => {
    const old = editingId ? DOCU.list.find(x => x.id === editingId) : null;
    const rec = old || { id: "D" + String(++DOCU.seq).padStart(4, "0"), reads: {}, author: DOCU_STAFF.name };
    const removed = old ? old.photos.filter(p => !p.sample && !d.photos.some(q => q.id === p.id)).map(p => p.id) : [];
    Object.assign(rec, { date: d.date, target: d.target, title: d.title.trim(), body: d.body, photos: d.photos, updatedAt: nowAt() });
    if (status === "sent" && rec.status !== "sent" && needsApproval("docu")) { rec.status = "pending"; rec.requestedAt = nowAt(); delete rec.returnNote; }
    else if (status === "sent") { if (rec.status !== "sent") { rec.sentAt = nowAt(); rec.reads = {}; } else rec.editedAt = nowAt(); rec.status = "sent"; delete rec.returnNote; }
    else rec.status = "draft";
    if (!old) DOCU.list.push(rec);
    if (!persistDocu()) { if (!old) DOCU.list.pop(); return toast("保存できませんでした"); }
    PhotoDB.del(removed).catch(() => {});
    addedIds = [];
    closeSheet("composer"); draft = null;
    state.view = rec.status; renderAll();
    if (rec.status === "pending") return toast("承認を依頼しました");
    toast(status === "sent" ? (old?.sentAt && old.status === "sent" ? "修正を配信しました" : "配信しました") : "下書きを保存しました");
  };
  if (status === "draft") return commit();
  const n = docuKids(d).length, wasSent = editingId && DOCU.list.find(x => x.id === editingId)?.status === "sent";
  if (!wasSent && needsApproval("docu")) return dialog({ title: "承認を依頼しますか？", html: `<p>${esc(approverText())}が承認すると、<b>${esc(docuTargetLabel(d.target))}</b>（園児${n}名）の保護者に配信されます。</p>`,
    buttons: [{ label: "キャンセル" }, { label: "依頼する", cls: "primary", onClick: commit }] });
  dialog({ title: wasSent ? "修正を配信しますか？" : "配信しますか？",
    html: `<p><b>${esc(docuTargetLabel(d.target))}</b>（園児${n}名）の保護者に届きます。写真${d.photos.length}枚。${wasSent ? "<br>保護者アプリの内容が修正後のものに変わります。" : ""}</p>`,
    buttons: [{ label: "キャンセル" }, { label: wasSent ? "修正を配信" : "配信する", cls: "primary", onClick: commit }] });
}

/* ───────── 起動 ───────── */
$("#newBtn").onclick = () => openComposer();
$("#resetDocu").onclick = () => dialog({ title: "サンプルに戻しますか？", html: "<p>作成したドキュメンテーションと写真はすべて消えます。</p>",
  buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "danger", onClick: async () => { await resetDocu(); state.view = "sent"; renderAll(); toast("サンプルに戻しました"); } }] });
persistDocu();
renderAll();
const initial = DOCU.list.find(d => d.id === location.hash.slice(1));
if (initial) openDetail(initial.id);
