"use strict";
/* ───────── 園児台帳：一覧と詳細 ───────── */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const W = ["日", "月", "火", "水", "木", "金", "土"];
function fmtDate(iso) { if (!iso) return "—"; const d = new Date(iso + "T00:00:00"); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${W[d.getDay()]}）`; }
const fmtShort = iso => { const [y, m, d] = iso.split("-").map(Number); return `${y}/${m}/${d}`; };
function ageOf(iso) {
  const b = new Date(iso + "T00:00:00"), t = new Date();
  let m = (t.getFullYear() - b.getFullYear()) * 12 + (t.getMonth() - b.getMonth());
  if (t.getDate() < b.getDate()) m--;
  return { y: Math.floor(m / 12), m: m % 12 };
}
const ageText = iso => { if (!iso) return "—"; const a = ageOf(iso); return a.y < 0 ? "—" : `${a.y}歳${a.m}か月`; };
const tm = t => (t ? t.replace(/^0(\d)/, "$1") : "—");
const kidColor = k => (k.left ? "#8E8E93" : C[k.cls].color);
const avatar = k => `<div class="av" style="background:${kidColor(k)}">${esc((k.mei || "?")[0])}</div>`;
const isPhone = () => matchMedia("(max-width: 700px)").matches;
function seeded(n) { let x = n * 9301 + 49297; return () => ((x = (x * 9301 + 49297) % 233280) / 233280); }
let toastTimer;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200); }

function statusLine(k) {
  if (k.status === "pending") return `${C[k.cls].name}（予定）`;
  if (k.status === "graduated") return `${k.endFY}年度 卒園`;
  if (k.status === "withdrawn") return `${fmtShort(k.endDate)} 退園`;
  return C[k.cls].name;
}

/* ───────── 汎用ダイアログ ───────── */
function dialog({ title, html = "", buttons }) {
  const el = document.createElement("div");
  el.className = "dialog-backdrop";
  el.innerHTML = `<div class="dialog" role="alertdialog" aria-modal="true"><h2>${title}</h2>${html}
    <div class="btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ""}" data-i="${i}">${b.label}</button>`).join("")}</div></div>`;
  document.body.appendChild(el);
  el.querySelectorAll("[data-i]").forEach(btn => btn.onclick = () => {
    const b = buttons[btn.dataset.i];
    if (!b.keepOpen) el.remove();
    b.onClick && b.onClick(btn);
  });
  return el;
}

/* ───────── 左：在籍区分・絞り込み・一覧 ───────── */
const state = { status: "enrolled", q: "", cls: "all", sel: null, tab: "basic", area: "all" };
const tabKids = tab => KIDS.filter(k => listTabOf(k) === tab);
const leftYears = () => [...new Set(KIDS.filter(k => k.left).map(k => k.endFY))].sort((a, b) => b - a);

function renderStatus() {
  $("#status").innerHTML = Object.entries(LIST_TABS).map(([id, s]) =>
    `<button class="${state.status === id ? "on" : ""}" data-status="${id}">${s.label}<small>${tabKids(id).length}</small></button>`).join("");
  $("#status").querySelectorAll("button").forEach(b => b.onclick = () => setStatus(b.dataset.status, true));
}
function renderClassOptions() {
  const opts = state.status === "graduated"
    ? leftYears().map(y => `<option value="${y}">${y}年度 卒園・退園</option>`)
    : CLASSES.map(c => `<option value="${c.id}">${c.name}（${c.age}歳児）</option>`);
  $("#cls").innerHTML = `<option value="all">${LIST_TABS[state.status].all}</option>` + opts.join("");
  $("#cls").value = state.cls;
}
function setStatus(status, pickFirst) {
  if (state.status === status) return;
  state.status = status; state.cls = "all";
  renderStatus(); renderClassOptions(); renderList();
  if (pickFirst && !isPhone()) {
    const first = document.querySelector(".kid");
    if (first) select(first.dataset.id); else { state.sel = null; renderDetail(); }
  }
}

