"use strict";
/* ───────── 勤務表：勤務パターンを決めて、月ごとに職員の勤務を入力する ───────── */

const thisYm = () => todayISO().slice(0, 7);
const ui = { tab: "grid", ym: thisYm(), brush: null };
(() => { const m = location.hash.match(/ym=(\d{4}-\d{2})/); if (m) ui.ym = m[1]; })();
const canEdit = () => ["admin", "chief"].includes(ME.perm);
const STAFF = () => ORG.staff.filter(s => s.active);
const ymAdd = (ym, n) => { const [y, m] = ym.split("-").map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const ymText = ym => `${+ym.slice(0, 4)}年${+ym.slice(5)}月`;
const daysIn = ym => new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
const isoOfDay = (ym, d) => `${ym}-${String(d).padStart(2, "0")}`;
const dowOf = iso => new Date(iso + "T00:00:00").getDay();
const isClosed = iso => dowOf(iso) === 0 || !!HOLIDAYS[iso] || !!MENU?.days?.[iso]?.closed || (!ORG.school.saturday && dowOf(iso) === 6);
const soft = hex => hex + "26"; // 色を薄く（透明度 15%）
const hm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const clsOf = s => { const c = (assignOf(s)?.cls || [])[0]; return ORG.classes.find(x => x.id === c)?.name || ""; };
const locked = () => !canEdit() || spMonth(ui.ym).fixed;
const codeHTML = p => (p ? `<span style="background:${soft(p.color)};color:${p.color}">${esc(p.code)}</span>` : "");

/* ───────── 全体 ───────── */
function render() {
  history.replaceState(null, "", `#ym=${ui.ym}`);
  $("#tabs").innerHTML = [["grid", "勤務表"], ["patterns", "勤務パターン"]].map(([k, l]) => `<button class="${ui.tab === k ? "on" : ""}" data-t="${k}">${l}</button>`).join("");
  $("#mnav").hidden = ui.tab !== "grid";
  $("#ymText").textContent = ymText(ui.ym);
  if (ui.tab === "grid") renderGrid(); else renderPatterns();
}

/* ───────── 勤務表 ───────── */
function renderGrid() {
  const ym = ui.ym, n = daysIn(ym), mon = spMonth(ym), staff = STAFF(), t = todayISO(), ro = locked();
  const days = Array.from({ length: n }, (_, i) => { const iso = isoOfDay(ym, i + 1), w = dowOf(iso); return { d: i + 1, iso, w, closed: isClosed(iso), cls: HOLIDAYS[iso] ? "hol" : w === 0 ? "sun" : w === 6 ? "sat" : "" }; });
  $("#tools").innerHTML = ui.tab !== "grid" ? "" : `
    ${!ro ? `<button class="btn" id="autoFill">いつもの勤務で埋める</button><button class="btn" id="clearM">この月を消す</button>` : ""}
    <button class="btn" id="csv">CSV</button><button class="btn" id="print">印刷</button>
    ${canEdit() && !mon.fixed ? `<button class="btn primary" id="fix">確定する</button>` : ""}`;
  const pats = SP.patterns;
  const filled = staff.reduce((a, s) => a + Object.keys(mon.cells[s.id] || {}).length, 0);
  let html = "";
  if (mon.fixed) html += `<div class="fixed-box">✓ この月の勤務表は確定しています（${esc(mon.fixedBy || "")}${mon.fixedAt ? `・${+mon.fixedAt.slice(5, 7)}/${+mon.fixedAt.slice(8, 10)}` : ""}）。${canEdit() ? `<button class="btn small" id="unfix">確定を取り消して直す</button>` : ""}</div>`;
  else if (!canEdit()) html += `<div class="ro-box">勤務表を作れるのは、管理者・主任です。ここでは見ることだけできます。</div>`;
  if (!ro) {
    html += `<div class="palette" id="palette">${pats.map(p => `<button class="pal ${ui.brush === p.id ? "on" : ""}" data-brush="${p.id}"><span class="code" style="background:${soft(p.color)};color:${p.color}">${esc(p.code)}</span><span>${esc(p.name)}<small>${p.off ? "休み" : `${hmText(p.start)}〜${hmText(p.end)}`}</small></span></button>`).join("")}
      <button class="pal ${ui.brush === "erase" ? "on" : ""}" data-brush="erase"><span class="code" style="background:var(--bg);color:var(--sub)">✕</span><span>消す<small>空欄にする</small></span></button></div>
      <p class="hint">${ui.brush ? `「${ui.brush === "erase" ? "消す" : esc(spPattern(ui.brush)?.name)}」を選んでいます。マスを押す（なぞる）と続けて入力できます。もう一度押すと選ぶのをやめます。` : "マスを押すと勤務を選べます。上の勤務を先に選ぶと、マスを押す（なぞる）だけで続けて入力できます。"}${!filled ? "　まだ入力がありません。「いつもの勤務で埋める」で下書きを作れます。" : ""}</p>`;
  }
  // 職員ごとの合計
  const sums = staff.map(s => {
    const row = mon.cells[s.id] || {}; let work = 0, off = 0, mins = 0;
    for (const v of Object.values(row)) { const p = spPattern(v); if (!p) continue; if (p.off) off++; else { work++; mins += spMinutes(p); } }
    return { work, off, mins };
  });
  // 日ごとの人数
  const workPats = pats.filter(p => !p.off), countRows = [{ label: "出勤", ids: workPats.map(p => p.id) }, ...["early", "late"].filter(id => spPattern(id)).map(id => ({ label: spPattern(id).name, ids: [id], need: true }))];
  html += `<div class="gwrap ${ro ? "ro" : ""} ${ui.brush ? "painting" : ""}"><table class="g" id="grid"><thead><tr><th class="nm">職員</th>${days.map(x => `<th class="${x.cls} ${x.iso === t ? "today" : ""}" title="${HOLIDAYS[x.iso] || ""}">${x.d}<small class="${x.cls}">${HOLIDAYS[x.iso] ? "祝" : WK[x.w]}</small></th>`).join("")}<th class="sum">出勤</th><th class="sum">休み</th><th class="sum">時間</th></tr></thead>
    <tbody>${staff.map((s, i) => `<tr><td class="nm"><b>${esc(s.name)}</b><small>${esc([clsOf(s), s.role, s.emp !== "常勤" ? s.emp : ""].filter(Boolean).join("・"))}</small></td>
      ${days.map(x => { const p = spPattern(mon.cells[s.id]?.[x.d]); return `<td class="c ${x.closed ? "closed" : ""} ${x.iso === t ? "today" : ""}" data-c="${s.id}:${x.d}" title="${p ? `${p.name}${p.off ? "" : ` ${hmText(p.start)}〜${hmText(p.end)}`}` : ""}">${codeHTML(p)}</td>`; }).join("")}
      <td class="sum">${sums[i].work || ""}</td><td class="sum">${sums[i].off || ""}</td><td class="sum">${sums[i].mins ? hm(sums[i].mins) : ""}</td></tr>`).join("")}</tbody>
    <tfoot>${countRows.map(r => `<tr><td class="nm">${esc(r.label)}</td>${days.map(x => { const c = staff.filter(s => r.ids.includes(mon.cells[s.id]?.[x.d])).length; const warn = r.need && filled && !x.closed && x.w !== 6 && c === 0; return `<td class="${warn ? "warn" : ""}" ${warn ? `title="${esc(r.label)}がいません"` : ""}>${c || (warn ? "0" : "")}</td>`; }).join("")}<td class="sum"></td><td class="sum"></td><td class="sum"></td></tr>`).join("")}</tfoot></table></div>`;
  $("#main").innerHTML = html;
  $("#printH").textContent = `勤務表　${ymText(ym)}　${ORG.school.name}`;
}

/* マスに入れる */
function setCell(sid, d, id) {
  const mon = spMonth(ui.ym), row = (mon.cells[sid] ||= {});
  if (!id) delete row[d]; else row[d] = id;
  const td = document.querySelector(`td[data-c="${sid}:${d}"]`);
  if (td) td.innerHTML = codeHTML(spPattern(id));
}
let painting = false;
function paintAt(td) {
  if (!td || !ui.brush) return;
  const [sid, d] = td.dataset.c.split(":");
  const cur = spMonth(ui.ym).cells[sid]?.[d] || null, next = ui.brush === "erase" ? null : ui.brush;
  if (cur !== next) setCell(sid, +d, next);
}
function openPop(td) {
  closePop();
  const [sid, d] = td.dataset.c.split(":"), s = STAFF().find(x => x.id === sid), iso = isoOfDay(ui.ym, +d), cur = spMonth(ui.ym).cells[sid]?.[d];
  const el = document.createElement("div");
  el.className = "pop";
  el.innerHTML = `<div class="ph"><b style="color:var(--text)">${esc(s.name)}</b>・${dLabel(iso)}${HOLIDAYS[iso] ? `（${esc(HOLIDAYS[iso])}）` : ""}</div>
    <div class="opts">${SP.patterns.map(p => `<button class="${cur === p.id ? "cur" : ""}" data-p="${p.id}"><span class="code" style="background:${soft(p.color)};color:${p.color}">${esc(p.code)}</span><span>${esc(p.name)}<small>${p.off ? "休み" : `${hmText(p.start)}〜${hmText(p.end)}`}</small></span></button>`).join("")}
    <button data-p=""><span class="code" style="background:#fff;color:var(--sub)">✕</span><span>消す</span></button></div>`;
  document.body.appendChild(el);
  const r = td.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
  el.style.top = (r.bottom + h + 8 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - h - 6)) + "px";
  el.onclick = e => { const b = e.target.closest("[data-p]"); if (!b) return; setCell(sid, +d, b.dataset.p || null); persistSP(); closePop(); renderGrid(); };
  setTimeout(() => document.addEventListener("pointerdown", outside), 0);
}
function outside(e) { if (!e.target.closest(".pop")) closePop(); }
function closePop() { document.querySelector(".pop")?.remove(); document.removeEventListener("pointerdown", outside); }

