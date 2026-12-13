/* ───────── 保育時間帯・行事・献立の設定（保存ボタンで保存） ───────── */
"use strict";
const GROUPS = {
  early:    { key: "earlySlots",    title: "早朝保育", field: "early",    el: "#earlyGroup" },
  extended: { key: "extendedSlots", title: "延長保育", field: "extended", el: "#extendedGroup" },
};
// 編集中の設定。_orig は元の時間帯（時刻を変えたとき、利用中の園児も新しい時間帯に移すため）
const withOrig = s => ({ ...s, menu: JSON.parse(JSON.stringify(s.menu)), earlySlots: s.earlySlots.map(x => ({ ...x, _orig: slotKey(x) })), extendedSlots: s.extendedSlots.map(x => ({ ...x, _orig: slotKey(x) })) });
const strip = s => ({ ...s, earlySlots: s.earlySlots.map(({ start, end }) => ({ start, end })), extendedSlots: s.extendedSlots.map(({ start, end }) => ({ start, end })) });
const isDirty = () => JSON.stringify(strip(work)) !== JSON.stringify(strip(SETTINGS));
let work = withOrig(SETTINGS);
let errs = {};

const minutes = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
function lenText(s) {
  if (!s.start || !s.end || s.end <= s.start) return "";
  const d = minutes(s.end) - minutes(s.start), h = Math.floor(d / 60), m = d % 60;
  return `${h ? h + "時間" : ""}${m ? m + "分" : ""}`;
}
// その時間帯を使っている園児（卒園・退園は除く）
const usersOf = (field, key) => KIDS.filter(k => !k.left && k[field] === key);
function render() {
  if (!$("#earlyGroup")) return;
  for (const [g, def] of Object.entries(GROUPS)) {
    const list = work[def.key];
    $(def.el).innerHTML = `
      <div class="group-head"><b>${def.title}の時間帯</b><span>${list.length}件</span></div>
      ${list.length ? list.map((s, i) => {
        const n = s._orig ? usersOf(def.field, s._orig).length : 0, e = errs[`${g}.${i}`];
        return `<div class="slot ${e ? "err" : ""}">
          <input type="time" value="${s.start}" data-g="${g}" data-i="${i}" data-k="start" aria-label="開始時刻">
          <span class="tilde">〜</span>
          <input type="time" value="${s.end}" data-g="${g}" data-i="${i}" data-k="end" aria-label="終了時刻">
          <span class="len">${lenText(s)}</span>
          <span class="use ${n ? "" : "zero"}">利用 ${n}名</span>
          <button class="del" data-del="${g}" data-i="${i}">削除</button>
          ${e ? `<div class="msg">${e}</div>` : ""}
        </div>`;
      }).join("") : `<div class="empty">時間帯がありません（園児台帳では「利用なし」のみ選べます）</div>`}
      <div class="group-foot"><button class="btn small add" data-add="${g}">＋ 時間帯を追加</button></div>`;
  }
  renderMenu();
  const dirty = isDirty();
  $("#saveBtn").disabled = !dirty;
  $("#saveStatus").textContent = dirty ? "保存していない変更があります" : "";
}

/* 行事・献立の設定 */
function renderMenu() {
  const meals = work.menu.meals, on = MEALS.filter(m => meals[m.key].on).length;
  $("#menuGroup").innerHTML = `
    <div class="group-head"><b>配信する食事</b><span>${on}件</span></div>
    ${MEALS.map(m => { const v = meals[m.key]; return `<div class="slot meal">
      <span class="meal-name">${m.label}</span>
      ${v.on ? `<div class="seg2"><button data-split="${m.key}" data-v="0" class="${v.split ? "" : "on"}">1種類</button><button data-split="${m.key}" data-v="1" class="${v.split ? "on" : ""}">乳児と幼児で分ける</button></div>` : `<span class="len">配信しない</span>`}
      <label class="switch" aria-label="${m.label}を配信する"><input type="checkbox" data-meal="${m.key}" ${v.on ? "checked" : ""}><span></span></label>
    </div>`; }).join("")}
    ${errs.menu ? `<div class="slot err"><div class="msg">${errs.menu}</div></div>` : ""}`;
}
document.addEventListener("change", e => {
  const k = e.target.dataset.meal;
  if (!k) return;
  work.menu.meals[k].on = e.target.checked;
  delete errs.menu;
  render();
});