function groupsFor(hits) {
  if (state.status === "graduated") {
    return leftYears().flatMap(y => [
      { label: `${y}年度 卒園`, kids: hits.filter(k => k.endFY === y && k.status === "graduated") },
      { label: `${y}年度 退園`, kids: hits.filter(k => k.endFY === y && k.status === "withdrawn") },
    ]);
  }
  return CLASSES.map(c => ({ // 年少（0歳児）から順に
    label: state.status === "pending" ? `入園予定：${c.name}・${c.age}歳児` : `${c.name}・${c.age}歳児`,
    kids: hits.filter(k => k.cls === c.id),
  }));
}
function listSub(k) {
  if (k.status === "enrolled") return `${k.no}番・${ageText(k.birth)}`;
  if (k.status === "pending") return `${fmtShort(k.entryDate)} 入園・${ageText(k.birth)}`;
  if (k.status === "graduated") return esc((k.school || "進学先未登録").replace("みどり市立", ""));
  return `${fmtShort(k.endDate)} 退園`;
}
function renderList() {
  const q = state.q.replace(/\s/g, "");
  const hits = KIDS.filter(k =>
    listTabOf(k) === state.status &&
    (state.cls === "all" || (state.status === "graduated" ? String(k.endFY) === state.cls : k.cls === state.cls)) &&
    (!q || (k.sei + k.mei + k.seiK + k.meiK + k.id).includes(q))
  );
  $("#count").textContent = `${hits.length}名を表示中（${LIST_TABS[state.status].label} ${tabKids(state.status).length}名）`;
  if (!hits.length) { $("#list").innerHTML = `<div class="empty">該当する園児がいません</div>`; return; }
  $("#list").innerHTML = groupsFor(hits).filter(g => g.kids.length).map(g => {
    const ks = g.kids.sort((a, b) => (a.no || 0) - (b.no || 0) || a.kana.localeCompare(b.kana, "ja"));
    return `<div class="group-label">${g.label}（${ks.length}名）</div>` + ks.map(k => `
      <button class="kid ${state.sel === k.id ? "active" : ""}" data-id="${k.id}">
        ${avatar(k)}
        <div><div class="nm">${esc(k.name)}</div><div class="kn">${esc(k.kana)}</div></div>
        <div class="meta"><span>${listSub(k)}</span>${k.allergies.length ? `<span class="pill red">アレルギー</span>` : ""}</div>
      </button>`).join("");
  }).join("");
  $("#list").querySelectorAll(".kid").forEach(b => b.onclick = () => select(b.dataset.id));
}

function select(id) {
  const k = K[id];
  if (!k) return;
  const tab = listTabOf(k);
  if (tab !== state.status) setStatus(tab, false);
  state.sel = id;
  history.replaceState(null, "", "#" + id);
  document.body.classList.add("show-detail");
  renderList();
  renderDetail();
  $("#detail").scrollTop = 0;
}
function closeDetail() { document.body.classList.remove("show-detail"); }
function refreshAll() { renderStatus(); renderClassOptions(); renderList(); renderDetail(); }

/* ───────── 右：詳細 ───────── */
const TABS = [["basic", "基本情報"], ["fees", "請求単価"], ["docs", "個人帳票"], ["body", "身体測定"], ["dev", "発達記録"]];

