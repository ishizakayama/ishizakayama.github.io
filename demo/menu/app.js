"use strict";
/* ───────── 行事・献立：今日の行事と給食・月の献立表・日ごとの入力・配信・印刷 ───────── */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const W = ["日", "月", "火", "水", "木", "金", "土"];
const tm = t => (t ? t.replace(/^0(\d)/, "$1") : "");
const nowISO = () => { const d = new Date(); return `${isoOf(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const ymOf = iso => iso.slice(0, 7);
const mdw = iso => { const d = new Date(iso + "T00:00:00"); return `${d.getMonth() + 1}月${d.getDate()}日（${W[d.getDay()]}）`; };
const dtText = dt => { const [d, t] = dt.split("T"); return `${mdw(d)} ${tm(t)}`; };
const ymLabel = ym => { const [y, m] = ym.split("-").map(Number); return `${y}年${m}月`; };
const addMonths = (ym, n) => { const [y, m] = ym.split("-").map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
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
}

const state = { ym: ymOf(todayISO()), sel: null };
const mealSlots = () => enabledMeals().flatMap(m => variantsOf(m.key).map(v => ({ meal: m, v })));
const slotTitle = (meal, v) => `${meal.label}${v !== "all" ? `（${MENU_VARIANTS[v].replace(/（.*/, "")}）` : ""}`;
const isWorkday = iso => { const w = new Date(iso + "T00:00:00").getDay(); return w !== 0 && !HOLIDAYS[iso] && !MENU.days[iso]?.closed; };

/* ───────── 写真：縮小して保存 ───────── */
let photoTarget = null;
function pickPhoto(iso, meal, v) { photoTarget = { iso, meal, v }; $("#photoIn").value = ""; $("#photoIn").click(); }
$("#photoIn").onchange = e => {
  const file = e.target.files[0];
  if (!file || !photoTarget) return;
  if (!file.type.startsWith("image/")) { toast("画像ファイルを選んでください"); return; }
  const { iso, meal, v } = photoTarget;
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const max = 1024, r = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    const key = `${iso}|${meal}.${v}`, prev = PHOTOS[key];
    PHOTOS[key] = { data: c.toDataURL("image/jpeg", 0.72), at: nowISO(), by: MENU_STAFF.name };
    if (!persistPhotos()) {
      if (prev) PHOTOS[key] = prev; else delete PHOTOS[key];
      toast("保存できる容量がいっぱいです。古い写真を削除してください");
      return;
    }
    renderAll();
    toast(iso === todayISO() ? "写真をアップロードしました（保護者アプリの「今日の給食」に表示されます）" : "写真をアップロードしました");
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast("この画像は読み込めませんでした"); };
  img.src = url;
};
function removePhoto(iso, meal, v) {
  dialog({ title: "写真を削除しますか？", html: "<p>保護者アプリからも見えなくなります。</p>",
    buttons: [{ label: "キャンセル" }, { label: "削除", cls: "danger", onClick: () => { delete PHOTOS[`${iso}|${meal}.${v}`]; persistPhotos(); renderAll(); toast("写真を削除しました"); } }] });
}
const shotHTML = (iso, meal, v, small) => {
  const p = photoOf(iso, meal, v); // 区分ごとの写真がなければ共通の写真
  return p ? `<div class="shot"><img src="${p.data}" alt="${esc(mdw(iso))}の給食の写真"><button class="chg" data-photo="${iso}|${meal}|${v}">変更</button></div>`
    : `<div class="shot"><button class="up" data-photo="${iso}|${meal}|${v}"><span>📷</span>${small ? "写真を追加" : "写真をアップロード"}</button></div>`;
};

const evTag = e => `<span class="evtag">${e.time ? `<small>${tm(e.time)}</small>` : ""}${esc(e.name)}${e.cls !== "all" ? `<small>${esc(evClassLabel(e.cls))}</small>` : ""}</span>`;

/* ───────── 今日の行事・給食 ───────── */
function renderToday() {
  const t = todayISO(), d = MENU.days[t];
  const evs = eventsOf(t);
  const head = `<h2><b>今日の行事・給食</b>${mdw(t)}${d?.note ? `<span class="pill orange">${esc(d.note)}</span>` : ""}</h2>
    <button class="btn small" data-open="${t}">行事・献立を編集</button>
    <div class="evline">${evs.length ? `行事：${evs.map(evTag).join("")}` : "今日の行事はありません"}</div>`;
  if (!isWorkday(t)) { $("#today").innerHTML = head + `<div class="empty-today">今日は${HOLIDAYS[t] ? HOLIDAYS[t] : d?.closed ? "休園日" : "日曜日"}のため給食はありません。</div>`; return; }
  const slots = mealSlots();
  $("#today").innerHTML = head + `<div class="meals">${slots.map(({ meal, v }) => {
    const ds = dishList(dishesOf(t, meal.key, v));
    return `<div class="tmeal"><div class="info"><div class="lb">${slotTitle(meal, v)}</div>
      <div class="dishes">${ds.length ? ds.map(esc).join("<br>") : '<span style="color:#C7C7CC">献立が未入力です</span>'}</div></div>
      ${shotHTML(t, meal.key, v)}</div>`;
  }).join("")}</div>`;
}

/* ───────── 月の献立表 ───────── */
function monthDays(ym) {
  const [y, m] = ym.split("-").map(Number), out = [];
  for (let d = new Date(y, m - 1, 1); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) out.push(isoOf(d));
  return out;
}
function monthStat(ym) {
  const days = monthDays(ym).filter(isWorkday).filter(iso => new Date(iso + "T00:00:00").getDay() !== 6);
  return { total: days.length, filled: days.filter(dayFilled).length };
}
function renderMonthbar() {
  const ym = state.ym, info = MENU.months[ym], s = monthStat(ym);
  let st;
  if (!info?.publishedAt) st = `<span class="pill gray">未配信</span>`;
  else if (info.changed) st = `<span class="pill orange">配信後に変更あり</span><span>${dtText(info.publishedAt)} 配信（${esc(info.publishedBy)}）</span>`;
  else st = `<span class="pill green">✓ 配信済み</span><span>${dtText(info.publishedAt)}（${esc(info.publishedBy)}）</span>`;
  $("#monthbar").innerHTML = `
    <button class="nav" id="prevM" aria-label="前の月">◀</button><h1>${ymLabel(ym)}の行事・献立</h1><button class="nav" id="nextM" aria-label="次の月">▶</button>
    <div class="mstat">${st}<span>入力済み ${s.filled} / ${s.total}日（平日）</span></div>
    <span class="spacer"></span>
    <div class="acts"><button class="btn white" id="printM">印刷・PDF</button>
      <button class="btn primary" id="publish">${info?.publishedAt ? (info.changed ? "変更を再配信" : "もう一度配信") : "保護者に配信"}</button></div>`;
  $("#prevM").onclick = () => { state.ym = addMonths(ym, -1); renderAll(); };
  $("#nextM").onclick = () => { state.ym = addMonths(ym, 1); renderAll(); };
  $("#printM").onclick = printMonth;
  $("#publish").onclick = () => publishMonth(ym);
}
function renderCal() {
  const days = monthDays(state.ym);
  const first = new Date(days[0] + "T00:00:00"), lead = (first.getDay() + 6) % 7; // 月曜はじまり
  const cells = [];
  for (let i = 0; i < Math.min(lead, 6); i++) cells.push(`<div class="day out"></div>`);
  const slots = mealSlots();
  for (const iso of days) {
    const d = new Date(iso + "T00:00:00"), w = d.getDay();
    if (w === 0) continue; // 日曜は表示しない
    const md = MENU.days[iso], hol = HOLIDAYS[iso], closed = md?.closed;
    const hasPhoto = slots.some(({ meal, v }) => photoOf(iso, meal.key, v));
    let body;
    if (hol || closed) body = `<div class="off">${hol ? esc(hol) : "休園日"}${md?.note && closed ? `<br>${esc(md.note)}` : ""}</div>`;
    else {
      const parts = slots.map(({ meal, v }) => { const ds = dishList(dishesOf(iso, meal.key, v)); return ds.length ? `${slots.length > 1 ? `<div class="ml">${slotTitle(meal, v)}</div>` : ""}<div class="ds">${ds.map(esc).join("・")}</div>` : ""; }).join("");
      body = parts || `<div class="none">${w === 6 ? "—" : "未入力"}</div>`;
    }
    cells.push(`<button class="day ${iso === todayISO() ? "today-c" : ""} ${closed ? "closed" : ""} ${hol ? "holiday" : ""}" data-open="${iso}">
      <div class="dn"><span class="${hol ? "hol" : w === 6 ? "sat" : ""}">${d.getDate()}（${W[w]}）</span>${hol ? `<span class="tag red">祝</span>` : ""}${md?.note && !closed ? `<span class="tag">${esc(md.note)}</span>` : ""}${hasPhoto ? `<span class="cam" title="写真あり">📷</span>` : ""}</div>
      ${eventsOf(iso).length ? `<div class="evs">${eventsOf(iso).map(e => `<span class="ev">${e.time ? tm(e.time) + " " : ""}${esc(e.name)}${e.cls !== "all" ? `（${esc(evClassLabel(e.cls))}）` : ""}</span>`).join("")}</div>` : ""}
      <div class="body">${body}</div></button>`);
  }
  $("#cal").innerHTML = ["月", "火", "水", "木", "金", "土"].map((x, i) => `<div class="wh ${i === 5 ? "sat" : ""}">${x}</div>`).join("") + cells.join("");
}

function markChanged(iso) {
  const info = MENU.months[ymOf(iso)];
  if (info?.publishedAt) info.changed = true;
}
function publishMonth(ym) {
  const s = monthStat(ym), info = MENU.months[ym];
  const missing = s.total - s.filled;
  dialog({
    title: info?.publishedAt ? `${ymLabel(ym)}の行事・献立を再配信しますか？` : `${ymLabel(ym)}の行事・献立を配信しますか？`,
    html: `<p>在園児の保護者全員に、${ymLabel(ym)}の行事・献立表が届きます。</p>${missing ? `<p style="color:#B25E00">平日のうち ${missing}日 が未入力です。未入力の日は「未定」と表示されます。</p>` : ""}${info?.changed ? "<p>変更した日は、保護者アプリで「変更あり」と表示されます。</p>" : ""}`,
    buttons: [{ label: "キャンセル" }, { label: "配信する", cls: "primary", onClick: () => {
      MENU.months[ym] = { publishedAt: nowISO(), publishedBy: MENU_STAFF.name, changed: false };
      persistMenu(); renderAll(); toast(`${ymLabel(ym)}の行事・献立を配信しました`);
    } }],
  });
}

/* ───────── 印刷（A4横の献立表） ───────── */
function printMonth() {
  const ym = state.ym, days = monthDays(ym), slots = mealSlots();
  const first = new Date(days[0] + "T00:00:00"), lead = (first.getDay() + 6) % 7;
  const cells = Array(Math.min(lead, 6)).fill(null);
  days.forEach(iso => { if (new Date(iso + "T00:00:00").getDay() !== 0) cells.push(iso); });
  while (cells.length % 6) cells.push(null);
  const rows = [];
  for (let i = 0; i < cells.length; i += 6) rows.push(cells.slice(i, i + 6));
  $("#printArea").innerHTML = `<div class="pt-head"><h1>${ymLabel(ym)}　行事・献立表</h1><span>${SCHOOL}</span></div>
    <table class="pt"><tr>${["月", "火", "水", "木", "金", "土"].map(x => `<th>${x}</th>`).join("")}</tr>
    ${rows.map(r => `<tr>${r.map(iso => {
      if (!iso) return `<td class="off"></td>`;
      const d = new Date(iso + "T00:00:00"), md = MENU.days[iso], hol = HOLIDAYS[iso];
      const evp = eventsOf(iso).map(e => `<div class="e">★${e.time ? tm(e.time) + " " : ""}${esc(e.name)}${e.cls !== "all" ? `（${esc(evClassLabel(e.cls))}）` : ""}</div>`).join("");
      if (hol || md?.closed) return `<td class="off"><div class="d">${d.getDate()}</div>${evp}${esc(hol || md.note || "休園日")}</td>`;
      return `<td><div class="d">${d.getDate()}</div>${evp}${md?.note ? `<div class="n">${esc(md.note)}</div>` : ""}${slots.map(({ meal, v }) => {
        const ds = dishList(dishesOf(iso, meal.key, v));
        return ds.length ? `${slots.length > 1 ? `<div class="m">${slotTitle(meal, v)}</div>` : ""}${ds.map(esc).join("<br>")}` : "";
      }).join("")}</td>`;
    }).join("")}</tr>`).join("")}</table>
    <div class="pt-foot">※ 材料の都合により、献立を変更する場合があります。</div>`;
  const title = document.title;
  document.title = `行事・献立表_${ymLabel(ym)}`;
  addEventListener("afterprint", () => { document.title = title; }, { once: true });
  window.print();
}

/* ───────── 日ごとの入力（シート・自動保存） ───────── */
function openDay(iso) {
  state.sel = iso;
  let el = $("#daySheet");
  if (!el) {
    el = document.createElement("div");
    el.className = "backdrop"; el.id = "daySheet";
    el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-head"><button class="back" data-close><svg viewBox="0 0 12 20"><path d="M10 2 2 10l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>一覧</button>
        <div class="t" id="dayTitle"></div><span class="saved" id="saved"></span>
        <div class="navs"><button id="prevD" aria-label="前の日">◀</button><button id="nextD" aria-label="次の日">▶</button></div></div>
      <div class="sheet-body" id="dayBody"></div></div>`;
    document.body.appendChild(el);
    document.body.classList.add("modal-open");
    el.addEventListener("click", e => { if (e.target === el || e.target.closest("[data-close]")) closeDay(); });
    el.addEventListener("input", onDayInput);
    el.addEventListener("change", onDayInput);
  }
  renderDay();
}
function closeDay() { $("#daySheet")?.remove(); document.body.classList.remove("modal-open"); state.sel = null; }
addEventListener("keydown", e => { if (e.key === "Escape" && $("#daySheet") && !$(".dialog-backdrop")) closeDay(); });
function stepDay(n) {
  let d = new Date(state.sel + "T00:00:00");
  do d.setDate(d.getDate() + n); while (d.getDay() === 0);
  const iso = isoOf(d);
  if (ymOf(iso) !== state.ym) { state.ym = ymOf(iso); renderAll(); }
  openDay(iso);
}
function renderDay() {
  const iso = state.sel, d = MENU.days[iso] || {}, hol = HOLIDAYS[iso];
  $("#dayTitle").textContent = mdw(iso);
  $("#saved").textContent = "";
  $("#prevD").onclick = () => stepDay(-1);
  $("#nextD").onclick = () => stepDay(1);
  const slots = mealSlots();
  $("#dayBody").innerHTML = `
    ${hol ? `<div class="fsec" style="color:#D70015;font-weight:700">${esc(hol)}（祝日）</div>` : ""}
    <div class="fsec"><h3>行事</h3>
      ${(d.events || []).map((e, i) => `<div class="evrow">
        <input type="text" data-ev="${i}" data-k="name" value="${esc(e.name)}" placeholder="例：誕生会、避難訓練" maxlength="30" aria-label="行事名">
        <input type="time" data-ev="${i}" data-k="time" value="${esc(e.time || "")}" aria-label="時刻（任意）">
        <select data-ev="${i}" data-k="cls" aria-label="対象"><option value="all" ${e.cls === "all" ? "selected" : ""}>全園</option>${CLASSES.map(c => `<option value="${c.id}" ${e.cls === c.id ? "selected" : ""}>${c.name}</option>`).join("")}</select>
        <button type="button" class="x" data-rmev="${i}" aria-label="この行事を削除">✕</button></div>`).join("") || `<div class="hint" style="margin-top:0">この日の行事はありません</div>`}
      <button type="button" class="addev" data-addev>＋ 行事を追加</button>
      <div class="hint">時刻は空欄でもかまいません。対象をクラスにすると、そのクラスの行事として表示されます。</div>
    </div>
    <div class="fsec"><h3>給食</h3>
      <div class="row"><div class="tx">休園日（給食なし）<small>オンにすると、献立表に「休園日」と表示されます。</small></div>
        <label class="switch"><input type="checkbox" data-f="closed" ${d.closed ? "checked" : ""}><span></span></label></div>
      <label class="lbl" for="fNote">行事食・ひとこと（献立表の日付の横に表示）</label>
      <input type="text" id="fNote" data-f="note" maxlength="20" value="${esc(d.note || "")}" placeholder="例：クリスマス会、誕生会、お弁当の日">
    </div>
    ${d.closed ? "" : enabledMeals().map(meal => `<div class="fsec"><h3>${meal.label}${variantsOf(meal.key).length > 1 ? `<small>乳児と幼児で分けて入力</small>` : ""}</h3>
      ${variantsOf(meal.key).map(v => `<div class="variant">
        ${v !== "all" ? `<div class="vt">${MENU_VARIANTS[v]}</div>` : ""}
        <div class="vgrid">
          <div><textarea data-item="${meal.key}.${v}" placeholder="1行に1品ずつ入力&#10;例：&#10;ごはん&#10;鮭の塩焼き&#10;みそ汁">${esc((d.items || {})[`${meal.key}.${v}`] ?? (d.items || {})[`${meal.key}.all`] ?? "")}</textarea>
            <div class="hint">1行に1品ずつ入力してください。</div></div>
          <div>${shotHTML(iso, meal.key, v, true)}
            ${PHOTOS[`${iso}|${meal.key}.${v}`] ? `<div class="ph-note">${dtText(PHOTOS[`${iso}|${meal.key}.${v}`].at)} ${esc(PHOTOS[`${iso}|${meal.key}.${v}`].by)}</div><button class="rm" data-rmphoto="${iso}|${meal.key}|${v}">写真を削除</button>`
              : photoOf(iso, meal.key, v) ? `<div class="ph-note">共通の写真を表示中（変更するとこの区分だけの写真になります）</div>`
              : `<div class="ph-note">その日に提供した給食の写真をのせると、保護者アプリに表示されます</div>`}</div>
        </div></div>`).join("")}</div>`).join("")}
    ${!enabledMeals().length ? `<div class="fsec">配信する食事が設定されていません。<a href="../settings/#menu">設定</a>でオンにしてください。</div>` : ""}`;
  void slots;
}
let saveTimer;
function onDayInput(e) {
  const t = e.target, iso = state.sel;
  if (!iso || !(t.dataset.f || t.dataset.item || t.dataset.ev)) return;
  const d = MENU.days[iso] = MENU.days[iso] || { closed: false, note: "", items: {} };
  if (t.dataset.ev) { d.events[t.dataset.ev][t.dataset.k] = t.value; }
  d.items = d.items || {};
  if (t.dataset.f === "closed") { d.closed = t.checked; markChanged(iso); persistMenu(); renderAll(); renderDay(); $("#saved").textContent = "保存しました"; return; }
  if (t.dataset.f === "note") d.note = t.value.trim();
  if (t.dataset.item) d.items[t.dataset.item] = t.value;
  markChanged(iso);
  $("#saved").textContent = "保存中…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { persistMenu(); renderToday(); renderMonthbar(); renderCal(); $("#saved").textContent = "保存しました"; }, 400);
}