/* いつもの勤務で埋める（空いているマスだけ） */
function autoFill() {
  const ym = ui.ym, n = daysIn(ym), mon = spMonth(ym), staff = STAFF();
  const has = id => !!spPattern(id);
  let satTurn = 0, cnt = 0;
  for (let d = 1; d <= n; d++) {
    const iso = isoOfDay(ym, d), w = dowOf(iso), week = Math.floor((new Date(iso + "T00:00:00") - new Date(2026, 0, 4)) / 6048e5);
    const satWorkers = w === 6 ? new Set(staff.filter(s => s.shift !== "part").map(s => s.id).filter((_, i, a) => (i + satTurn) % 3 === 0)) : null;
    if (w === 6) satTurn++;
    for (const s of staff) {
      const row = (mon.cells[s.id] ||= {});
      if (row[d]) continue;
      let id;
      if (isClosed(iso)) id = "off";
      else if (w === 6) id = satWorkers.has(s.id) && has("sat") ? "sat" : "off";
      else if (s.shift === "rot") id = ["early", "mid", "late"][((s.rot || 0) + week) % 3];
      else id = { day: "day", cook: "cook", part: "part" }[s.shift] || "day";
      if (!has(id)) id = has("off") ? "off" : null;
      if (id) { row[d] = id; cnt++; }
    }
  }
  persistSP(); renderGrid(); toast(cnt ? `${cnt}マスを埋めました（あとから直せます）` : "空いているマスはありません");
}