function renderDetail() {
  const k = K[state.sel];
  if (!k) { $("#detail").innerHTML = `<div class="empty" style="padding-top:120px">左の一覧から園児を選択してください</div>`; return; }
  const col = kidColor(k);
  const statusPill = {
    pending: `<span class="pill orange">入園予定 ${fmtDate(k.entryDate)}</span>`,
    graduated: `<span class="pill gray">卒園児（${k.endFY}年度）</span>`,
    withdrawn: `<span class="pill gray">退園（${fmtDate(k.endDate)}）</span>`,
  }[k.status] || "";
  $("#detail").innerHTML = `
  <div class="inner">
    <div class="profile">
      ${avatar(k)}
      <div>
        <div class="kana">${esc(k.kana)}</div>
        <h1>${esc(k.name)}</h1>
        <div class="chips">
          ${statusPill}
          ${!k.left ? `<span class="pill" style="background:${col}22;color:${col}">${statusLine(k)}</span>` : ""}
          <span class="pill gray">${ageText(k.birth)}</span>
          <span class="pill gray">${k.gender === "男" ? "男の子" : "女の子"}</span>
          ${k.status === "enrolled" ? `<span class="pill gray">出席番号 ${k.no}</span>` : ""}
          ${k.allergies.length ? `<span class="pill red">アレルギー：${esc(k.allergies.join("・"))}</span>` : ""}
        </div>
      </div>
      <div class="actions">
        <button class="btn" onclick="toast('印刷用レイアウトは今後作ります')">印刷</button>
        <button class="btn primary" onclick="openEditor('${k.id}')">編集</button>
      </div>
    </div>
    <div class="tabs"><div class="seg">
      ${TABS.map(([id, label]) => `<button class="${state.tab === id ? "on" : ""}" data-tab="${id}">${label}</button>`).join("")}
    </div></div>
    <div id="tabBody"></div>
    <p class="note">※ 表示している園児・保護者の情報はすべて架空のサンプルです。変更はこの端末のブラウザ内に保存されます。
      <button class="linklike" onclick="confirmReset()">サンプルに戻す</button></p>
  </div>`;
  $("#detail").querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { state.tab = b.dataset.tab; renderDetail(); });
  ({ basic: tabBasic, fees: tabFees, docs: tabDocs, body: tabBody, dev: tabDev })[state.tab](k);
}
function confirmReset() {
  dialog({
    title: "サンプルデータに戻しますか？",
    html: `<p>このブラウザで登録・編集した内容はすべて消えます。</p>`,
    buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "danger", onClick: () => { resetStore(); state.sel = null; setStatus("enrolled", false); refreshAll(); toast("サンプルデータに戻しました"); } }],
  });
}

// 早朝・延長保育の表示。設定から消えた時間帯ならその旨を出す
function careText(key, slots) {
  if (!key) return "利用なし";
  const known = slots.some(s => slotKey(s) === key);
  return `<span class="pill orange">利用あり</span>　${slotLabel(key)}${known ? "" : `<span class="sub" style="color:#B25E00">※ 設定にない時間帯です。編集で選び直してください</span>`}`;
}
const row = (dt, dd, cls = "") => `<div class="row ${cls}"><dt>${dt}</dt><dd>${dd}</dd></div>`;
const card = (title, body) => `<section class="card"><h3>${title}</h3><dl class="rows">${body}</dl></section>`;
const none = t => `<span style="color:var(--sub)">${t}</span>`;

