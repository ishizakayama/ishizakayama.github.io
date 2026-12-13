"use strict";
/* ───────── 設定：園の情報・アカウント・開所時間・クラス・グループ・職員 ─────────
   データは ../shared/org.js（ORG）。保存すると、ほかの画面にもすぐ反映される。 */

const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  school: ic('<path d="M3 10.5 12 4l9 6.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/>'),
  account: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  hours: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  classes: ic('<rect x="3" y="4" width="7" height="7" rx="2"/><rect x="14" y="4" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'),
  staff: ic('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.5c2.8 0 4.8 1.5 5.5 4.5"/>'),
  slots: ic('<path d="M4 6h16M4 12h16M4 18h10"/>'),
};
const PAGES = [["school", "園の情報"], ["account", "アカウント"], ["hours", "開所時間"], ["classes", "クラス・グループ"], ["staff", "職員"], ["slots", "保育時間帯・献立"]];
const clone = o => JSON.parse(JSON.stringify(o));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const minsOf = t => { const [h, m] = (t || "0:0").split(":").map(Number); return h * 60 + m; };
const spanText = (a, b) => { if (!a || !b || b <= a) return ""; const d = minsOf(b) - minsOf(a); return `${Math.floor(d / 60)}時間${d % 60 ? d % 60 + "分" : ""}`; };
const fyLabel = y => `${y}年度`;

let page = PAGES.some(p => p[0] === location.hash.slice(1)) ? location.hash.slice(1) : "school";
if (location.hash === "#menu") page = "slots";

/* 編集中の下書き（保存するまで ORG は変えない） */
const draft = {};
const schoolKeys = ["corp", "name", "kana", "type", "zip", "address", "tel", "fax", "email", "director", "cap", "saturday"];
function resetDrafts() {
  draft.school = Object.fromEntries(schoolKeys.map(k => [k, ORG.school[k]]));
  draft.sites = clone(ORG.sites);
  draft.account = clone(ORG.account);
  draft.hours = clone(ORG.school.hours);
  draft.saturday = ORG.school.saturday;
}
resetDrafts();
let ferrs = {};
const dirtyOf = p => p === "school" ? !same(draft.school, Object.fromEntries(schoolKeys.map(k => [k, ORG.school[k]]))) || !same(draft.sites, ORG.sites)
  : p === "account" ? !same(draft.account, ORG.account) : p === "hours" ? !same(draft.hours, ORG.school.hours) : false;

/* 保存したあと、各画面で使う一覧（クラス・園児・職員名簿）を作り直す */
function refreshDerived() {
  const list = ORG.classes.slice().sort((a, b) => a.age - b.age || ORG.classes.indexOf(a) - ORG.classes.indexOf(b)).map(c => ({ ...c, teacher: teacherText(c.id) || "未設定" }));
  CLASSES.length = 0; CLASSES.push(...list);
  for (const k of Object.keys(C)) delete C[k];
  list.forEach(c => (C[c.id] = c));
  rebuild();
  const staff = ORG.staff.filter(s => s.active).map(s => ({ id: s.id, name: s.name, kana: s.kana, role: s.role, emp: s.emp, perm: s.perm,
    cls: (assignOf(s)?.cls || []).find(c => C[c]) || "", ...(s.shift === "rot" ? { rot: s.rot || 0 } : { shift: ["day", "cook", "part"].includes(s.shift) ? s.shift : "day" }) }));
  TC_STAFF.length = 0; TC_STAFF.push(...staff);
  for (const k of Object.keys(TS)) delete TS[k];
  staff.forEach(s => (TS[s.id] = s));
}