/* ───────── 共通のクリック ───────── */
document.addEventListener("click", e => {
  const ph = e.target.closest("[data-photo]");
  if (ph) { e.stopPropagation(); const [iso, meal, v] = ph.dataset.photo.split("|"); pickPhoto(iso, meal, v); return; }
  if (e.target.closest("[data-addev]")) {
    const d = MENU.days[state.sel] = MENU.days[state.sel] || { closed: false, note: "", items: {} };
    d.events = d.events || [];
    d.events.push({ name: "", time: "", cls: "all" });
    renderDay();
    const ins = document.querySelectorAll('[data-k="name"]'); ins[ins.length - 1]?.focus();
    return;
  }
  const rmev = e.target.closest("[data-rmev]");
  if (rmev) {
    const d = MENU.days[state.sel];
    d.events.splice(+rmev.dataset.rmev, 1);
    markChanged(state.sel); persistMenu(); renderToday(); renderCal(); renderDay(); $("#saved").textContent = "保存しました";
    return;
  }
  const rm = e.target.closest("[data-rmphoto]");
  if (rm) { const [iso, meal, v] = rm.dataset.rmphoto.split("|"); removePhoto(iso, meal, v); return; }
  const op = e.target.closest("[data-open]");
  if (op && !e.target.closest(".sheet")) openDay(op.dataset.open);
});

function renderAll() { renderToday(); renderMonthbar(); renderCal(); if ($("#daySheet") && state.sel) renderDay(); }
$("#resetMenu").onclick = () => { resetMenu(); closeDay(); state.ym = ymOf(todayISO()); renderAll(); toast("サンプルに戻しました"); };
renderAll();