function validate() {
  const e = {};
  for (const [g, def] of Object.entries(GROUPS)) {
    const seen = new Set();
    work[def.key].forEach((s, i) => {
      if (!s.start || !s.end) e[`${g}.${i}`] = "開始と終了の時刻を入力してください";
      else if (s.end <= s.start) e[`${g}.${i}`] = "終了は開始より後の時刻にしてください";
      else if (seen.has(slotKey(s))) e[`${g}.${i}`] = "同じ時間帯がすでにあります";
      seen.add(slotKey(s));
    });
  }
  if (!MEALS.some(m => work.menu.meals[m.key].on)) e.menu = "配信する食事を1つ以上オンにしてください";
  return e;
}

document.addEventListener("input", e => {
  const t = e.target;
  if (!t.dataset.g) return;
  work[GROUPS[t.dataset.g].key][t.dataset.i][t.dataset.k] = t.value;
  delete errs[`${t.dataset.g}.${t.dataset.i}`];
  const row = t.closest(".slot");
  row.querySelector(".len").textContent = lenText(work[GROUPS[t.dataset.g].key][t.dataset.i]);
  row.classList.remove("err"); row.querySelector(".msg")?.remove();
  const dirty = isDirty();
  $("#saveBtn").disabled = !dirty;
  $("#saveStatus").textContent = dirty ? "保存していない変更があります" : "";
});
document.addEventListener("click", e => {
  const sp = e.target.closest("[data-split]");
  if (sp) { work.menu.meals[sp.dataset.split].split = sp.dataset.v === "1"; render(); return; }
  const add = e.target.closest("[data-add]"), del = e.target.closest("[data-del]");
  if (add) {
    const list = work[GROUPS[add.dataset.add].key], last = list[list.length - 1];
    list.push(add.dataset.add === "early" ? { start: "07:00", end: "08:00" } : { start: last ? last.start : "16:00", end: last ? last.end : "18:00" });
    render();
    const inputs = document.querySelectorAll(`[data-g="${add.dataset.add}"][data-k="end"]`);
    inputs[inputs.length - 1]?.focus();
  }
  if (del) {
    const def = GROUPS[del.dataset.del], i = Number(del.dataset.i), s = work[def.key][i];
    const n = s._orig ? usersOf(def.field, s._orig).length : 0;
    const remove = () => { work[def.key].splice(i, 1); errs = {}; render(); };
    if (!n) return remove();
    dialog({
      title: "この時間帯を削除しますか？",
      html: `<p>${def.title} ${slotLabel(slotKey(s))} は ${n}名が利用中です。削除しても園児の登録は残り、台帳に「設定にない時間帯」と表示されます。</p>`,
      buttons: [{ label: "キャンセル" }, { label: "削除する", cls: "danger", onClick: remove }],
    });
  }
});

$("#saveBtn").onclick = () => {
  errs = validate();
  if (Object.keys(errs).length) { render(); toast("入力内容を確認してください"); return; }
  // 時刻を変えた時間帯は、利用中の園児の登録も新しい時間帯に移す
  let moved = 0;
  for (const def of Object.values(GROUPS)) {
    for (const s of work[def.key]) {
      if (!s._orig || s._orig === slotKey(s)) continue;
      RECORDS.forEach(r => { if (r[def.field] === s._orig) { r[def.field] = slotKey(s); moved++; } });
    }
  }
  if (moved) { persist(); rebuild(); }
  SETTINGS = strip({ ...work, earlySlots: sortSlots(work.earlySlots), extendedSlots: sortSlots(work.extendedSlots) });
  saveSettings(SETTINGS);
  work = withOrig(SETTINGS);
  render();
  toast(moved ? `保存しました（${moved}名の登録を新しい時間帯に更新）` : "保存しました");
};
$("#resetBtn").onclick = () => dialog({
  title: "初期設定に戻しますか？",
  html: `<p>早朝保育 7:30〜8:00、延長保育 16:00〜17:00／16:00〜18:00／16:00〜19:00、行事・献立の食事は「昼食のみ・1種類」に戻ります。保存すると反映されます。</p>`,
  buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "primary", onClick: () => { work = { ...work, menu: JSON.parse(JSON.stringify(DEFAULT_SETTINGS.menu)), earlySlots: DEFAULT_SETTINGS.earlySlots.map(x => ({ ...x })), extendedSlots: DEFAULT_SETTINGS.extendedSlots.map(x => ({ ...x })) }; errs = {}; render(); } }],
});
addEventListener("beforeunload", e => { if (isDirty()) { e.preventDefault(); e.returnValue = ""; } });

render();
