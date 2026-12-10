"use strict";
/* ───────── 園児台帳：編集・新規登録 ───────── */

const ALLERGY_PRESETS = ["卵", "乳", "小麦", "そば", "落花生", "えび", "かに", "くるみ", "キウイ", "大豆"];
const REL_OPTIONS = ["母", "父", "祖母", "祖父", "その他"];
let draft = null, original = "", editingId = null, errors = {};

function blankRecord() {
  return {
    id: nextId(), sei: "", mei: "", seiK: "", meiK: "", gender: "", birth: "", blood: "不明",
    allergies: [], history: [], siblings: [], zip: "", address: "",
    status: "pending", entryDate: `${FY + 1}-04-01`, endDate: null, school: "", leaveReason: "",
    nintei: "2号認定", clsOverride: "",
    hours: "保育標準時間", commute: "自家用車", busCourse: "", arrive: "08:30", leave: "16:30",
    early: "", extended: "", pickup: "",
    guardians: [{ name: "", rel: "母", tel: "", job: "" }], email: "",
    emergency: [{ name: "", rel: "", tel: "" }],
    lastLogin: "", pwIssuedAt: "",
  };
}

/* パス（"guardians.0.name" など）で値を読み書き */
const getPath = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
function setPath(o, p, v) { const ks = p.split("."), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; }