function tabBasic(k) {
  const c = C[k.cls];
  let hist;
  if (k.status === "pending") hist = none("入園前のため履歴はありません");
  else {
    const last = k.left ? k.endFY : FY;
    hist = "";
    for (let fy = k.entryFY; fy <= last; fy++) {
      const cc = fy === last && k.clsOverride ? c : classByAge(fy - k.birthFY - 1);
      hist += `<div><b>${fy}年度</b><span>${cc.name}${fy === FY && k.status === "enrolled" ? `（担任：${cc.teacher}）` : ""}</span></div>`;
    }
    hist = `<div class="hist">${hist}</div>`;
  }
  const sibs = k.siblings.filter(id => K[id]).length
    ? k.siblings.filter(id => K[id]).map(id => { const s = K[id]; return `<button class="sib" onclick="select('${id}')">${avatar(s)}${esc(s.name)}<span style="color:var(--sub);font-size:12px">${statusLine(s)}</span></button>`; }).join("")
    : none("兄弟姉妹の登録はありません");

  const enrollRow = row("在籍状況", {
    enrolled: `<span class="pill green">在園中</span>`,
    pending: `<span class="pill orange">入園予定</span>`,
    graduated: `<span class="pill gray">卒園</span><span class="sub">進学先：${esc(k.school || "未登録")}</span>`,
    withdrawn: `<span class="pill gray">退園</span><span class="sub">理由：${esc(k.leaveReason || "未登録")}</span>`,
  }[k.status]);
  const periodRow = row("所属期間", `<div class="period">
      <div><b>${k.status === "pending" ? "入園予定日" : "入園日"}</b><span>${fmtDate(k.entryDate)}</span></div>
      <div><b>卒園（退園）日</b><span>${k.left ? fmtDate(k.endDate) : none(`未定（卒園予定：${fmtDate(k.expectedEnd)}）`)}</span></div>
    </div>`);
  const manual = k.clsOverride ? `<span class="sub">手動で設定</span>` : "";
  const classRow = k.status === "enrolled" ? row("クラス", `${c.name}（${c.age}歳児）<span class="sub">担任：${c.teacher}</span>${manual}`)
    : k.status === "pending" ? row("クラス", `${c.name}（${c.age}歳児）<span class="sub">入園予定クラス</span>${manual}`)
    : row("クラス", `${none("—")}<span class="sub">最終クラス：${c.name}（${c.age}歳児）</span>`);

  const commuteCard = k.left
    ? card("登校園の設定", row("状態", none(`${STATUS_LABEL[k.status]}のため設定は無効です`)))
    : card("登校園の設定" + (k.status === "pending" ? "（入園後の予定）" : ""), [
        row("保育時間区分", esc(k.hours)),
        row("通園方法", esc(k.commute) + (k.commute === "園バス" && k.busCourse ? `<span class="sub">${esc(k.busCourse)}</span>` : "")),
        row("登園予定", tm(k.arrive)),
        row("降園予定", tm(k.leave)),
        row("早朝保育", careText(k.early, SETTINGS.earlySlots)),
        row("延長保育", careText(k.extended, SETTINGS.extendedSlots)),
        row("お迎え可能者", k.pickup ? esc(k.pickup) : none("未登録")),
      ].join(""));

  const loginState = k.status === "enrolled" ? row("最終ログイン", k.lastLogin ? esc(k.lastLogin.replace(/^(\d+)-0?(\d+)-0?(\d+)/, "$1年$2月$3日")) : none("まだログインしていません"))
    : k.status === "pending" ? row("利用状態", `<span class="pill blue">入園日から利用開始</span>`)
    : row("利用状態", `<span class="pill gray">ログイン停止中</span><span class="sub">${fmtDate(k.endDate)}に停止</span>`);

  $("#tabBody").innerHTML = `<div class="cards">
    ${card("基本", [
      row("名前", esc(k.name)),
      row("ふりがな", esc(k.kana)),
      row("生年月日", `${fmtDate(k.birth)}<span class="sub">${ageText(k.birth)}</span>`),
      row("性別", esc(k.gender)),
      row("住所", k.address || k.zip ? `${k.zip ? `〒${esc(k.zip)}<br>` : ""}${esc(k.address)}` : none("未登録")),
    ].join(""))}

    ${card("所属・クラス", [
      enrollRow, periodRow,
      row("認定区分", esc(k.nintei)),
      classRow,
      row("出席番号", k.status === "enrolled" ? `${k.no}番` : none("—")),
      row("クラスの履歴", hist),
      row("兄弟設定", sibs),
    ].join(""))}

    ${card("健康", [
      row("血液型", esc(k.blood)),
      row("アレルギー", k.allergies.length ? `${esc(k.allergies.join("、"))}<span class="sub">給食は除去食で対応</span>` : "なし", k.allergies.length ? "alert" : ""),
      row("既往症", k.history.length ? esc(k.history.join("、")) : "なし"),
    ].join(""))}

    ${commuteCard}

    ${card("保護者情報", `
      <div class="row"><dt>保護者</dt><dd>
        ${k.guardians.map((g, i) => `<div class="person"><div class="who">${esc(g.name)}<small>${esc(g.rel)}${i === 0 ? "・主たる保護者" : ""}</small></div>${esc(g.tel)}${g.job ? `<span class="sub">勤務先：${esc(g.job)}</span>` : ""}</div>`).join("")}
      </dd></div>
      ${row("メール", k.email ? `<span class="mono">${esc(k.email)}</span>` : none("未登録"))}
    `)}

    ${card("緊急連絡先", k.emergency.map((p, i) => `<div class="contact"><span class="no">${i + 1}</span><div>${esc(p.name)}<span style="display:block;font-size:12.5px;color:var(--sub)">${esc(p.rel)}</span></div><a class="tel" href="tel:${esc(p.tel.replace(/-/g, ""))}">${esc(p.tel)}</a></div>`).join(""))}

    ${card("アカウント（保護者アプリのログイン）", [
      row("園児ID", `<span class="mono">${k.id}</span>`),
      row("ログインID", `<span class="mono">${esc(loginIdOf(k))}</span>`),
      row("パスワード", `<div class="pw"><span class="mono">••••••••</span>${k.left ? "" : `<button class="btn small" onclick="reissuePassword('${k.id}')">再発行</button>`}</div><span class="sub">安全のため画面には表示しません${k.pwIssuedAt ? `（最終発行：${fmtDate(k.pwIssuedAt)}）` : ""}</span>`),
      loginState,
    ].join(""))}
  </div>`;
}