/* ───────── 左のメニュー ───────── */
function renderNav() {
  $("#snav").innerHTML = PAGES.map(([k, l]) => {
    const col = { school: "#0A84FF", account: "#8E8E93", hours: "#FF9500", classes: "#34C759", staff: "#5E5CE6", slots: "#FF2D55" }[k];
    return `<a href="#${k}" data-p="${k}" class="${k === page ? "on" : ""}"><i style="background:${col}">${I[k]}</i>${l}</a>`;
  }).join("");
  $("#snav .on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
addEventListener("hashchange", () => {
  const h = location.hash.slice(1);
  if (h === "menu") { page = "slots"; show(); setTimeout(() => $("#menu")?.scrollIntoView(), 0); return; }
  if (PAGES.some(p => p[0] === h)) { page = h; ferrs = {}; show(); scrollTo(0, 0); }
});
function show() {
  renderNav();
  document.title = `${PAGES.find(p => p[0] === page)[1]} | 設定 | にじいろノート`;
  $('.pg[data-pg="slots"]').hidden = page !== "slots";
  const dyn = $("#dyn");
  dyn.hidden = page === "slots";
  if (page === "school") dyn.innerHTML = schoolHTML();
  if (page === "account") dyn.innerHTML = accountHTML();
  if (page === "hours") dyn.innerHTML = hoursHTML();
  if (page === "classes") dyn.innerHTML = classesHTML();
  if (page === "staff") dyn.innerHTML = staffHTML();
  updateSaveBar();
}
function updateSaveBar() {
  const st = $("#dyn .sec-save"); if (!st) return;
  const d = dirtyOf(page);
  st.querySelector(".status").textContent = d ? "保存していない変更があります" : "";
  st.querySelector("[data-save]").disabled = !d;
}

/* 入力欄の部品 */
const fld = (path, label, val, { type = "text", full, req, ph = "", hint = "", opts, ro, max } = {}) => {
  const e = ferrs[path];
  const input = opts
    ? `<select class="inp ${e ? "bad" : ""}" data-path="${path}">${opts.map(o => `<option ${o === val ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
    : `<input class="inp ${e ? "bad" : ""}" data-path="${path}" type="${type}" value="${esc(val ?? "")}" placeholder="${esc(ph)}" ${ro ? "readonly" : ""} ${max ? `maxlength="${max}"` : ""}>`;
  return `<label class="fld ${full ? "full" : ""}"><span>${label}${req ? "<em>＊</em>" : ""}</span>${input}${e ? `<div class="err">${e}</div>` : hint ? `<div class="hint">${hint}</div>` : ""}</label>`;
};
const saveBar = () => `<div class="sec-save"><span class="status"></span><button class="btn" data-cancel>元に戻す</button><button class="btn primary" data-save disabled>保存</button></div>`;
const switchHTML = (path, on) => `<label class="switch"><input type="checkbox" data-path="${path}" ${on ? "checked" : ""}><span></span></label>`;

/* ───────── 園の情報 ───────── */
function schoolHTML() {
  const s = draft.school;
  return `<section class="pg">
    <div class="pg-head"><h1>園の情報</h1><p class="lead">園の名前は、ホーム・お便り・印刷物・打刻の画面などに表示されます。</p></div>
    <h2>基本情報</h2>
    <div class="group fgrid">
      ${fld("school.corp", "法人名", s.corp, { full: true, ph: "例：社会福祉法人 〇〇会" })}
      ${fld("school.name", "園の名前", s.name, { req: true, ph: "例：〇〇こども園" })}
      ${fld("school.kana", "ふりがな", s.kana, { ph: "例：〇〇こどもえん" })}
      ${fld("school.type", "園の種別", s.type, { opts: SCHOOL_TYPES })}
      ${fld("school.cap", "利用定員", s.cap, { type: "number", hint: "全体の定員（名）" })}
      ${fld("school.director", "園長名", s.director, { ph: "例：佐藤 和子" })}
      ${fld("school.zip", "郵便番号", s.zip, { ph: "例：180-0001", max: 8 })}
      ${fld("school.address", "住所", s.address, { full: true, ph: "例：〇〇県〇〇市〇〇町1-2-3" })}
      ${fld("school.tel", "電話番号", s.tel, { type: "tel", req: true, ph: "例：0422-00-1234" })}
      ${fld("school.fax", "FAX", s.fax, { type: "tel", ph: "例：0422-00-1235" })}
      ${fld("school.email", "メールアドレス", s.email, { type: "email", full: true, ph: "例：info@example.jp" })}
    </div>
    <h2>保育の実施</h2>
    <div class="group">
      <div class="sw-row"><div><b>土曜保育</b><small>オフにすると、土曜日は休園として扱います（打刻・勤務表・デイリーボード）。</small></div>${switchHTML("school.saturday", s.saturday)}</div>
    </div>
    <p class="note">土曜日の開所時間は「開所時間」で設定します。</p>
    <h2>法人内の園（所属園）</h2>
    <div class="group">
      ${draft.sites.map((x, i) => `<div class="lrow"><span class="dot" style="background:${i ? "#8E8E93" : "#0A84FF"}">${I.school.replace("<svg", '<svg width="18" height="18"')}</span>
        <div class="main">${x.id === "main" ? `<b>${esc(s.name || "（園の名前）")}</b><small>この園（名前は上の「園の名前」）</small>` : `<input class="inp" data-site="${i}" value="${esc(x.name)}" placeholder="園の名前">${ferrs["site." + i] ? `<div class="err" style="font-size:12.5px;color:#D70015;font-weight:600;margin-top:4px">${ferrs["site." + i]}</div>` : ""}`}</div>
        <div class="meta"><span class="pill">${ORG.staff.filter(st => st.active && st.site === x.id).length}名</span>${x.id === "main" ? "" : `<button class="btn small text-red" data-delsite="${i}">削除</button>`}</div></div>`).join("")}
      <div class="group-foot"><button class="btn small add" data-addsite>＋ 園を追加</button></div>
    </div>
    <p class="note">ここに登録した園が、職員の「所属園」で選べるようになります。</p>
    ${saveBar()}
  </section>`;
}
function validateSchool() {
  const e = {}, s = draft.school;
  if (!s.name?.trim()) e["school.name"] = "園の名前を入力してください";
  if (!s.tel?.trim()) e["school.tel"] = "電話番号を入力してください";
  else if (!/^[0-9０-９\-－()（） ]{10,15}$/.test(s.tel.trim())) e["school.tel"] = "電話番号の形を確認してください（例：0422-00-1234）";
  if (s.fax && !/^[0-9\-()（） ]{10,15}$/.test(s.fax.trim())) e["school.fax"] = "FAXの番号の形を確認してください";
  if (s.zip && !/^\d{3}-?\d{4}$/.test(s.zip.trim())) e["school.zip"] = "郵便番号は 123-4567 の形で入力してください";
  if (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email.trim())) e["school.email"] = "メールアドレスの形を確認してください";
  if (s.cap !== "" && s.cap != null && !(+s.cap >= 0)) e["school.cap"] = "0以上の数を入力してください";
  draft.sites.forEach((x, i) => { if (x.id !== "main" && !x.name.trim()) e["site." + i] = "園の名前を入力してください"; });
  return e;
}

/* ───────── アカウント ───────── */
function accountHTML() {
  const a = draft.account;
  return `<section class="pg">
    <div class="pg-head"><h1>アカウント</h1><p class="lead">この園のアプリを管理する、管理者のアカウントです。</p></div>
    <h2>園のアカウント</h2>
    <div class="group fgrid">
      ${fld("account.schoolId", "園ID", a.schoolId, { ro: true, hint: "サポートへの問い合わせのときに使います" })}
      ${fld("account.plan", "ご利用プラン", a.plan, { ro: true })}
    </div>
    <h2>管理者</h2>
    <div class="group fgrid">
      ${fld("account.adminName", "管理者の氏名", a.adminName, { req: true })}
      ${fld("account.tel", "連絡先の電話番号", a.tel, { type: "tel" })}
      ${fld("account.email", "ログイン用メールアドレス", a.email, { type: "email", req: true, full: true, hint: "お知らせや、パスワードの再設定のメールが届きます" })}
    </div>
    <h2>ログイン</h2>
    <div class="group">
      <div class="sw-row"><div><b>パスワード</b><small>本番では、ログイン用メールアドレスに届くメールから変更します。</small></div><button class="btn small" data-pw>変更する</button></div>
      <div class="sw-row"><div><b>職員のログイン</b><small>職員は、職員ごとのメールアドレスでログインします。できることは「職員」の権限で決まります。</small></div><a class="btn small" href="#staff">職員を見る</a></div>
    </div>
    ${saveBar()}
  </section>`;
}
function validateAccount() {
  const e = {}, a = draft.account;
  if (!a.adminName?.trim()) e["account.adminName"] = "氏名を入力してください";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((a.email || "").trim())) e["account.email"] = "メールアドレスの形を確認してください";
  return e;
}

/* ───────── 開所時間 ───────── */
const HOUR_ROWS = [
  ["weekday", "平日", "月曜〜金曜", "open", "close"],
  ["saturday", "土曜日", "", "open", "close"],
  ["standard", "保育標準時間", "2号・3号（11時間）", "start", "end"],
  ["short", "保育短時間", "2号・3号（8時間）", "start", "end"],
  ["edu", "教育時間", "1号", "start", "end"],
];
function hoursHTML() {
  const h = draft.hours, sat = ORG.school.saturday;
  const row = ([k, label, sub, a, b]) => {
    const off = k === "saturday" && !sat, e = ferrs["hours." + k];
    return `<div class="hrow ${off ? "off" : ""}"><b>${label}${sub || off ? `<small>${off ? "土曜保育なし（「園の情報」で変更）" : sub}</small>` : ""}</b>
      <div class="inline"><input class="inp ${e ? "bad" : ""}" type="time" data-path="hours.${k}.${a}" value="${h[k][a]}" ${off ? "disabled" : ""}><span>〜</span><input class="inp ${e ? "bad" : ""}" type="time" data-path="hours.${k}.${b}" value="${h[k][b]}" ${off ? "disabled" : ""}></div>
      <span class="len">${off ? "" : spanText(h[k][a], h[k][b])}</span>${e ? `<div class="err" style="grid-column:1/-1;font-size:12.5px;color:#D70015;font-weight:600">${e}</div>` : ""}</div>`;
  };
  return `<section class="pg">
    <div class="pg-head"><h1>開所時間</h1><p class="lead">園を開けている時間と、認定ごとの保育の時間です。</p></div>
    <h2>開所時間</h2>
    <div class="group">${HOUR_ROWS.slice(0, 2).map(row).join("")}</div>
    <h2>認定ごとの時間</h2>
    <div class="group">${HOUR_ROWS.slice(2).map(row).join("")}</div>
    <p class="note">この時間をこえて降園した園児は、登降園管理で「延長」（1号は「預かり」）として数えます。<br>早朝保育・延長保育の利用の時間帯は「<a href="#slots">保育時間帯・献立</a>」で登録します。</p>
    ${saveBar()}
  </section>`;
}
function validateHours() {
  const e = {}, h = draft.hours;
  for (const [k, label, , a, b] of HOUR_ROWS) {
    if (k === "saturday" && !ORG.school.saturday) continue;
    if (!h[k][a] || !h[k][b]) e["hours." + k] = "時刻を入力してください";
    else if (h[k][b] <= h[k][a]) e["hours." + k] = "終わりは始まりより後の時刻にしてください";
    else if (k !== "weekday" && k !== "saturday" && (h[k][a] < h.weekday.open || h[k][b] > h.weekday.close)) e["hours." + k] = `平日の開所時間（${hmText(h.weekday.open)}〜${hmText(h.weekday.close)}）の中にしてください`;
  }
  return e;
}

/* 入力・保存（園の情報・アカウント・開所時間） */
const dyn = $("#dyn");
dyn.addEventListener("input", e => {
  const t = e.target;
  if (t.dataset.site != null) { draft.sites[+t.dataset.site].name = t.value; delete ferrs["site." + t.dataset.site]; t.classList.remove("bad"); updateSaveBar(); return; }
  const p = t.dataset.path; if (!p) return;
  const [sec, k, k2] = p.split(".");
  const v = t.type === "checkbox" ? t.checked : t.type === "number" ? (t.value === "" ? "" : +t.value) : t.value;
  if (sec === "hours") { draft.hours[k][k2] = v; delete ferrs["hours." + k]; const r = t.closest(".hrow"); r.querySelector(".len").textContent = spanText(draft.hours[k][HOUR_ROWS.find(x => x[0] === k)[3]], draft.hours[k][HOUR_ROWS.find(x => x[0] === k)[4]]); }
  else { draft[sec][k] = v; delete ferrs[p]; }
  t.classList.remove("bad"); t.closest(".fld")?.querySelector(".err")?.remove();
  if (p === "school.name") { const b = dyn.querySelector(".lrow .main b"); if (b) b.textContent = v || "（園の名前）"; }
  updateSaveBar();
});
dyn.addEventListener("change", e => {
  const t = e.target; if (!t.matches("select[data-path], input[type=checkbox][data-path]")) return;
  const [sec, k] = t.dataset.path.split(".");
  draft[sec][k] = t.type === "checkbox" ? t.checked : t.value; updateSaveBar();
});
dyn.addEventListener("click", e => {
  if (e.target.closest("[data-addsite]")) { draft.sites.push({ id: "site" + Date.now().toString(36), name: "" }); show(); dyn.querySelector(`[data-site="${draft.sites.length - 1}"]`)?.focus(); return; }
  const ds = e.target.closest("[data-delsite]");
  if (ds) {
    const x = draft.sites[+ds.dataset.delsite], n = ORG.staff.filter(s => s.site === x.id).length;
    if (n) return dialog({ title: "この園は削除できません", html: `<p>${esc(x.name)}に所属している職員が${n}名います。先に職員の所属園を変えてください。</p>`, buttons: [{ label: "OK", cls: "primary" }] });
    draft.sites.splice(+ds.dataset.delsite, 1); ferrs = {}; show(); return;
  }
  if (e.target.closest("[data-pw]")) return dialog({ title: "パスワードの変更", html: "<p>試作版では、パスワードの変更はできません。本番では、ログイン用メールアドレスに変更のためのメールを送ります。</p>", buttons: [{ label: "OK", cls: "primary" }] });
  if (e.target.closest("[data-cancel]")) { resetDrafts(); ferrs = {}; show(); toast("元に戻しました"); return; }
  if (e.target.closest("[data-save]")) {
    ferrs = page === "school" ? validateSchool() : page === "account" ? validateAccount() : validateHours();
    if (Object.keys(ferrs).length) { show(); toast("入力内容を確認してください"); dyn.querySelector(".bad")?.scrollIntoView({ block: "center" }); return; }
    if (page === "school") { Object.assign(ORG.school, clone(draft.school)); ORG.school.zip = (ORG.school.zip || "").replace(/^(\d{3})(\d{4})$/, "$1-$2"); ORG.sites = clone(draft.sites); }
    if (page === "account") ORG.account = clone(draft.account);
    if (page === "hours") ORG.school.hours = clone(draft.hours);
    saveOrg(); resetDrafts(); show(); toast("保存しました");
  }
});

/* ───────── 編集シート（クラス・グループ・職員） ───────── */
function sheet({ title, body, onSave, saveLabel = "保存" }) {
  const el = document.createElement("div");
  el.className = "sheet-bg";
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-top"><button class="btn" data-x>キャンセル</button><h3>${title}</h3><button class="btn primary" data-ok>${saveLabel}</button></div><div class="sheet-body"></div></div>`;
  document.body.appendChild(el);
  document.body.style.overflow = "hidden";
  const close = () => { el.remove(); document.body.style.overflow = ""; };
  const draw = () => { const b = el.querySelector(".sheet-body"), st = b.scrollTop; b.innerHTML = body(); b.scrollTop = st; };
  draw();
  el.querySelector("[data-x]").onclick = close;
  el.querySelector("[data-ok]").onclick = () => { if (onSave(close) !== false) {} };
  el.addEventListener("keydown", e => { if (e.key === "Escape" && !document.querySelector(".dialog-backdrop")) close(); });
  return { el, draw, close, body: () => el.querySelector(".sheet-body") };
}
const colorsHTML = cur => `<div class="colors">${CLASS_COLORS.map(c => `<button type="button" data-color="${c}" class="${c === cur ? "on" : ""}" style="background:${c}" aria-label="色"></button>`).join("")}</div>`;
const enrolledIn = id => KIDS.filter(k => k.status === "enrolled" && k.cls === id).length;

/* ───────── クラス・グループ ───────── */
function classesHTML() {
  const fy = fyNow();
  const byAge = a => ORG.classes.filter(c => c.age === a);
  return `<section class="pg">
    <div class="pg-head"><h1>クラス・グループ</h1><p class="lead">${fyLabel(fy)}のクラスです。園児は、生年月日から年齢のクラスに自動で入ります（同じ年齢に2クラス以上あるときは、園児台帳でクラスを選びます）。</p></div>
    <h2>クラス</h2>
    <div class="group">
      ${[0, 1, 2, 3, 4, 5].map(a => `<div class="age-head"><b>${ageLabel(a)}</b><button class="add" data-addcls="${a}">＋ ${ageLabel(a)}のクラスを追加</button></div>
        ${byAge(a).map(c => {
          const n = enrolledIn(c.id), t = staffOfClass(c.id);
          return `<div class="lrow click" data-cls="${c.id}"><span class="dot" style="background:${c.color}">${esc(c.name[0])}</span>
            <div class="main"><b>${esc(c.name)}</b><small>${t.length ? t.map(s => `${esc(s.name)}（${assignOf(s).pos}）`).join("・") : "担任：未設定"}${c.room ? `　${esc(c.room)}` : ""}</small></div>
            <div class="meta"><span class="pill ${c.cap && n > c.cap ? "red" : "green"}">${n}${c.cap ? ` / ${c.cap}` : ""}名</span><span class="chev">›</span></div></div>`;
        }).join("") || `<div class="lrow"><div class="main"><small>クラスがありません（${ageLabel(a)}の園児は、近い年齢のクラスに入ります）</small></div></div>`}`).join("")}
    </div>
    <p class="note">担任は「<a href="#staff">職員</a>」の画面で、職員ごとに年度の担当クラスを設定します。</p>
    <h2>グループ</h2>
    <div class="group">
      ${ORG.groups.map(g => {
        const m = groupMembers(g, KIDS);
        return `<div class="lrow click" data-grp="${g.id}"><span class="dot" style="background:${g.color}">${esc(g.name[0])}</span>
          <div class="main"><b>${esc(g.name)}</b><small>${[g.classes.map(c => C[c]?.name).filter(Boolean).join("・"), g.kids.length ? `園児${g.kids.length}名を個別に選択` : "", g.note].filter(Boolean).map(esc).join("　")}</small></div>
          <div class="meta"><span class="pill blue">${m.length}名</span><span class="chev">›</span></div></div>`;
      }).join("") || `<div class="empty2">グループはまだありません</div>`}
      <div class="group-foot"><button class="btn small add" data-addgrp>＋ グループを追加</button></div>
    </div>
    <p class="note">グループは、乳児・幼児、たてわり（異年齢）、課外活動など、クラスとは別のまとまりです。お便りの送り先などで使えるようにしていきます。</p>
  </section>`;
}
function editClass(id, age) {
  const isNew = !id, orig = ORG.classes.find(c => c.id === id);
  const d = orig ? clone(orig) : { id: "c" + Date.now().toString(36), name: "", kana: "", age, color: CLASS_COLORS[age] || CLASS_COLORS[6], cap: "", room: "" };
  let e = {};
  const sh = sheet({
    title: isNew ? `${ageLabel(age)}のクラスを追加` : "クラスを編集",
    body: () => {
      const t = isNew ? [] : staffOfClass(d.id), n = isNew ? 0 : enrolledIn(d.id);
      return `<h2>クラス</h2><div class="group fgrid">
        <label class="fld"><span>クラス名<em>＊</em></span><input class="inp ${e.name ? "bad" : ""}" data-k="name" value="${esc(d.name)}" placeholder="例：ひよこ組" maxlength="20">${e.name ? `<div class="err">${e.name}</div>` : ""}</label>
        <label class="fld"><span>ふりがな</span><input class="inp" data-k="kana" value="${esc(d.kana || "")}" placeholder="例：ひよこぐみ"></label>
        <label class="fld"><span>年齢</span><select class="inp" data-k="age">${[0, 1, 2, 3, 4, 5].map(a => `<option value="${a}" ${a === d.age ? "selected" : ""}>${ageLabel(a)}</option>`).join("")}</select></label>
        <label class="fld"><span>定員</span><input class="inp ${e.cap ? "bad" : ""}" type="number" min="0" data-k="cap" value="${d.cap ?? ""}" placeholder="例：18">${e.cap ? `<div class="err">${e.cap}</div>` : ""}</label>
        <label class="fld full"><span>保育室</span><input class="inp" data-k="room" value="${esc(d.room || "")}" placeholder="例：2歳児室"></label>
        <div class="fld full"><span>クラスの色</span>${colorsHTML(d.color)}</div></div>
        ${isNew ? "" : `<h2>${fyLabel(fyNow())}の様子</h2><div class="group">
          <div class="lrow"><div class="main"><b>在籍している園児</b><small>園児台帳から</small></div><div class="meta"><span class="pill green">${n}名</span></div></div>
          <div class="lrow"><div class="main"><b>担当の職員</b><small>${t.length ? t.map(s => `${esc(s.name)}（${assignOf(s).pos}）`).join("・") : "未設定"}</small></div><div class="meta"><a class="btn small" href="#staff" data-close>職員で変更</a></div></div></div>
          <div class="danger-zone"><button class="btn text-red" data-delcls>このクラスを削除</button></div>`}`;
    },
    onSave: close => {
      e = {};
      if (!d.name.trim()) e.name = "クラス名を入力してください";
      else if (ORG.classes.some(c => c.id !== d.id && c.name === d.name.trim())) e.name = "同じ名前のクラスがあります";
      if (d.cap !== "" && !(+d.cap >= 0)) e.cap = "0以上の数を入力してください";
      if (Object.keys(e).length) { sh.draw(); return false; }
      d.name = d.name.trim(); d.cap = d.cap === "" ? "" : +d.cap;
      // 名前を変えたとき、過去の年度の履歴には前の名前を残す
      if (!isNew && orig.name !== d.name) ORG.staff.forEach(s => s.assign?.forEach(a => { if (a.fy < fyNow() && a.cls.includes(d.id)) a.names = a.cls.map((id, i) => a.names?.[i] || C[id]?.name || ""); }));
      if (isNew) ORG.classes.push(d); else Object.assign(orig, d);
      saveOrg(); refreshDerived(); close(); show(); toast(isNew ? "クラスを追加しました" : "保存しました");
    },
  });
  sh.el.addEventListener("input", ev => { const k = ev.target.dataset.k; if (!k) return; d[k] = k === "age" ? +ev.target.value : ev.target.value; if (e[k]) { delete e[k]; ev.target.classList.remove("bad"); ev.target.parentNode.querySelector(".err")?.remove(); } });
  sh.el.addEventListener("click", ev => {
    const c = ev.target.closest("[data-color]"); if (c) { d.color = c.dataset.color; sh.draw(); return; }
    if (ev.target.closest("[data-close]")) sh.close();
    if (ev.target.closest("[data-delcls]")) {
      const n = enrolledIn(d.id), t = staffOfClass(d.id).length;
      if (ORG.classes.length <= 1) return dialog({ title: "削除できません", html: "<p>クラスは1つ以上必要です。</p>", buttons: [{ label: "OK", cls: "primary" }] });
      dialog({ title: `${esc(orig.name)}を削除しますか？`, html: `<p>${n ? `在籍している園児${n}名は、同じ年齢か近い年齢のクラスに移ります。` : ""}${t ? `今年度の担当になっている職員${t}名の担当も外れます。` : ""}過去の年度の担当の履歴には、クラス名が残ります。</p>`,
        buttons: [{ label: "キャンセル" }, { label: "削除する", cls: "danger", onClick: () => {
          ORG.staff.forEach(s => s.assign?.forEach(a => { if (a.cls.includes(d.id)) { a.names = a.cls.map(id => C[id]?.name || ""); if (a.fy === fyNow()) { const i = a.cls.indexOf(d.id); a.cls.splice(i, 1); a.names.splice(i, 1); } } }));
          ORG.groups.forEach(g => (g.classes = g.classes.filter(x => x !== d.id)));
          ORG.classes = ORG.classes.filter(c => c.id !== d.id);
          RECORDS.forEach(r => { if (r.clsOverride === d.id) r.clsOverride = ""; }); persist();
          saveOrg(); refreshDerived(); sh.close(); show(); toast("クラスを削除しました");
        } }] });
    }
  });
  if (isNew) setTimeout(() => sh.el.querySelector('[data-k="name"]')?.focus(), 50);
}
function editGroup(id) {
  const isNew = !id, orig = ORG.groups.find(g => g.id === id);
  const d = orig ? clone(orig) : { id: "G" + Date.now().toString(36), name: "", color: CLASS_COLORS[6], classes: [], kids: [], note: "" };
  let e = {};
  const enrolled = KIDS.filter(k => k.status === "enrolled");
  const sh = sheet({
    title: isNew ? "グループを追加" : "グループを編集",
    body: () => `<h2>グループ</h2><div class="group fgrid">
        <label class="fld"><span>グループ名<em>＊</em></span><input class="inp ${e.name ? "bad" : ""}" data-gk="name" value="${esc(d.name)}" placeholder="例：たてわり そらグループ" maxlength="24">${e.name ? `<div class="err">${e.name}</div>` : ""}</label>
        <label class="fld"><span>メモ</span><input class="inp" data-gk="note" value="${esc(d.note || "")}" placeholder="例：異年齢の活動"></label>
        <div class="fld full"><span>色</span>${colorsHTML(d.color)}</div></div>
      <h2>クラスごと入れる</h2><div class="group"><div class="fld" style="border:0"><div class="checks">${CLASSES.map(c => `<label><input type="checkbox" data-gcls="${c.id}" ${d.classes.includes(c.id) ? "checked" : ""}>${esc(c.name)}</label>`).join("")}</div><div class="hint">選んだクラスの園児は、進級・入園しても自動でこのグループに入ります。</div></div></div>
      <h2>園児を1人ずつ選ぶ（${d.kids.length}名）</h2><div class="group kid-pick">${CLASSES.map(c => {
        const ks = enrolled.filter(k => k.cls === c.id); if (!ks.length) return "";
        const inCls = d.classes.includes(c.id);
        return `<div class="kp-cls"><span class="ctag" style="background:${c.color}">${esc(c.name)}</span>${inCls ? "クラスごと入っています" : ""}</div>
          <div class="checks">${ks.map(k => `<label style="${inCls ? "opacity:.5" : ""}"><input type="checkbox" data-gkid="${k.id}" ${inCls || d.kids.includes(k.id) ? "checked" : ""} ${inCls ? "disabled" : ""}>${esc(k.name)}</label>`).join("")}</div>`;
      }).join("")}</div>
      <p class="note">合計 ${groupMembers(d, KIDS).length}名</p>
      ${isNew ? "" : `<div class="danger-zone"><button class="btn text-red" data-delgrp>このグループを削除</button></div>`}`,
    onSave: close => {
      e = {};
      if (!d.name.trim()) e.name = "グループ名を入力してください";
      if (Object.keys(e).length) { sh.draw(); return false; }
      d.name = d.name.trim();
      d.kids = d.kids.filter(id => !d.classes.includes(K[id]?.cls));
      if (isNew) ORG.groups.push(d); else Object.assign(orig, d);
      saveOrg(); close(); show(); toast(isNew ? "グループを追加しました" : "保存しました");
    },
  });
  sh.el.addEventListener("input", ev => { const k = ev.target.dataset.gk; if (k) { d[k] = ev.target.value; if (e[k]) { delete e[k]; ev.target.classList.remove("bad"); ev.target.parentNode.querySelector(".err")?.remove(); } } });
  sh.el.addEventListener("change", ev => {
    const c = ev.target.dataset.gcls, k = ev.target.dataset.gkid;
    if (c) { d.classes = ev.target.checked ? [...d.classes, c] : d.classes.filter(x => x !== c); sh.draw(); }
    if (k) { d.kids = ev.target.checked ? [...d.kids, k] : d.kids.filter(x => x !== k); sh.draw(); }
  });
  sh.el.addEventListener("click", ev => {
    const c = ev.target.closest("[data-color]"); if (c) { d.color = c.dataset.color; sh.draw(); return; }
    if (ev.target.closest("[data-delgrp]")) dialog({ title: `${esc(orig.name)}を削除しますか？`, html: "<p>園児の登録はそのまま残ります。</p>",
      buttons: [{ label: "キャンセル" }, { label: "削除する", cls: "danger", onClick: () => { ORG.groups = ORG.groups.filter(g => g.id !== d.id); saveOrg(); sh.close(); show(); toast("グループを削除しました"); } }] });
  });
  if (isNew) setTimeout(() => sh.el.querySelector('[data-gk="name"]')?.focus(), 50);
}

/* ───────── 職員 ───────── */
const sf = { q: "", st: "active", site: "", perm: "" };
const roleRank = r => { const i = STAFF_ROLES.indexOf(r); return i < 0 ? 99 : i; };
const clsNames = a => (a?.cls || []).map((id, i) => (a.fy < fyNow() && a.names?.[i]) || C[id]?.name || a.names?.[i] || "削除したクラス");
function staffHTML() {
  const fy = fyNow(), q = sf.q.trim().replace(/\s/g, "");
  const list = ORG.staff
    .filter(s => (sf.st === "all" || (sf.st === "active") === s.active) && (!sf.site || s.site === sf.site) && (!sf.perm || s.perm === sf.perm)
      && (!q || (s.name + s.kana + s.id + s.role).replace(/\s/g, "").includes(q)))
    .sort((a, b) => roleRank(a.role) - roleRank(b.role) || a.id.localeCompare(b.id));
  const nAct = ORG.staff.filter(s => s.active).length, nOff = ORG.staff.length - nAct;
  return `<section class="pg">
    <div class="pg-head"><h1>職員</h1><span class="spacer"></span><button class="btn primary" data-addstaff>＋ 職員を登録</button>
      <p class="lead">職員の登録、権限・担当クラス・所属園の設定と、出退勤用のICカードの登録をします。</p></div>
    <div class="toolbar">
      <input class="inp search" type="search" data-sf="q" value="${esc(sf.q)}" placeholder="名前・ふりがな・職員IDで探す">
      <div class="seg">${[["active", `在職 ${nAct}`], ["retired", `退職 ${nOff}`], ["all", "すべて"]].map(([k, l]) => `<button data-sst="${k}" class="${sf.st === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <select class="inp" data-sf="perm"><option value="">すべての権限</option>${Object.entries(PERMS).map(([k, p]) => `<option value="${k}" ${sf.perm === k ? "selected" : ""}>${p.label}</option>`).join("")}</select>
      ${ORG.sites.length > 1 ? `<select class="inp" data-sf="site"><option value="">すべての園</option>${ORG.sites.map(x => `<option value="${x.id}" ${sf.site === x.id ? "selected" : ""}>${esc(siteName(x.id))}</option>`).join("")}</select>` : ""}
    </div>
    <div class="group">
      ${list.map(s => {
        const a = assignOf(s, fy), p = PERMS[s.perm] || PERMS.view, card = cardOf(s.id);
        return `<div class="lrow click" data-staff="${s.id}"><span class="dot" style="background:${s.active ? "#5E5CE6" : "#AEAEB2"}">${esc(s.name.split(" ")[1]?.[0] || s.name[0])}</span>
          <div class="main"><b>${esc(s.name)}${s.active ? "" : "（退職）"}</b><small>${esc(s.role)}${a?.cls.length ? `・${clsNames(a).map(esc).join("・")}（${a.pos}）` : ""}${s.emp !== "常勤" ? `・${esc(s.emp)}` : ""}${s.site !== "main" ? `・${esc(siteName(s.site))}` : ""}</small></div>
          <div class="meta"><span class="pill ${p.color}">${p.label}</span><span class="pill hide-sm ${card ? "green" : ""}">${card ? "ICカード登録済み" : "ICカード未登録"}</span><span class="chev">›</span></div></div>`;
      }).join("") || `<div class="empty2">該当する職員はいません</div>`}
    </div>
    <h2>権限でできること</h2>
    <div class="group"><table class="perm-table">${Object.values(PERMS).map(p => `<tr><td><span class="pill ${p.color}">${p.label}</span></td><td>${p.desc}</td></tr>`).join("")}</table></div>
    <p class="note">試作版ではログインがないため、権限による画面の制限はまだ働きません。本番でログインを作るときに、この権限で使える画面を分けます。</p>
  </section>`;
}
dyn.addEventListener("input", e => { if (e.target.dataset.sf === "q") { sf.q = e.target.value; const pos = e.target.selectionStart; show(); const i = dyn.querySelector('[data-sf="q"]'); i.focus(); i.setSelectionRange(pos, pos); } });
dyn.addEventListener("change", e => { const k = e.target.dataset.sf; if (k && k !== "q") { sf[k] = e.target.value; show(); } });
dyn.addEventListener("click", e => {
  const st = e.target.closest("[data-sst]"); if (st) { sf.st = st.dataset.sst; show(); return; }
  if (e.target.closest("[data-addstaff]")) return editStaff(null);
  const r = e.target.closest("[data-staff]"); if (r) return editStaff(r.dataset.staff);
  const c = e.target.closest("[data-cls]"); if (c) return editClass(c.dataset.cls);
  const ac = e.target.closest("[data-addcls]"); if (ac) return editClass(null, +ac.dataset.addcls);
  const g = e.target.closest("[data-grp]"); if (g) return editGroup(g.dataset.grp);
  if (e.target.closest("[data-addgrp]")) return editGroup(null);
});

function nextStaffId() { const n = Math.max(0, ...ORG.staff.map(s => parseInt(s.id.slice(1), 10) || 0)) + 1; return "S" + String(n).padStart(3, "0"); }
function editStaff(id) {
  const fy = fyNow(), isNew = !id, orig = ORG.staff.find(s => s.id === id);
  const d = orig ? clone(orig) : { id: nextStaffId(), name: "", kana: "", role: "保育教諭", emp: "常勤", perm: "staff", site: "main", active: true, shift: "rot", rot: ORG.staff.length % 3, hired: todayISO(), email: "", quals: [], assign: [], note: "", retired: "" };
  if (!assignOf(d, fy)) d.assign.push({ fy, cls: [], pos: "担任" });
  let e = {}, card = isNew ? "" : cardOf(d.id), waiting = false, cardErr = "";
  const cur = () => assignOf(d, fy);
  const hiredFY = () => (d.hired ? fyOf(d.hired) : fy - 10);
  const sh = sheet({
    title: isNew ? "職員を登録" : "職員の情報",
    saveLabel: isNew ? "登録" : "保存",
    body: () => {
      const a = cur(), past = d.assign.filter(x => x.fy !== fy).sort((x, y) => y.fy - x.fy);
      const free = []; for (let y = fy - 1; y >= Math.min(hiredFY(), fy - 1) && y >= fy - 30; y--) if (!d.assign.some(x => x.fy === y)) free.push(y);
      return `<h2>基本情報</h2><div class="group fgrid">
        <label class="fld"><span>氏名<em>＊</em></span><input class="inp ${e.name ? "bad" : ""}" data-sk="name" value="${esc(d.name)}" placeholder="例：山田 花子（姓と名の間にスペース）">${e.name ? `<div class="err">${e.name}</div>` : ""}</label>
        <label class="fld"><span>ふりがな</span><input class="inp" data-sk="kana" value="${esc(d.kana)}" placeholder="例：やまだ はなこ"></label>
        <label class="fld"><span>職員ID</span><input class="inp" value="${d.id}" readonly><div class="hint">打刻で職員と見分けるための番号（S から始まります）</div></label>
        <label class="fld"><span>役職</span><select class="inp" data-sk="role">${STAFF_ROLES.map(r => `<option ${r === d.role ? "selected" : ""}>${r}</option>`).join("")}</select></label>
        <label class="fld"><span>雇用形態</span><select class="inp" data-sk="emp">${EMP_TYPES.map(r => `<option ${r === d.emp ? "selected" : ""}>${r}</option>`).join("")}</select></label>
        <label class="fld"><span>所属園</span><select class="inp" data-sk="site">${ORG.sites.map(x => `<option value="${x.id}" ${x.id === d.site ? "selected" : ""}>${esc(siteName(x.id))}</option>`).join("")}</select></label>
        <label class="fld"><span>入職日</span><input class="inp" type="date" data-sk="hired" value="${d.hired || ""}"></label>
        <label class="fld"><span>ふだんの勤務</span><select class="inp" data-sk="shift">${Object.entries(SHIFT_KEYS).map(([k, l]) => `<option value="${k}" ${k === d.shift ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="fld full"><span>メールアドレス（ログイン用）</span><input class="inp ${e.email ? "bad" : ""}" type="email" data-sk="email" value="${esc(d.email)}" placeholder="例：hanako@example.jp">${e.email ? `<div class="err">${e.email}</div>` : ""}</label>
        <div class="fld full"><span>資格</span><div class="checks">${QUALS.map(q => `<label><input type="checkbox" data-qual="${q}" ${d.quals.includes(q) ? "checked" : ""}>${q}</label>`).join("")}</div></div>
      </div>
      <h2>権限</h2><div class="group">${Object.entries(PERMS).map(([k, p]) => `<label class="sw-row" style="cursor:pointer"><input type="radio" name="perm" data-perm="${k}" ${d.perm === k ? "checked" : ""} style="width:20px;height:20px;accent-color:var(--blue)"><div><b>${p.label}</b><small>${p.desc}</small></div></label>`).join("")}</div>
      ${e.perm ? `<p class="note" style="color:#D70015;font-weight:600">${e.perm}</p>` : ""}
      <h2>${fyLabel(fy)}の担当クラス</h2><div class="group">
        <div class="fld" style="border:0"><div class="checks">${CLASSES.map(c => `<label><input type="checkbox" data-acls="${c.id}" ${a.cls.includes(c.id) ? "checked" : ""}>${esc(c.name)}</label>`).join("")}</div></div>
        <div class="sw-row"><div><b>立場</b></div><div class="seg" style="flex:none">${ASSIGN_POS.map(p => `<button type="button" data-apos="${p}" class="${a.pos === p ? "on" : ""}">${p}</button>`).join("")}</div></div>
      </div>
      <p class="note">クラスを選ばないと、フリー（担当クラスなし）になります。4月になったら、新しい年度の担当を選び直してください。前の年度の担当は、下の履歴に残ります。</p>
      <h2>担当クラスの履歴</h2><div class="group"><table class="hist"><thead><tr><th>年度</th><th>担当クラス</th><th>立場</th><th></th></tr></thead><tbody>
        <tr class="now"><td>${fyLabel(fy)}</td><td><div class="cls-tags">${a.cls.length ? clsNames(a).map((n, i) => `<span class="ctag" style="background:${C[a.cls[i]]?.color || "#8E8E93"}">${esc(n)}</span>`).join("") : '<span class="pill">フリー</span>'}</div></td><td>${a.cls.length ? a.pos : ""}</td><td></td></tr>
        ${past.map(x => `<tr><td>${fyLabel(x.fy)}</td>
          <td><select class="inp" data-hcls="${x.fy}"><option value="">フリー（担当なし）</option>${CLASSES.map(c => `<option value="${c.id}" ${x.cls[0] === c.id ? "selected" : ""}>${esc(c.name)}${x.cls[0] === c.id && x.names?.[0] && x.names[0] !== c.name ? `（当時：${esc(x.names[0])}）` : ""}</option>`).join("")}${x.cls[0] && !C[x.cls[0]] ? `<option value="${x.cls[0]}" selected>${esc(x.names?.[0] || "削除したクラス")}</option>` : ""}</select></td>
          <td><select class="inp" data-hpos="${x.fy}">${ASSIGN_POS.map(p => `<option ${p === x.pos ? "selected" : ""}>${p}</option>`).join("")}</select></td>
          <td><button class="btn small text-red" data-hdel="${x.fy}" aria-label="削除">✕</button></td></tr>`).join("")}
      </tbody></table>
      ${free.length ? `<div class="group-foot"><select class="inp" id="hAddFy" style="width:auto;height:34px;font-size:14px">${free.map(y => `<option value="${y}">${fyLabel(y)}</option>`).join("")}</select><button class="btn small add" data-hadd>＋ 年度を追加</button></div>` : ""}</div>
      <p class="note">クラス名を変えたり、クラスを削除したりしても、過去の年度の履歴にはそのときのクラス名が残ります。</p>
      <h2>出退勤のICカード</h2><div class="group"><div class="ic-box">
        <div style="flex:1;min-width:180px">${card ? `<div class="uid">${esc(card)}</div><small style="color:var(--sub)">登録済み${!isNew && card !== cardOf(d.id) ? "（保存すると反映）" : ""}</small>` : `<b style="color:var(--sub)">未登録</b><br><small style="color:var(--sub)">QRコードとタッチでは打刻できます</small>`}</div>
        <button class="btn small" data-icreg>${card ? "カードを変える" : "カードを登録"}</button>
        ${card ? `<button class="btn small text-red" data-icdel>解除</button>` : ""}
        <button class="btn small" data-qr>QRコード</button>
        ${waiting ? `<div class="ic-wait"><span class="pulse"></span><div style="flex:1">カードリーダーにカードをかざしてください<br><input class="inp" id="icIn" placeholder="または、カードの番号を入力して Enter" style="margin-top:8px;color:var(--text)" autocomplete="off"></div><button class="btn small" data-icstop>やめる</button></div>` : ""}
        ${cardErr ? `<div style="flex-basis:100%;color:#D70015;font-weight:600;font-size:13px">${cardErr}</div>` : ""}
      </div></div>
      <h2>在職</h2><div class="group">
        <div class="sw-row"><div><b>在職中</b><small>オフにすると退職として扱い、打刻の画面や職員の一覧に出なくなります（記録は残ります）。</small></div>${`<label class="switch"><input type="checkbox" data-active ${d.active ? "checked" : ""}><span></span></label>`}</div>
        ${d.active ? "" : `<label class="fld"><span>退職日</span><input class="inp" type="date" data-sk="retired" value="${d.retired || ""}"></label>`}
        <label class="fld"><span>メモ</span><textarea class="inp" data-sk="note" placeholder="例：育休 2026年10月〜">${esc(d.note || "")}</textarea></label>
      </div>`;
    },
    onSave: close => {
      e = {};
      if (!d.name.trim()) e.name = "氏名を入力してください";
      if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) e.email = "メールアドレスの形を確認してください";
      else if (d.email && ORG.staff.some(s => s.id !== d.id && s.email === d.email.trim())) e.email = "ほかの職員と同じメールアドレスです";
      const admins = ORG.staff.filter(s => s.id !== d.id && s.active && s.perm === "admin").length;
      if (!admins && (d.perm !== "admin" || !d.active)) e.perm = "管理者が1人もいなくなります。ほかの職員を管理者にしてから変更してください。";
      if (Object.keys(e).length) { sh.draw(); sh.body().querySelector(".bad, .note[style]")?.scrollIntoView({ block: "center" }); return false; }
      d.name = d.name.trim().replace(/　/g, " "); d.email = d.email.trim();
      d.assign = d.assign.filter(x => x.fy === fy || x.cls.length).map(x => ({ ...x, names: x.cls.map((c, i) => (x.fy < fy && x.names?.[i]) || C[c]?.name || x.names?.[i] || "") }));
      if (isNew) ORG.staff.push(d); else Object.assign(orig, d);
      if (!d.active || !card) unregisterCard(d.id); else if (card !== cardOf(d.id)) registerCard(card, d.id);
      saveOrg(); refreshDerived(); close(); show(); toast(isNew ? `${d.name}さんを登録しました` : "保存しました");
    },
  });
  const el = sh.el;
  el.addEventListener("input", ev => {
    const t = ev.target, k = t.dataset.sk;
    if (k) { d[k] = t.value; if (k === "shift") d.rot = d.rot ?? 0; if (e[k]) { delete e[k]; t.classList.remove("bad"); t.parentNode.querySelector(".err")?.remove(); } if (k === "hired") sh.draw(); }
  });
  el.addEventListener("change", ev => {
    const t = ev.target;
    if (t.dataset.qual) { d.quals = t.checked ? [...d.quals, t.dataset.qual] : d.quals.filter(q => q !== t.dataset.qual); }
    if (t.dataset.perm) { d.perm = t.dataset.perm; delete e.perm; sh.draw(); }
    if (t.dataset.acls) { const a = cur(); a.cls = t.checked ? CLASSES.map(c => c.id).filter(c => c === t.dataset.acls || a.cls.includes(c)) : a.cls.filter(c => c !== t.dataset.acls); sh.draw(); }
    if (t.dataset.hcls) { const x = d.assign.find(y => y.fy === +t.dataset.hcls); x.cls = t.value ? [t.value] : []; x.names = x.cls.map(c => C[c]?.name || x.names?.[0] || ""); }
    if (t.dataset.hpos) d.assign.find(y => y.fy === +t.dataset.hpos).pos = t.value;
    if (t.matches("[data-active]")) { d.active = t.checked; if (!d.active && !d.retired) d.retired = todayISO(); delete e.perm; sh.draw(); }
  });
  const readUID = uid => {
    uid = (uid || "").trim().toUpperCase().replace(/[^0-9A-Z]/g, "");
    if (uid.length < 4) { cardErr = "カードの番号を読み取れませんでした。もう一度かざしてください。"; sh.draw(); return; }
    const who = pidOfCard(uid);
    if (who && who !== d.id) { const p = personOf(who); cardErr = `このカードは、すでに${p ? esc(p.name) + "さん" : "ほかの人"}に登録されています。先にそちらを解除してください。`; sh.draw(); return; }
    card = uid; waiting = false; cardErr = ""; sh.draw(); toast("カードを読み取りました（保存すると登録されます）");
  };
  el.addEventListener("keydown", ev => { if (ev.target.id === "icIn" && ev.key === "Enter") { ev.preventDefault(); readUID(ev.target.value); } });
  el.addEventListener("click", ev => {
    const p = ev.target.closest("[data-apos]"); if (p) { cur().pos = p.dataset.apos; sh.draw(); return; }
    const hd = ev.target.closest("[data-hdel]"); if (hd) { d.assign = d.assign.filter(x => x.fy !== +hd.dataset.hdel); sh.draw(); return; }
    if (ev.target.closest("[data-hadd]")) { const y = +el.querySelector("#hAddFy").value; d.assign.push({ fy: y, cls: [], pos: "担任" }); sh.draw(); return; }
    if (ev.target.closest("[data-icreg]")) { waiting = true; cardErr = ""; sh.draw(); setTimeout(() => el.querySelector("#icIn")?.focus(), 30); return; }
    if (ev.target.closest("[data-icstop]")) { waiting = false; cardErr = ""; sh.draw(); return; }
    if (ev.target.closest("[data-icdel]")) { card = ""; waiting = false; sh.draw(); toast("解除しました（保存すると反映されます）"); return; }
    if (ev.target.closest("[data-qr]")) {
      if (!d.name.trim()) return toast("先に氏名を入力してください");
      dialog({ title: `${esc(d.name)}さんのQRコード`, html: `<div class="qr-show">${qrSVG(qrPayload(d.id), 180)}</div><p>打刻の画面のカメラにかざすと、出勤・退勤を打刻できます。印刷は「出退勤管理 › カード・QR」からできます。</p>`, buttons: [{ label: "閉じる", cls: "primary" }] });
    }
  });
  if (isNew) setTimeout(() => el.querySelector('[data-sk="name"]')?.focus(), 50);
}

addEventListener("beforeunload", e => { if (["school", "account", "hours"].some(dirtyOf)) { e.preventDefault(); e.returnValue = ""; } });
addEventListener("storage", e => { if (e.key === ORG_KEY && !document.querySelector(".sheet-bg")) { ORG = loadOrg(); refreshDerived(); resetDrafts(); show(); } });
show();
