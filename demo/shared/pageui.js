"use strict";
/* ───────── 登降園管理・出退勤管理で共通の小さな部品 ───────── */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const WK = ["日", "月", "火", "水", "木", "金", "土"];
const dLabel = iso => { const d = new Date(iso + "T00:00:00"); return `${d.getMonth() + 1}月${d.getDate()}日（${WK[d.getDay()]}）`; };
const hmText = t => (t ? t.replace(/^0(\d)/, "$1") : "");
const durText = m => (m == null ? "" : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`);
let toastTimer;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2400); }
/* buttons: [{ label, cls, onClick(close), keep }]  keep: true のときは onClick の中で close() を呼ぶまで閉じない */
function dialog({ title, html, buttons }) {
  const el = document.createElement("div");
  el.className = "dialog-backdrop";
  el.innerHTML = `<div class="dialog" role="alertdialog" aria-modal="true"><h3>${title}</h3><div class="dbody">${html}</div>
    <div class="btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ""}" data-i="${i}">${b.label}</button>`).join("")}</div></div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-i]");
    if (!b) { if (e.target === el) close(); return; }
    const d = buttons[b.dataset.i];
    if (!d.keep) close();
    d.onClick?.(close);
  });
  el.addEventListener("keydown", e => {
    if (e.key === "Escape") close();
    if (e.key === "Enter" && e.target.matches("input")) { e.preventDefault(); el.querySelector(".btn.primary, .btn.danger")?.click(); }
  });
  return el;
}
function dateNavHTML(iso) {
  const t = todayISO(), rel = iso === t ? "今日" : iso === addDays(t, -1) ? "昨日" : iso === addDays(t, 1) ? "明日" : "";
  return `<div class="dnav"><button class="nav" data-step="-1">‹ 前日</button>
    <label class="dpick">${dLabel(iso)}${rel ? `<span class="rel">${rel}</span>` : ""}<input type="date" data-date value="${iso}"></label>
    <button class="nav" data-step="1">翌日 ›</button><button class="btn today" data-today ${iso === t ? "disabled" : ""}>今日</button></div>`;
}
function bindDateNav(root, get, set) {
  root.addEventListener("click", e => {
    const s = e.target.closest("[data-step]"); if (s) set(addDays(get(), +s.dataset.step));
    if (e.target.closest("[data-today]")) set(todayISO());
  });
  root.addEventListener("change", e => { if (e.target.matches("[data-date]") && e.target.value) set(e.target.value); });
}