function tabDocs(k) {
  const c = C[k.cls];
  let docs;
  if (k.status === "pending") {
    docs = [
      ["入園申込書", "保護者から提出された申込内容", "受付済", "green", "2026年10月15日"],
      ["入園面接記録", "面接時の聞き取り内容", "記入済", "green", "2026年11月20日"],
      ["児童票", "入園前に保護者へ記入を依頼中", "記入依頼中", "orange", "締切 2027年2月末"],
      ["健康診断票", "入園前の健康診断（園医）", "予定", "blue", "2027年3月上旬"],
    ];
    if (k.allergies.length) docs.push(["アレルギー対応票", `除去：${k.allergies.join("・")}（医師の指示書を依頼中）`, "記入依頼中", "orange", "締切 2027年2月末"]);
  } else if (k.status === "graduated") {
    docs = [
      ["児童票", "入園時の基本情報（保存）", "保存", "gray", fmtDate(k.entryDate)],
      ["健康診断票", "在園中の健康診断の記録", "保存", "gray", `${k.endFY}年11月`],
      ["保育要録", `${k.school || "進学先"}へ送付済`, "送付済", "green", `${k.endFY + 1}年3月10日`],
      ["卒園記録", "卒園式・修了に関する記録", "保存", "gray", fmtDate(k.endDate)],
    ];
  } else if (k.status === "withdrawn") {
    docs = [
      ["児童票", "入園時の基本情報（保存）", "保存", "gray", fmtDate(k.entryDate)],
      ["健康診断票", "在園中の健康診断の記録", "保存", "gray", "—"],
      ["退園届", k.leaveReason || "退園の届出", "提出済", "green", fmtDate(k.endDate)],
    ];
  } else {
    docs = [
      ["児童票", "入園時に記入する基本情報の原本", "提出済", "green", fmtDate(k.entryDate)],
      ["家庭状況調査票", "家族構成・生活リズムなど", "提出済", "green", `${FY}年4月10日`],
      ["健康診断票", "園医による内科・歯科健診（春・秋）", "記入済", "green", `${FY}年11月18日 更新`],
      ["保護者面談記録", "個人面談の内容と共有事項", "記入済", "green", `${FY}年7月24日`],
      ["個別指導計画", "一人ひとりの月ごとの個別計画（12月分）", "作成中", "orange", `${FY}年12月`],
      c.age === 5
        ? ["保育要録", "小学校へ引き継ぐ記録", "作成中", "orange", `${FY + 1}年3月提出`]
        : ["保育要録", "小学校へ引き継ぐ記録（年長児で作成）", "対象外", "gray", "—"],
      k.allergies.length
        ? ["アレルギー対応票", `除去：${k.allergies.join("・")}（医師の指示書あり）`, "提出済", "green", `${FY}年4月1日`]
        : ["アレルギー対応票", "食物アレルギーの登録なし", "該当なし", "gray", "—"],
      k.history.some(h => h.includes("喘息"))
        ? ["与薬依頼書", "発作時の吸入薬について", "提出済", "green", `${FY}年4月15日`]
        : ["与薬依頼書", "園での与薬の依頼なし", "該当なし", "gray", "—"],
    ];
  }
  // 様式がある帳票は、保存状況を反映してタップで開けるようにする
  docs = docs.map(d => {
    const key = typeof DOC_TITLE_KEY !== "undefined" && DOC_TITLE_KEY[d[0]];
    const saved = key && getDoc(k.id, key);
    if (saved) d = [d[0], d[1], saved.status === "done" ? "記入済" : "作成中", saved.status === "done" ? "green" : "orange", `${fmtDate(saved.updatedAt.slice(0, 10))} 更新`];
    return [...d, key];
  });
  $("#tabBody").innerHTML = `<div class="docs">${docs.map(d => `
    <div class="doc ${d[5] ? "openable" : ""}" ${d[5] ? `role="button" tabindex="0" onclick="openDoc('${k.id}','${d[5]}')" onkeydown="if(event.key==='Enter')openDoc('${k.id}','${d[5]}')"` : ""}>
      <div class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="${kidColor(k)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg></div>
      <div><h4>${esc(d[0])}</h4><p>${esc(d[1])}</p></div>
      <div class="foot"><span class="pill ${d[3]}">${d[2]}</span><span style="font-size:12px;color:var(--sub)">${d[4]}</span>${d[5] ? `<span class="open">開く ›</span>` : ""}</div>
    </div>`).join("")}</div>`;
}

