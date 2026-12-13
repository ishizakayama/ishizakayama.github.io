"use strict";
/* ───────── 出退勤管理：職員の出勤・退勤、月の勤務表、カード・QR ───────── */

const ui = { tab: "day", date: todayISO(), ym: todayISO().slice(0, 7), staff: "", f: "all" };
(() => { const p = new URLSearchParams(location.hash.slice(1)); if (["day", "month", "cards"].includes(p.get("t"))) ui.tab = p.get("t"); if (/^\d{4}-\d{2}-\d{2}$/.test(p.get("d") || "")) ui.date = p.get("d"); })();

/* その日の勤務の計算（休憩：6時間をこえたら45分、8時間をこえたら60分） */
function workOf(sid, iso) {
  const st = punchState(sid, iso), sh = staffShift(sid, iso);
  const r = { st, sh, work: null, brk: 0, real: null, over: 0, late: false, early: false, manual: st.list.some(p => p.via === "manual") };
  if (st.in && st.out) {
    r.work = toMin(st.out) - toMin(st.in);
    r.brk = r.work > 480 ? 60 : r.work > 360 ? 45 : 0;
    r.real = Math.max(0, r.work - r.brk);
    r.over = Math.max(0, r.real - 480);
  }
  if (sh && st.in) r.late = toMin(st.in) > toMin(sh.start);
  if (sh && st.out) r.early = toMin(st.out) < toMin(sh.end);
  return r;
}
const roleLine = s => (s.cls ? `${C[s.cls].name}・${s.role}` : s.role) + (s.emp === "パート" ? "（パート）" : "");
const avHTML = s => `<span class="av" style="background:#5E5CE6">${esc(s.name.split(" ")[1]?.[0] || s.name[0])}</span>`;

/* ───────── 今日の出退勤 ───────── */
function renderDay() {
  const iso = ui.date, isToday = iso === todayISO(), now = nowMin();
  const rows = TC_STAFF.map(s => ({ s, w: workOf(s.id, iso) }));
  const stOf = ({ w }) => w.st.inside ? "in" : w.st.out ? "out" : !w.sh ? "off" : isToday && now < toMin(w.sh.start) ? "before" : "none";
  const sum = { in: 0, out: 0, none: 0, off: 0, before: 0 };
  rows.forEach(r => sum[stOf(r)]++);
  const shown = rows.filter(r => ui.f === "all" || stOf(r) === ui.f || (ui.f === "none" && stOf(r) === "before"));
  $("#main").innerHTML = `
    <div class="bar2">${dateNavHTML(iso)}</div>
    <div class="stats">${[["all", "職員", "", rows.length], ["in", "出勤中", "green", sum.in], ["out", "退勤済み", "blue", sum.out], ["none", "未出勤", "orange", sum.none + sum.before], ["off", "休み", "gray", sum.off]]
      .map(([k, l, c, n]) => `<button class="stat ${c} ${ui.f === k ? "on" : ""}" data-f="${k}"><small>${l}</small><b>${n}</b><span>名</span></button>`).join("")}</div>
    <div class="card"><div class="row head"><div>職員</div><div>勤務</div><div>出勤</div><div>退勤</div><div>勤務時間</div><div></div></div>
      ${shown.map(r => {
        const { s, w } = r, k = stOf(r);
        const status = k === "in" ? `<span class="pill green">出勤中</span>` : k === "out" ? `<span class="pill blue">退勤済み</span>` : k === "off" ? `<span class="pill gray">休み</span>` : k === "before" ? `<span class="pill gray">出勤前</span>` : `<span class="pill orange">未出勤</span>`;
        return `<div class="row" data-id="${s.id}">
          <div class="who">${avHTML(s)}<div><b>${esc(s.name)}</b><small>${esc(roleLine(s))}</small></div></div>
          <div class="tm"><b style="font-size:15px">${w.sh ? w.sh.label : "—"}</b><small>${w.sh ? `${hmText(w.sh.start)}〜${hmText(w.sh.end)}` : "勤務予定なし"}</small></div>
          <div class="tm ${w.st.in ? "" : "none"}"><b>${w.st.in ? hmText(w.st.in) : "—"}</b>${w.late ? `<small class="warn">遅れ</small>` : ""}</div>
          <div class="tm ${w.st.out ? "" : "none"}"><b>${w.st.out ? hmText(w.st.out) : "—"}</b>${w.early ? `<small class="warn">早く退勤</small>` : ""}</div>
          <div class="tags">${status}${w.real != null ? `<span class="tag">実働 ${durText(w.real)}</span>` : ""}${w.over ? `<span class="tag early">残業 ${durText(w.over)}</span>` : ""}${w.manual ? `<span class="tag man">手で修正</span>` : ""}</div>
          <div class="rx"><button class="btn small" data-edit>修正</button></div></div>`;
      }).join("") || `<div class="empty2">該当する職員はいません</div>`}</div>
    <p class="cp-hint">勤務は「勤務表」に入力したものを表示します（入力していない日は、いつもの勤務のサンプルです）。休憩は、6時間をこえると45分、8時間をこえると60分として計算しています。</p>`;
}
function editTimes(id) {
  const s = TS[id], iso = ui.tab === "month" ? editDate : ui.date, st = punchState(id, iso);
  dialog({ title: `${esc(s.name)}さんの出退勤を修正`, html: `<p>${dLabel(iso)}の時刻を直します。修正したことは勤務表に「手で修正」と残ります。</p>
    <div class="dlg-grid"><label>出勤<input type="time" class="tinput" id="eIn" value="${st.in}"></label><label>退勤<input type="time" class="tinput" id="eOut" value="${st.out}"></label></div>
    <label class="dlg-full">理由<input class="tinput" id="eNote" placeholder="例：打刻忘れ（園長確認済み）"></label><p class="cp-err" id="eErr"></p>`,
    buttons: [{ label: "キャンセル" }, { label: "保存", cls: "primary", keep: true, onClick: close => {
      const i = $("#eIn").value, o = $("#eOut").value;
      if (o && !i) return ($("#eErr").textContent = "出勤の時刻も入れてください");
      if (i && o && o < i) return ($("#eErr").textContent = "退勤が出勤より前になっています");
      setPunchTimes(id, iso, i, o, $("#eNote").value.trim() || "手で修正"); close(); render(); toast("修正しました");
    } }] });
}