function openEditor(id) {
  editingId = id;
  draft = id ? JSON.parse(JSON.stringify(RECORDS.find(r => r.id === id))) : blankRecord();
  original = JSON.stringify(draft);
  errors = {};
  const el = document.createElement("div");
  el.className = "sheet-backdrop";
  el.id = "editor";
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="園児情報の編集">
    <div class="sheet-head">
      <button class="linkbtn" data-action="cancel">キャンセル</button>
      <div class="t">${id ? "園児情報の編集" : "園児の新規登録"}</div>
      <button class="linkbtn strong" data-action="save">${id ? "保存" : "登録"}</button>
    </div>
    <div class="sheet-body" id="edBody"></div></div>`;
  document.body.appendChild(el);
  document.body.classList.add("modal-open");
  el.addEventListener("input", onFieldInput);
  el.addEventListener("change", onFieldChange);
  el.addEventListener("click", onAction);
  el.addEventListener("keydown", onKey);
  renderForm();
  if (!id) setTimeout(() => el.querySelector('[data-path="sei"]').focus(), 50);
}
function closeEditor() {
  $("#editor")?.remove();
  document.body.classList.remove("modal-open");
  draft = null;
}
function cancelEditor() {
  if (JSON.stringify(draft) === original) return closeEditor();
  dialog({
    title: "変更を破棄しますか？",
    html: "<p>保存していない入力内容は失われます。</p>",
    buttons: [{ label: "編集を続ける" }, { label: "破棄する", cls: "danger", onClick: closeEditor }],
  });
}

/* ───── 入力欄の部品 ───── */
function F(label, path, control, o = {}) {
  const err = errors[path];
  return `<div class="f ${o.full ? "full" : ""} ${err ? "err" : ""}" data-for="${path}">
    <label class="${o.req ? "req" : ""}">${label}</label>${control}
    ${err ? `<div class="msg">${err}</div>` : o.hint ? `<div class="hint">${o.hint}</div>` : ""}</div>`;
}
const inp = (path, type = "text", attrs = "") => `<input type="${type}" data-path="${path}" value="${esc(getPath(draft, path) ?? "")}" ${attrs}>`;
function sel(path, options, attrs = "") {
  const cur = String(getPath(draft, path) ?? "");
  return `<select data-path="${path}" ${attrs}>${options.map(o => {
    const [v, l] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(v)}" ${cur === String(v) ? "selected" : ""}>${esc(l)}</option>`;
  }).join("")}</select>`;
}
const toggle = (path, label) => `<label class="switch"><input type="checkbox" data-path="${path}" ${getPath(draft, path) ? "checked" : ""}><span class="track"></span><span>${label}</span></label>`;
const segPick = (path, values) => `<div class="seg pick">${values.map(v => `<button type="button" class="${getPath(draft, path) === v ? "on" : ""}" data-action="set" data-path="${path}" data-val="${v}">${v}</button>`).join("")}</div>`;
const chipsRemovable = (list) => draft[list].map((v, i) => `<span class="chip on">${esc(v)}<button type="button" aria-label="削除" data-action="remove-tag" data-list="${list}" data-i="${i}">×</button></span>`).join("");
const tagAdder = (list, ph) => `<div class="tag-add"><input type="text" data-tag-input="${list}" placeholder="${ph}"><button type="button" class="btn small" data-action="add-tag" data-list="${list}">追加</button></div>`;

// 早朝・延長保育の選択肢（設定の時間帯＋利用なし。設定から消えた値も残して表示）
function slotOptions(cur, slots) {
  const opts = [["", "利用なし"], ...sortSlots(slots).map(s => [slotKey(s), slotLabel(slotKey(s))])];
  if (cur && !opts.some(o => o[0] === cur)) opts.push([cur, `${slotLabel(cur)}（設定にない時間帯）`]);
  return opts;
}

/* ───── フォーム全体 ───── */
function renderForm() {
  const body = $("#edBody"), scroll = body.scrollTop, d = draft;
  const left = d.status === "graduated" || d.status === "withdrawn";
  const auto = autoClass(d);
  const expectedEnd = d.birth ? `${birthFYOf(d.birth) + 7}-03-31` : null;
  const errCount = Object.keys(errors).length;

  const sibOptions = KIDS.filter(k => k.id !== d.id && !d.siblings.includes(k.id))
    .sort((a, b) => a.kana.localeCompare(b.kana, "ja"))
    .map(k => [k.id, `${k.name}（${statusLine(k)}）`]);
  const customAllergies = d.allergies.filter(a => !ALLERGY_PRESETS.includes(a));

  body.innerHTML = `
  ${errCount ? `<div class="err-banner">入力内容を確認してください（${errCount}件）</div>` : ""}

  <section class="fsec"><h3>基本</h3><div class="fgrid">
    ${F("姓", "sei", inp("sei", "text", 'autocomplete="off"'), { req: true })}
    ${F("名", "mei", inp("mei", "text", 'autocomplete="off"'), { req: true })}
    ${F("せい（ふりがな）", "seiK", inp("seiK", "text", 'autocomplete="off"'), { req: true, hint: "ひらがなで入力" })}
    ${F("めい（ふりがな）", "meiK", inp("meiK", "text", 'autocomplete="off"'), { req: true, hint: "ひらがなで入力" })}
    ${F("生年月日", "birth", inp("birth", "date", `data-rerender max="${todayISO()}"`), { req: true, hint: d.birth ? ageText(d.birth) : "" })}
    ${F("性別", "gender", segPick("gender", ["男", "女"]), { req: true })}
    ${F("郵便番号", "zip", inp("zip", "text", 'inputmode="numeric" placeholder="123-4567"'))}
    ${F("住所", "address", inp("address", "text", 'placeholder="〇〇県みどり市…"'), { full: true })}
  </div></section>

  <section class="fsec"><h3>所属・クラス</h3><div class="fgrid">
    ${F("在籍状況", "status", sel("status", [["pending", "入園予定"], ["enrolled", "在園"], ["graduated", "卒園"], ["withdrawn", "退園"]], "data-rerender"), { req: true })}
    ${F("認定区分", "nintei", sel("nintei", ["1号認定", "2号認定", "3号認定"]))}
    ${F(d.status === "pending" ? "入園予定日" : "入園日", "entryDate", inp("entryDate", "date", "data-rerender"), { req: true })}
    ${left
      ? F(d.status === "withdrawn" ? "退園日" : "卒園日", "endDate", inp("endDate", "date", "data-rerender"), { req: true })
      : F("卒園（退園）日", "endDate", `<input type="text" disabled value="${expectedEnd ? "卒園予定：" + fmtDate(expectedEnd) : "生年月日から自動で計算"}">`, { hint: "卒園・退園にすると入力できます" })}
    ${d.status === "graduated" ? F("進学先", "school", inp("school", "text", 'placeholder="〇〇小学校"'), { full: true }) : ""}
    ${d.status === "withdrawn" ? F("退園理由", "leaveReason", inp("leaveReason", "text", 'placeholder="転居のため など"'), { full: true }) : ""}
    ${F("クラス", "clsOverride", sel("clsOverride", [["", auto ? `自動：${auto.name}（${auto.age}歳児）` : "自動（生年月日を入力すると決まります）"], ...CLASSES.map(c => [c.id, `${c.name}（${c.age}歳児）`])], "data-rerender"),
      { hint: "通常は生年月日と年度から自動で決まります。特別な事情があるときだけ変更してください" })}
    ${F("出席番号", "no", `<input type="text" disabled value="${d.status === "enrolled" ? "クラス内でふりがな順に自動で付きます" : "在園児のみ"}">`)}
    ${F("兄弟設定", "siblings", `<div class="chipset">${d.siblings.filter(id => K[id]).map(id => `<span class="chip">${esc(K[id].name)}<small>${statusLine(K[id])}</small><button type="button" aria-label="解除" data-action="remove-sib" data-id="${id}">×</button></span>`).join("") || `<span class="hint">登録なし</span>`}</div>
      <select data-action-change="add-sib"><option value="">＋ 兄弟姉妹を追加…</option>${sibOptions.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</select>`,
      { full: true, hint: "相手の園児にも自動で兄弟として登録されます" })}
  </div></section>

  <section class="fsec"><h3>健康</h3><div class="fgrid">
    ${F("血液型", "blood", sel("blood", ["A型", "B型", "O型", "AB型", "不明"]))}
    <div class="f"></div>
    ${F("アレルギー", "allergies", `<div class="chipset">${ALLERGY_PRESETS.map(a => `<button type="button" class="chip ${d.allergies.includes(a) ? "on" : ""}" data-action="toggle-allergy" data-val="${a}">${a}</button>`).join("")}
      ${customAllergies.map(a => `<span class="chip on">${esc(a)}<button type="button" aria-label="削除" data-action="remove-allergy" data-val="${esc(a)}">×</button></span>`).join("")}</div>
      ${tagAdder("allergies", "その他のアレルギー（例：ごま）")}`, { full: true, hint: "当てはまるものを押して選択。赤いものが登録されます" })}
    ${F("既往症", "history", `<div class="chipset">${chipsRemovable("history") || `<span class="hint">登録なし</span>`}</div>${tagAdder("history", "例：熱性けいれん（2歳時）")}`, { full: true })}
  </div></section>

  <section class="fsec"><h3>登校園の設定${d.status === "pending" ? "（入園後の予定）" : ""}</h3>
    ${left ? `<p class="hint">${STATUS_LABEL[d.status]}のため、登校園の設定は使われません。</p>` : ""}
    <div class="fgrid">
    ${F("保育時間区分", "hours", sel("hours", ["保育標準時間", "保育短時間", "教育時間（1号）"]))}
    ${F("通園方法", "commute", sel("commute", ["徒歩", "自転車", "自家用車", "園バス", "その他"], "data-rerender"))}
    ${d.commute === "園バス" ? F("バスコース", "busCourse", sel("busCourse", [["", "選択してください"], ...BUS_COURSES]), { full: true }) : ""}
    ${F("登園予定", "arrive", inp("arrive", "time"))}
    ${F("降園予定", "leave", inp("leave", "time"))}
    ${F("早朝保育", "early", sel("early", slotOptions(d.early, SETTINGS.earlySlots), "data-rerender"), { hint: "時間帯はホームの「設定」で変更できます" })}
    ${F("延長保育", "extended", sel("extended", slotOptions(d.extended, SETTINGS.extendedSlots), "data-rerender"), { hint: "時間帯はホームの「設定」で変更できます" })}
    ${F("お迎え可能者", "pickup", inp("pickup", "text", 'placeholder="母・父・祖母（〇〇 〇〇）"'), { full: true })}
  </div></section>

  <section class="fsec"><h3>保護者情報</h3>
    ${d.guardians.map((g, i) => `<div class="subcard">
      <div class="subhead"><b>保護者 ${i + 1}${i === 0 ? "（主たる保護者）" : ""}</b>${i > 0 ? `<button type="button" class="linkbtn danger" data-action="remove-guardian" data-i="${i}">削除</button>` : ""}</div>
      <div class="fgrid">
        ${F("氏名", `guardians.${i}.name`, inp(`guardians.${i}.name`), { req: i === 0 })}
        ${F("続柄", `guardians.${i}.rel`, sel(`guardians.${i}.rel`, REL_OPTIONS))}
        ${F("電話番号", `guardians.${i}.tel`, inp(`guardians.${i}.tel`, "tel", 'placeholder="090-1234-5678"'), { req: i === 0 })}
        ${F("勤務先", `guardians.${i}.job`, inp(`guardians.${i}.job`))}
      </div></div>`).join("")}
    ${d.guardians.length < 3 ? `<button type="button" class="btn small add" data-action="add-guardian">＋ 保護者を追加</button>` : ""}
    <div class="fgrid" style="margin-top:14px">
      ${F("メールアドレス", "email", inp("email", "email", 'placeholder="example@example.jp" autocomplete="off"'), { full: true, hint: "お知らせ配信などに使います" })}
    </div>
  </section>

  <section class="fsec"><h3>緊急連絡先<span class="hint" style="font-weight:500;margin-left:8px">上から順に連絡します</span></h3>
    ${d.emergency.map((p, i) => `<div class="subcard">
      <div class="subhead"><b>優先 ${i + 1}</b><span>
        ${i > 0 ? `<button type="button" class="linkbtn" data-action="up-emergency" data-i="${i}">↑ 上へ</button>` : ""}
        ${d.emergency.length > 1 ? `<button type="button" class="linkbtn danger" data-action="remove-emergency" data-i="${i}">削除</button>` : ""}</span></div>
      <div class="fgrid three">
        ${F("氏名", `emergency.${i}.name`, inp(`emergency.${i}.name`), { req: i === 0 })}
        ${F("続柄・種別", `emergency.${i}.rel`, inp(`emergency.${i}.rel`, "text", 'placeholder="母・携帯"'))}
        ${F("電話番号", `emergency.${i}.tel`, inp(`emergency.${i}.tel`, "tel", 'placeholder="090-1234-5678"'), { req: i === 0 })}
      </div></div>`).join("")}
    <div class="row-btns">
      ${d.emergency.length < 5 ? `<button type="button" class="btn small add" data-action="add-emergency">＋ 連絡先を追加</button>` : ""}
      <button type="button" class="btn small" data-action="copy-guardians">保護者の情報から入力</button>
    </div>
  </section>

  <section class="fsec"><h3>アカウント（保護者アプリのログイン）</h3><div class="fgrid">
    ${F("園児ID", "id", `<input type="text" disabled value="${d.id}">`, { hint: "自動で付きます" })}
    ${F("ログインID", "login", `<input type="text" disabled value="${d.seiK && d.meiK ? esc(loginIdOf(d)) : "ふりがなを入力すると自動で決まります"}">`)}
    ${F("パスワード", "pw", `<input type="text" disabled value="${editingId ? "詳細画面の「再発行」から発行できます" : "登録時に初期パスワードを発行します"}">`, { full: true })}
  </div></section>
  `;
  body.scrollTop = scroll;
}

/* ───── 入力の反映 ───── */
function onFieldInput(e) {
  const t = e.target;
  if (!t.dataset.path) return;
  setPath(draft, t.dataset.path, t.type === "checkbox" ? t.checked : t.value);
  if (errors[t.dataset.path]) { // 直したらエラー表示を消す
    delete errors[t.dataset.path];
    const f = t.closest(".f"); f.classList.remove("err"); f.querySelector(".msg")?.remove();
  }
}
function onFieldChange(e) {
  const t = e.target;
  if (t.dataset.actionChange === "add-sib") {
    if (t.value) { draft.siblings.push(t.value); renderForm(); }
    return;
  }
  if (t.dataset.path) setPath(draft, t.dataset.path, t.type === "checkbox" ? t.checked : t.value);
  // 早朝保育を選んだら登園予定を開始時刻に、延長保育を選んだら降園予定を終了時刻に合わせる
  if (t.dataset.path === "early" && t.value) draft.arrive = t.value.slice(0, 5);
  if (t.dataset.path === "extended" && t.value) draft.leave = t.value.slice(-5);
  if (t.dataset.path === "status") {
    const left = t.value === "graduated" || t.value === "withdrawn";
    if (left && !draft.endDate) draft.endDate = t.value === "graduated" ? `${birthFYOf(draft.birth || todayISO()) + 7}-03-31` : todayISO();
    if (!left) draft.endDate = null;
  }
  if (t.dataset.rerender !== undefined) renderForm();
}
function addTag(list) {
  const input = document.querySelector(`[data-tag-input="${list}"]`);
  const v = input.value.trim();
  if (v && !draft[list].includes(v)) draft[list].push(v);
  renderForm();
  document.querySelector(`[data-tag-input="${list}"]`).focus();
}
function onKey(e) {
  if (e.key === "Escape" && !document.querySelector(".dialog-backdrop")) { e.preventDefault(); cancelEditor(); }
  if (e.key === "Enter" && !e.isComposing && e.target.dataset.tagInput) { e.preventDefault(); addTag(e.target.dataset.tagInput); }
}
function onAction(e) {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action, i = Number(b.dataset.i), d = draft;
  switch (a) {
    case "cancel": return cancelEditor();
    case "save": return saveEditor();
    case "set": setPath(d, b.dataset.path, b.dataset.val); delete errors[b.dataset.path]; break;
    case "toggle-allergy": d.allergies = d.allergies.includes(b.dataset.val) ? d.allergies.filter(x => x !== b.dataset.val) : [...d.allergies, b.dataset.val]; break;
    case "remove-allergy": d.allergies = d.allergies.filter(x => x !== b.dataset.val); break;
    case "add-tag": return addTag(b.dataset.list);
    case "remove-tag": d[b.dataset.list].splice(i, 1); break;
    case "remove-sib": d.siblings = d.siblings.filter(x => x !== b.dataset.id); break;
    case "add-guardian": d.guardians.push({ name: "", rel: d.guardians.some(g => g.rel === "父") ? "その他" : "父", tel: "", job: "" }); break;
    case "remove-guardian": d.guardians.splice(i, 1); break;
    case "add-emergency": d.emergency.push({ name: "", rel: "", tel: "" }); break;
    case "remove-emergency": d.emergency.splice(i, 1); break;
    case "up-emergency": [d.emergency[i - 1], d.emergency[i]] = [d.emergency[i], d.emergency[i - 1]]; break;
    case "copy-guardians": {
      const fromG = d.guardians.filter(g => g.name && g.tel).map(g => ({ name: g.name, rel: `${g.rel}・携帯`, tel: g.tel }));
      const others = d.emergency.filter(p => (p.name || p.tel) && !fromG.some(g => g.tel === p.tel));
      if (!fromG.length) { toast("先に保護者の氏名と電話番号を入力してください"); return; }
      d.emergency = [...fromG, ...others].slice(0, 5);
      break;
    }
    default: return;
  }
  renderForm();
}

/* ───── 入力チェック ───── */
function validate(d) {
  const e = {}, kana = /^[ぁ-んゔー\s　]+$/, tel = /^0\d{1,4}-?\d{1,4}-?\d{3,4}$/;
  const req = (p, msg) => { if (!String(getPath(d, p) ?? "").trim()) e[p] = msg; };
  req("sei", "姓を入力してください");
  req("mei", "名を入力してください");
  ["seiK", "meiK"].forEach(p => { if (!d[p].trim()) e[p] = "ふりがなを入力してください"; else if (!kana.test(d[p])) e[p] = "ひらがなで入力してください"; });
  if (!d.birth) e.birth = "生年月日を入力してください";
  else if (d.birth > todayISO()) e.birth = "未来の日付は入力できません";
  if (!d.gender) e.gender = "性別を選んでください";
  if (!d.entryDate) e.entryDate = "日付を入力してください";
  else if (d.birth && d.entryDate < d.birth) e.entryDate = "生年月日より前の日付になっています";
  if (d.status === "graduated" || d.status === "withdrawn") {
    if (!d.endDate) e.endDate = "日付を入力してください";
    else if (d.entryDate && d.endDate < d.entryDate) e.endDate = "入園日より前の日付になっています";
  }
  if (d.zip && !/^\d{3}-?\d{4}$/.test(d.zip)) e.zip = "7桁の郵便番号を入力してください（例：123-4567）";
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) e.email = "メールアドレスの形式が正しくありません";
  req("guardians.0.name", "主たる保護者の氏名を入力してください");
  req("guardians.0.tel", "主たる保護者の電話番号を入力してください");
  d.guardians.forEach((g, i) => { if (g.tel && !tel.test(g.tel.trim())) e[`guardians.${i}.tel`] = "電話番号の形式が正しくありません"; });
  req("emergency.0.name", "1番目の緊急連絡先を入力してください");
  req("emergency.0.tel", "1番目の緊急連絡先の電話番号を入力してください");
  d.emergency.forEach((p, i) => {
    if (i > 0 && (p.name || p.tel) && !(p.name && p.tel)) e[`emergency.${i}.${p.name ? "tel" : "name"}`] = "氏名と電話番号の両方を入力してください";
    if (p.tel && !tel.test(p.tel.trim())) e[`emergency.${i}.tel`] = "電話番号の形式が正しくありません";
  });
  return e;
}

function saveEditor() {
  errors = validate(draft);
  if (Object.keys(errors).length) {
    renderForm();
    const first = document.querySelector("#edBody .f.err");
    first?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  const d = draft, isNew = !editingId;
  // 文字列の前後の空白を除き、状況に合わない項目は空にする
  ["sei", "mei", "seiK", "meiK", "zip", "address", "school", "leaveReason", "pickup", "email"].forEach(p => (d[p] = (d[p] || "").trim()));
  d.guardians.forEach(g => Object.keys(g).forEach(p => (g[p] = g[p].trim())));
  d.emergency = d.emergency.map(p => ({ name: p.name.trim(), rel: p.rel.trim(), tel: p.tel.trim() })).filter(p => p.name || p.tel);
  if (d.status !== "graduated" && d.status !== "withdrawn") d.endDate = null;
  if (d.status !== "graduated") d.school = "";
  if (d.status !== "withdrawn") d.leaveReason = "";
  if (d.commute !== "園バス") d.busCourse = "";
  if (isNew) d.pwIssuedAt = todayISO();
  upsertRecord(d);
  const id = d.id;
  closeEditor();
  state.tab = "basic";
  state.sel = null;
  select(id);
  renderStatus();
  toast(isNew ? "登録しました" : "保存しました");
  if (isNew) showPasswordDialog(id, genPassword(), true);
}