function measurements(k) {
  const fy = k.left ? k.endFY : FY;
  const age = classByAge(fy - k.birthFY - 1).age, rnd = seeded(parseInt(k.id.slice(1), 10));
  const baseH = [68, 78, 86, 94, 101, 108][age] + rnd() * 4, baseW = [7.6, 9.8, 11.6, 13.6, 15.4, 17.6][age] + rnd() * 1.2;
  const until = k.left ? new Date(k.endDate + "T23:59:59") : new Date(), from = new Date(k.entryDate + "T00:00:00"), out = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(fy, 3 + i, 10 + Math.floor(rnd() * 6));
    if (d > until) break;
    if (d < from) continue;
    out.push({ date: d, h: baseH + i * (age < 2 ? 0.9 : 0.55) + rnd() * 0.3, w: baseW + i * (age < 2 ? 0.2 : 0.16) + (rnd() - 0.4) * 0.15 });
  }
  return { fy, list: out };
}
function lineChart(pts, key, color) {
  const W2 = 420, H = 150, P = 28;
  const vals = pts.map(p => p[key]), min = Math.min(...vals), max = Math.max(...vals), pad = (max - min) * 0.25 || 1;
  const lo = min - pad, hi = max + pad;
  const x = i => P + (W2 - P * 2) * (pts.length === 1 ? 0.5 : i / (pts.length - 1));
  const y = v => 14 + (H - 40) * (1 - (v - lo) / (hi - lo));
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p[key]).toFixed(1)}`).join(" ");
  const area = `${path} L${x(pts.length - 1)} ${H - 26} L${x(0)} ${H - 26} Z`;
  return `<svg viewBox="0 0 ${W2} ${H}">
    <line x1="${P}" x2="${W2 - P}" y1="${H - 26}" y2="${H - 26}" stroke="rgba(60,60,67,.15)"/>
    <path d="${area}" fill="${color}" opacity=".12"/>
    <path d="${path}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p[key])}" r="4.5" fill="#fff" stroke="${color}" stroke-width="2.5"/>
      <text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#8E8E93">${p.date.getMonth() + 1}月</text>`).join("")}
  </svg>`;
}
function tabBody(k) {
  if (k.status === "pending") { $("#tabBody").innerHTML = `<div class="empty">入園後に測定記録が表示されます</div>`; return; }
  const { fy, list: ms } = measurements(k);
  if (!ms.length) { $("#tabBody").innerHTML = `<div class="empty">測定記録はまだありません</div>`; return; }
  const last = ms[ms.length - 1], first = ms[0];
  const kaup = m => (m.w * 1000 / (m.h * m.h) * 10).toFixed(1);
  const canAdd = k.status === "enrolled" ? `<button class="btn small" onclick="toast('測定値の入力は今後作ります')">＋ 測定値を入力</button>` : "";
  $("#tabBody").innerHTML = `
    <div class="charts">
      <div class="chart"><div class="h">身長<span class="v">${last.h.toFixed(1)}<small>cm</small></span></div>
        <div style="font-size:12px;color:var(--sub)">${first.date.getMonth() + 1}月から +${(last.h - first.h).toFixed(1)}cm</div>${lineChart(ms, "h", "#0A84FF")}</div>
      <div class="chart"><div class="h">体重<span class="v">${last.w.toFixed(1)}<small>kg</small></span></div>
        <div style="font-size:12px;color:var(--sub)">${first.date.getMonth() + 1}月から +${(last.w - first.w).toFixed(1)}kg</div>${lineChart(ms, "w", "#FF9500")}</div>
    </div>
    <section class="card solo"><h3>測定記録（${fy}年度${k.left ? "・最終年度" : ""}）<span class="spacer"></span>${canAdd}</h3>
      <div class="tbl-wrap"><table>
        <tr><th>測定日</th><th>身長</th><th>体重</th><th>カウプ指数</th><th>前回比（身長／体重）</th></tr>
        ${ms.slice().reverse().map((m, i, arr) => {
          const prev = arr[i + 1];
          return `<tr><td>${m.date.getFullYear()}年${m.date.getMonth() + 1}月${m.date.getDate()}日</td><td>${m.h.toFixed(1)} cm</td><td>${m.w.toFixed(1)} kg</td><td>${kaup(m)}</td>
          <td style="color:var(--sub)">${prev ? `+${(m.h - prev.h).toFixed(1)} ／ ${(m.w - prev.w) >= 0 ? "+" : ""}${(m.w - prev.w).toFixed(1)}` : "—"}</td></tr>`;
        }).join("")}
      </table></div>
    </section>`;
}

const AREAS = { "健康": "#34C759", "人間関係": "#FF9500", "環境": "#0A84FF", "言葉": "#AF52DE", "表現": "#FF2D55" };
function devEntries(k) {
  const n = k.mei + k.honor, young = C[k.cls].age < 2;
  const T = young ? {
    "健康": "離乳食をスプーンから自分で口に運ぼうとする姿が見られた。午睡も安定して1時間半眠れている。",
    "人間関係": "担当保育者の姿が見えなくなると探すようになった。戻ると笑顔で手を伸ばしてくる。",
    "環境": "手押し車を押して部屋の端から端まで歩き、方向を変えようと試していた。",
    "言葉": "絵本の犬を指さして「わんわん」と言い、保育者の顔を見て共感を求めていた。",
    "表現": "太鼓をたたくと音が鳴ることを楽しみ、リズムに合わせて体を揺らしていた。",
  } : {
    "健康": `${n}は鬼ごっこに夢中。転んでもすぐに立ち上がり、最後まで走り切っていた。`,
    "人間関係": "泣いている友だちに気づき「だいじょうぶ？」と声をかけ、そばで一緒に待っていた。",
    "環境": "園庭でダンゴムシを見つけ、図鑑で名前を調べて友だちに教えていた。",
    "言葉": "読み聞かせのあと「つぎはどうなるの？」と自分なりに続きを考えて話していた。",
    "表現": "音楽に合わせて自分で考えたポーズを作り、友だちに披露していた。",
  };
  const anchor = k.left ? addDays(k.endDate, -10) : "2026-11-28";
  return Object.keys(T).map((a, i) => ({ date: addDays(anchor, -[0, 16, 39, 59, 84][i]), area: a, text: T[a], by: C[k.cls].teacher }));
}
function tabDev(k) {
  if (k.status === "pending") { $("#tabBody").innerHTML = `<div class="empty">入園後に発達記録が表示されます</div>`; return; }
  const es = devEntries(k).filter(e => state.area === "all" || e.area === state.area);
  const canAdd = k.status === "enrolled" ? `<button class="btn small" style="margin-left:auto" onclick="toast('記録の追加は今後作ります')">＋ 記録を追加</button>` : "";
  $("#tabBody").innerHTML = `
    <div class="area-filter">
      ${["all", ...Object.keys(AREAS)].map(a => `<button class="${state.area === a ? "on" : ""}" data-area="${a}">${a === "all" ? "すべての領域" : a}</button>`).join("")}
      ${canAdd}
    </div>
    <div class="timeline">${es.map(e => `
      <article class="entry" style="--c:${AREAS[e.area]}">
        <div class="top"><span class="pill" style="background:${AREAS[e.area]}1f;color:${AREAS[e.area]}">${e.area}</span>${fmtDate(e.date)}<span class="by">記録：${esc(e.by)}</span></div>
        <p>${esc(e.text)}</p>
      </article>`).join("") || `<div class="empty">この領域の記録はまだありません</div>`}</div>`;
  $("#tabBody").querySelectorAll("[data-area]").forEach(b => b.onclick = () => { state.area = b.dataset.area; tabDev(k); });
}

/* ───────── パスワード（発行時に一度だけ表示） ───────── */
function genPassword(len = 10) {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"; // 見間違えやすい文字を除く
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  return [...buf].map(v => chars[v % chars.length]).join("");
}
function showPasswordDialog(id, pw, isNew) {
  const k = K[id];
  dialog({
    title: isNew ? "初期パスワードを発行しました" : "パスワードを再発行しました",
    html: `<p>${esc(k.name)}${k.honor}の保護者アプリ用</p>
      <div class="pw-big">${pw}</div>
      <p class="small">ログインID：<b class="mono">${esc(loginIdOf(k))}</b><br>この画面を閉じると、パスワードは二度と表示されません。保護者へ確実にお伝えください。</p>`,
    buttons: [
      { label: "コピー", keepOpen: true, onClick: btn => { navigator.clipboard?.writeText(pw).then(() => { btn.textContent = "コピーしました"; }); } },
      { label: "閉じる", cls: "primary" },
    ],
  });
}
function reissuePassword(id) {
  dialog({
    title: "パスワードを再発行しますか？",
    html: `<p>${esc(K[id].name)}${K[id].honor}の保護者アプリで使っていたパスワードは使えなくなります。</p>`,
    buttons: [
      { label: "キャンセル" },
      { label: "再発行する", cls: "primary", onClick: () => { patchRecord(id, { pwIssuedAt: todayISO() }); renderDetail(); showPasswordDialog(id, genPassword(), false); } },
    ],
  });
}

/* ───────── 起動 ───────── */
$("#q").addEventListener("input", e => { state.q = e.target.value.trim(); renderList(); });
$("#cls").addEventListener("change", e => { state.cls = e.target.value; renderList(); });
addEventListener("hashchange", () => { const id = location.hash.slice(1); if (K[id] && id !== state.sel) select(id); });
renderStatus();
renderClassOptions();
renderList();
const initial = location.hash.slice(1);
if (K[initial]) select(initial);
else if (!isPhone()) { const first = document.querySelector(".kid"); if (first) select(first.dataset.id); }
else renderDetail();