/* ───────── 月の勤務表 ───────── */
let editDate = "";
const daysOf = ym => { const [y, m] = ym.split("-").map(Number), n = new Date(y, m, 0).getDate(); return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`); };
function monthOf(sid, ym) {
  const t = todayISO(), days = daysOf(ym).map(iso => ({ iso, w: iso <= t ? workOf(sid, iso) : { st: punchState(sid, iso), sh: staffShift(sid, iso), real: null, over: 0 } }));
  const tot = { days: 0, real: 0, over: 0, late: 0, early: 0, manual: 0, miss: 0 };
  days.forEach(({ iso, w }) => {
    if (w.st.in) tot.days++;
    if (w.real != null) { tot.real += w.real; tot.over += w.over; }
    if (w.late) tot.late++; if (w.early) tot.early++; if (w.manual) tot.manual++;
    if (iso < t && w.st.in && !w.st.out) tot.miss++;
  });
  return { days, tot };
}
const fyMonthsList = () => { const t = todayISO(), y = +t.slice(0, 4), m = +t.slice(5, 7), fy = m >= 4 ? y : y - 1, out = []; for (let i = 0; i < 12; i++) { const mm = ((3 + i) % 12) + 1, yy = mm >= 4 ? fy : fy + 1; const ym = `${yy}-${String(mm).padStart(2, "0")}`; if (ym <= t.slice(0, 7)) out.push(ym); } return out.reverse(); };
const ymLabel = ym => `${+ym.slice(0, 4)}年${+ym.slice(5)}月`;
function renderMonth() {
  const months = fyMonthsList();
  if (!months.includes(ui.ym)) ui.ym = months[0];
  const head = `<div class="bar2"><select class="sel" id="ymSel">${months.map(m => `<option value="${m}" ${m === ui.ym ? "selected" : ""}>${ymLabel(m)}</option>`).join("")}</select>
    ${ui.staff ? `<select class="sel" id="stSel">${TC_STAFF.map(s => `<option value="${s.id}" ${s.id === ui.staff ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select>` : ""}
    <span class="cp-sp"></span>${ui.staff ? `<button class="btn" id="backAll">‹ 全員の一覧</button>` : ""}<button class="btn" id="csvBtn">CSVで保存</button><button class="btn primary" id="printBtn">印刷・PDF</button></div>`;
  if (!ui.staff) {
    const list = TC_STAFF.map(s => ({ s, ...monthOf(s.id, ui.ym) }));
    $("#main").innerHTML = head + `<div class="card twrap"><table class="mtable"><thead><tr><th>職員</th><th class="num">出勤日数</th><th class="num">実働時間</th><th class="num">残業</th><th class="num">遅れ</th><th class="num">早く退勤</th><th class="num">退勤の打刻なし</th><th class="num">手で修正</th></tr></thead>
      <tbody>${list.map(({ s, tot }) => `<tr class="click" data-staff="${s.id}"><td><div class="who">${avHTML(s)}<div><b>${esc(s.name)}</b><small>${esc(roleLine(s))}</small></div></div></td>
        <td class="num">${tot.days}日</td><td class="num">${durText(tot.real)}</td><td class="num">${tot.over ? durText(tot.over) : "—"}</td><td class="num">${tot.late || "—"}</td><td class="num">${tot.early || "—"}</td>
        <td class="num">${tot.miss ? `<span class="tag ng">${tot.miss}</span>` : "—"}</td><td class="num">${tot.manual || "—"}</td></tr>`).join("")}</tbody></table></div>
      <p class="cp-hint">名前を押すと、その職員の日ごとの勤務表を開きます。今月は今日までの集計です。</p>`;
    return;
  }
  const s = TS[ui.staff], { days, tot } = monthOf(s.id, ui.ym), t = todayISO();
  $("#main").innerHTML = head + `<div class="card twrap"><div class="grp" style="padding-top:14px">${avHTML(s)}<span>${esc(s.name)}</span><small>${esc(roleLine(s))}・${ymLabel(ui.ym)}</small></div>
    <table class="mtable"><thead><tr><th>日付</th><th>勤務</th><th>出勤</th><th>退勤</th><th class="num">休憩</th><th class="num">実働</th><th class="num">残業</th><th>備考</th><th></th></tr></thead>
    <tbody>${days.map(({ iso, w }) => {
      const dow = new Date(iso + "T00:00:00").getDay(), hol = typeof HOLIDAYS !== "undefined" && HOLIDAYS[iso];
      const notes = [w.late ? "遅れ" : "", w.early ? "早く退勤" : "", iso < t && w.st.in && !w.st.out ? "退勤の打刻なし" : "", w.manual ? "手で修正" : "", hol || ""].filter(Boolean);
      const off = !w.st.in;
      return `<tr class="${dow === 0 ? "sun" : dow === 6 ? "sat" : ""} ${hol ? "hol" : ""} ${off ? "off" : ""}" data-day="${iso}">
        <td>${+iso.slice(8)}日（${WK[dow]}）</td><td>${w.sh ? w.sh.label : iso > t ? "" : "休み"}</td>
        <td>${hmText(w.st.in) || "—"}</td><td>${hmText(w.st.out) || "—"}</td>
        <td class="num">${w.real != null ? durText(w.brk) : ""}</td><td class="num">${w.real != null ? durText(w.real) : ""}</td><td class="num">${w.over ? durText(w.over) : ""}</td>
        <td>${notes.map(n => `<span class="tag ${n === "退勤の打刻なし" ? "ng" : n === "手で修正" ? "man" : n === hol ? "" : "early"}">${esc(n)}</span>`).join(" ")}</td>
        <td>${iso <= t ? `<button class="btn small" data-editday="${iso}">修正</button>` : ""}</td></tr>`;
    }).join("")}</tbody>
    <tfoot><tr><td>合計</td><td>${tot.days}日出勤</td><td></td><td></td><td></td><td class="num">${durText(tot.real)}</td><td class="num">${durText(tot.over)}</td><td colspan="2"></td></tr></tfoot></table></div>`;
}
function csvOut() {
  const rows = [];
  if (!ui.staff) {
    rows.push(["職員ID", "氏名", "職種", "雇用", "出勤日数", "実働時間", "残業時間", "遅れ", "早く退勤", "退勤の打刻なし", "手で修正"]);
    TC_STAFF.forEach(s => { const { tot } = monthOf(s.id, ui.ym); rows.push([s.id, s.name, s.role, s.emp, tot.days, durText(tot.real), durText(tot.over), tot.late, tot.early, tot.miss, tot.manual]); });
  } else {
    const s = TS[ui.staff];
    rows.push(["日付", "曜日", "勤務", "出勤", "退勤", "休憩", "実働", "残業", "備考"]);
    monthOf(s.id, ui.ym).days.forEach(({ iso, w }) => rows.push([iso, WK[new Date(iso + "T00:00:00").getDay()], w.sh?.label || "", w.st.in, w.st.out, w.real != null ? durText(w.brk) : "", w.real != null ? durText(w.real) : "", w.over ? durText(w.over) : "", [w.late ? "遅れ" : "", w.early ? "早く退勤" : "", w.manual ? "手で修正" : ""].filter(Boolean).join(" ")]));
  }
  const csv = "﻿" + rows.map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `勤務表_${ui.ym}${ui.staff ? "_" + TS[ui.staff].name.replace(/\s/g, "") : "_全員"}.csv`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("CSVを保存しました");
}
function printMonth() {
  const area = $("#printArea");
  if (!ui.staff) {
    area.innerHTML = `<div class="print-table"><h2>勤務表（${ymLabel(ui.ym)}）</h2><p>${esc(SCHOOL)}</p><table><thead><tr><th>氏名</th><th>職種</th><th>出勤日数</th><th>実働</th><th>残業</th><th>遅れ</th><th>早く退勤</th><th>打刻なし</th><th>修正</th></tr></thead><tbody>
      ${TC_STAFF.map(s => { const { tot } = monthOf(s.id, ui.ym); return `<tr><td class="l">${esc(s.name)}</td><td class="l">${esc(s.role)}</td><td>${tot.days}</td><td>${durText(tot.real)}</td><td>${durText(tot.over)}</td><td>${tot.late}</td><td>${tot.early}</td><td>${tot.miss}</td><td>${tot.manual}</td></tr>`; }).join("")}</tbody></table></div>`;
  } else {
    const s = TS[ui.staff], { days, tot } = monthOf(s.id, ui.ym);
    area.innerHTML = `<div class="print-table"><h2>勤務表（${ymLabel(ui.ym)}）　${esc(s.name)}</h2><p>${esc(SCHOOL)}・${esc(roleLine(s))}</p><table><thead><tr><th>日付</th><th>勤務</th><th>出勤</th><th>退勤</th><th>休憩</th><th>実働</th><th>残業</th><th>備考</th></tr></thead><tbody>
      ${days.map(({ iso, w }) => `<tr><td>${+iso.slice(8)}（${WK[new Date(iso + "T00:00:00").getDay()]}）</td><td>${w.sh?.label || ""}</td><td>${hmText(w.st.in)}</td><td>${hmText(w.st.out)}</td><td>${w.real != null ? durText(w.brk) : ""}</td><td>${w.real != null ? durText(w.real) : ""}</td><td>${w.over ? durText(w.over) : ""}</td><td class="l">${[w.late ? "遅れ" : "", w.early ? "早く退勤" : "", w.manual ? "手で修正" : ""].filter(Boolean).join(" ")}</td></tr>`).join("")}
      <tr><td>合計</td><td>${tot.days}日</td><td></td><td></td><td></td><td>${durText(tot.real)}</td><td>${durText(tot.over)}</td><td></td></tr></tbody></table>
      <p style="margin-top:6mm">本人確認　＿＿＿＿＿＿　　園長確認　＿＿＿＿＿＿</p></div>`;
  }
  const title = document.title;
  document.title = `勤務表_${ui.ym}${ui.staff ? "_" + TS[ui.staff].name.replace(/\s/g, "") : ""}`;
  addEventListener("afterprint", () => { document.title = title; area.innerHTML = ""; }, { once: true });
  window.print();
}

/* ───────── 全体 ───────── */
function render() {
  history.replaceState(null, "", `#t=${ui.tab}&d=${ui.date}`);
  $("#tabs").innerHTML = [["day", "出退勤"], ["month", "勤務表"], ["cards", "カード・QR"]].map(([k, l]) => `<button class="${ui.tab === k ? "on" : ""}" data-tab="${k}">${l}</button>`).join("");
  if (ui.tab === "day") renderDay();
  else if (ui.tab === "month") renderMonth();
  else { $("#main").innerHTML = `<div id="cp"></div>`; cardsPanel($("#cp"), () => TC_STAFF.map(s => s.id), { toast, dialog }); }
}
$("#tabs").onclick = e => { const b = e.target.closest("[data-tab]"); if (b) { ui.tab = b.dataset.tab; render(); } };
bindDateNav($("#main"), () => ui.date, d => { ui.date = d; render(); });
$("#main").addEventListener("change", e => {
  if (e.target.id === "ymSel") { ui.ym = e.target.value; render(); }
  if (e.target.id === "stSel") { ui.staff = e.target.value; render(); }
});
$("#main").addEventListener("click", e => {
  if (ui.tab === "day") {
    const f = e.target.closest("[data-f]"); if (f) { ui.f = ui.f === f.dataset.f ? "all" : f.dataset.f; render(); return; }
    const ed = e.target.closest("[data-edit]"); if (ed) editTimes(ed.closest("[data-id]").dataset.id);
  }
  if (ui.tab === "month") {
    const ed = e.target.closest("[data-editday]"); if (ed) { editDate = ed.dataset.editday; return editTimes(ui.staff); }
    const r = e.target.closest("[data-staff]"); if (r) { ui.staff = r.dataset.staff; render(); return; }
    if (e.target.closest("#backAll")) { ui.staff = ""; render(); }
    if (e.target.closest("#csvBtn")) csvOut();
    if (e.target.closest("#printBtn")) printMonth();
  }
});
$("#resetPunch").onclick = () => dialog({ title: "サンプルに戻しますか？", html: "<p>打刻・修正・カードの登録が、すべてサンプルに戻ります。</p>",
  buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "danger", onClick: () => { resetPunch(); render(); toast("サンプルに戻しました"); } }] });
addEventListener("storage", e => { if (e.key === PUNCH_KEY) { reloadPunch(); if (ui.tab !== "cards" && !$(".dialog-backdrop")) render(); } });
render();