/* 書き出し */
function csvOut() {
  const ym = ui.ym, n = daysIn(ym), mon = spMonth(ym);
  const rows = [["職員ID", "氏名", "職種", ...Array.from({ length: n }, (_, i) => `${i + 1}日（${WK[dowOf(isoOfDay(ym, i + 1))]}）`), "出勤日数", "休み", "勤務時間"]];
  for (const s of STAFF()) {
    const r = mon.cells[s.id] || {}; let w = 0, o = 0, m = 0;
    const cells = Array.from({ length: n }, (_, i) => { const p = spPattern(r[i + 1]); if (p) { if (p.off) o++; else { w++; m += spMinutes(p); } } return p ? p.name : ""; });
    rows.push([s.id, s.name, s.role, ...cells, w, o, hm(m)]);
  }
  rows.push([], ["勤務パターン"], ...SP.patterns.map(p => [p.code, p.name, p.off ? "休み" : `${p.start}〜${p.end}（休憩${p.brk || 0}分）`]));
  const csv = "﻿" + rows.map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `勤務表_${ym}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("CSVを保存しました");
}

/* ───────── 勤務パターン ───────── */
function renderPatterns() {
  $("#tools").innerHTML = canEdit() ? `<button class="btn primary" id="addPat">＋ パターンを追加</button>` : "";
  const ro = !canEdit(), used = id => Object.values(SP.months).some(m => Object.values(m.cells).some(r => Object.values(r).includes(id)));
  $("#main").innerHTML = `<div class="card"><h3>勤務パターン</h3>
    <p class="note" style="margin-top:-6px">勤務表で使う勤務の種類です。「記号」は勤務表のマスに出る1文字です。${ro ? "パターンを変えられるのは、管理者・主任です。" : "変えると、その場で保存されます。"}</p>
    <div class="twrap"><table class="pt"><thead><tr><th>記号</th><th>名前</th><th>色</th><th>休み</th><th>始業</th><th>終業</th><th>休憩（分）</th><th>勤務時間</th><th></th></tr></thead><tbody>
    ${SP.patterns.map(p => `<tr data-pid="${p.id}">
      <td><input type="text" class="cd" maxlength="2" data-f="code" value="${esc(p.code)}" ${ro ? "disabled" : ""}></td>
      <td><input type="text" data-f="name" value="${esc(p.name)}" ${ro ? "disabled" : ""}></td>
      <td><input type="color" data-f="color" value="${p.color}" ${ro ? "disabled" : ""}></td>
      <td><label class="switch"><input type="checkbox" data-f="off" ${p.off ? "checked" : ""} ${ro ? "disabled" : ""}><span></span></label></td>
      <td>${p.off ? "" : `<input type="time" data-f="start" value="${p.start}" ${ro ? "disabled" : ""}>`}</td>
      <td>${p.off ? "" : `<input type="time" data-f="end" value="${p.end}" ${ro ? "disabled" : ""}>`}</td>
      <td>${p.off ? "" : `<input type="number" min="0" max="180" step="5" data-f="brk" value="${p.brk || 0}" ${ro ? "disabled" : ""}>`}</td>
      <td class="h">${p.off ? "休み" : hm(spMinutes(p))}</td>
      <td>${ro ? "" : `<button class="btn small danger" data-del="${p.id}" ${used(p.id) ? `title="勤務表で使っています"` : ""}>削除</button>`}</td></tr>`).join("")}
    </tbody></table></div>
    <p class="note">勤務時間＝終業−始業−休憩。出退勤管理では、始業より遅い出勤を「遅れ」、終業より早い退勤を「早く退勤」として表示します。</p></div>`;
}

/* ───────── 操作 ───────── */
$("#tabs").onclick = e => { const b = e.target.closest("[data-t]"); if (b) { ui.tab = b.dataset.t; closePop(); render(); } };
$("#mnav").onclick = e => { const b = e.target.closest("[data-m]"); if (b) { ui.ym = ymAdd(ui.ym, +b.dataset.m); closePop(); render(); } };
$("#tools").addEventListener("click", e => {
  const id = e.target.closest("button")?.id;
  if (id === "autoFill") autoFill();
  if (id === "clearM") dialog({ title: `${ymText(ui.ym)}の勤務表を消しますか？`, html: "<p>この月に入力した勤務が、すべて空欄になります。</p>",
    buttons: [{ label: "キャンセル" }, { label: "消す", cls: "danger", onClick: () => { spMonth(ui.ym).cells = {}; persistSP(); renderGrid(); toast("消しました"); } }] });
  if (id === "csv") csvOut();
  if (id === "print") window.print();
  if (id === "fix") {
    const mon = spMonth(ui.ym), empty = STAFF().reduce((a, s) => a + (daysIn(ui.ym) - Object.keys(mon.cells[s.id] || {}).length), 0);
    dialog({ title: `${ymText(ui.ym)}の勤務表を確定しますか？`, html: `<p>確定すると、取り消すまで直せなくなります。${empty ? `<br><b style="color:#B25E00">まだ空欄が${empty}マスあります。</b>空欄の日は、出退勤管理ではいつもの勤務として扱います。` : ""}</p>`,
      buttons: [{ label: "キャンセル" }, { label: "確定する", cls: "primary", onClick: () => { Object.assign(mon, { fixed: true, fixedBy: ME.name, fixedAt: aprNow() }); ui.brush = null; persistSP(); renderGrid(); toast("確定しました"); } }] });
  }
  if (id === "addPat") {
    const used = new Set(SP.patterns.map(p => p.code));
    const code = ["A", "B", "C", "D", "E", "F", "G", "H"].find(c => !used.has(c)) || "?";
    SP.patterns.splice(SP.patterns.findIndex(p => p.off) < 0 ? SP.patterns.length : SP.patterns.findIndex(p => p.off), 0, { id: "p" + Date.now().toString(36), code, name: "新しい勤務", start: "09:00", end: "18:00", brk: 60, color: "#FF9F0A" });
    persistSP(); renderPatterns(); toast("パターンを追加しました");
  }
});
$("#main").addEventListener("click", e => {
  if (e.target.closest("#unfix")) { const mon = spMonth(ui.ym); mon.fixed = false; persistSP(); renderGrid(); toast("確定を取り消しました"); return; }
  const b = e.target.closest("[data-brush]"); if (b) { ui.brush = ui.brush === b.dataset.brush ? null : b.dataset.brush; renderGrid(); return; }
  const dl = e.target.closest("[data-del]");
  if (dl) {
    const p = spPattern(dl.dataset.del);
    dialog({ title: `「${esc(p.name)}」を削除しますか？`, html: `<p>${dl.title ? "勤務表でこのパターンを入れたマスは、空欄になります。" : "削除します。"}</p>`,
      buttons: [{ label: "キャンセル" }, { label: "削除", cls: "danger", onClick: () => {
        SP.patterns = SP.patterns.filter(x => x.id !== p.id);
        Object.values(SP.months).forEach(m => Object.values(m.cells).forEach(r => { for (const d in r) if (r[d] === p.id) delete r[d]; }));
        persistSP(); renderPatterns(); toast("削除しました");
      } }] });
  }
});
$("#main").addEventListener("change", e => {
  const tr = e.target.closest("[data-pid]"), f = e.target.dataset.f; if (!tr || !f) return;
  const p = spPattern(tr.dataset.pid), v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
  if (f === "code" && !String(v).trim()) { e.target.value = p.code; return; }
  if (f === "name" && !String(v).trim()) { e.target.value = p.name; return; }
  if ((f === "start" || f === "end") && !v) { e.target.value = p[f]; return; }
  p[f] = f === "brk" ? Math.max(0, +v || 0) : typeof v === "string" ? v.trim() : v;
  if (f === "off" && !v && !p.start) Object.assign(p, { start: "09:00", end: "18:00", brk: 60 });
  persistSP(); renderPatterns(); toast("保存しました");
});
/* マスを押す・なぞる */
$("#main").addEventListener("pointerdown", e => {
  const td = e.target.closest("td[data-c]"); if (!td || locked()) return;
  if (!ui.brush) return;
  e.preventDefault(); painting = true; td.releasePointerCapture?.(e.pointerId); paintAt(td);
});
$("#main").addEventListener("pointermove", e => { if (painting) paintAt(document.elementFromPoint(e.clientX, e.clientY)?.closest("td[data-c]")); });
addEventListener("pointerup", () => { if (painting) { painting = false; persistSP(); renderGrid(); } });
addEventListener("pointercancel", () => { if (painting) { painting = false; persistSP(); renderGrid(); } });
$("#main").addEventListener("click", e => { const td = e.target.closest("td[data-c]"); if (td && !locked() && !ui.brush) openPop(td); });
addEventListener("keydown", e => { if (e.key === "Escape") { closePop(); if (ui.brush) { ui.brush = null; renderGrid(); } } });
addEventListener("scroll", closePop, true);
$("#meBox").innerHTML = meSelectHTML(); bindMeSelect();
$("#reset").onclick = () => dialog({ title: "元に戻しますか？", html: "<p>入力した勤務表と、変えた勤務パターンが、すべてはじめの状態に戻ります。</p>",
  buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "danger", onClick: () => { resetSP(); ui.brush = null; render(); toast("元に戻しました"); } }] });
render();
