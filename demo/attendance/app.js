"use strict";
/* ───────── 登降園管理：その日の登園・降園の時刻、カード・QR ───────── */

const ui = { tab: "day", date: todayISO(), cls: "all", f: "all" };
(() => { const p = new URLSearchParams(location.hash.slice(1)); if (p.get("t") === "cards") ui.tab = "cards"; if (/^\d{4}-\d{2}-\d{2}$/.test(p.get("d") || "")) ui.date = p.get("d"); })();

/* 欠席・遅刻・早退・お迎えの連絡 */
const MSG_TAG = { absence: "欠席連絡", late: "遅刻連絡", leaveEarly: "早退連絡", pickup: "お迎え変更" };
const msgsOf = (kid, iso) => (typeof MESSAGES === "undefined" ? [] : MESSAGES.filter(m => m.kid === kid && msgOn(m, iso) && MSG_TAG[m.type]));
const msgText = m => m.type === "absence" ? `${MSG_TAG[m.type]}：${m.f.reason}` : m.type === "pickup" ? `${MSG_TAG[m.type]}：${hmText(m.f.time)} ${m.f.who}` : `${MSG_TAG[m.type]}：${hmText(m.f.time)}${m.f.reason ? " " + m.f.reason : ""}`;

function kidRow(k) {
  const iso = ui.date, st = punchState(k.id, iso), ms = msgsOf(k.id, iso), absent = ms.some(m => m.type === "absence");
  const manual = st.list.some(p => p.via === "manual");
  const status = st.inside ? `<span class="pill green">登園中</span>` : st.out ? `<span class="pill blue">降園済み</span>` : absent ? `<span class="pill red">欠席</span>` : `<span class="pill gray">未登園</span>`;
  const viaOf = type => { const p = type === "in" ? st.list.find(x => x.type === "in") : [...st.list].reverse().find(x => x.type === "out"); return p ? PUNCH_VIA[p.via] : ""; };
  const tags = [...kidExtras(k.id, st).map(t => `<span class="tag ext">${t}</span>`), ...ms.map(m => `<span class="tag ${m.type === "absence" ? "ng" : "msg"}">${esc(msgText(m))}</span>`), manual ? `<span class="tag man">手で修正</span>` : ""].join("");
  return `<div class="row" data-id="${k.id}">
    <div class="who"><span class="av" style="background:${C[k.cls].color}">${esc(k.name.split(" ")[1]?.[0] || k.name[0])}</span><div><b>${esc(k.name)}</b><small>${C[k.cls].name}・${esc(k.nintei || "")}</small></div></div>
    <div class="st-cell">${status}</div>
    <div class="tm ${st.in ? "" : "none"}"><b>${st.in ? hmText(st.in) : "—"}</b>${st.in ? `<small>登園・${viaOf("in")}</small>` : ""}</div>
    <div class="tm ${st.out ? "" : "none"}"><b>${st.out ? hmText(st.out) : "—"}</b>${st.out ? `<small>降園・${viaOf("out")}</small>` : ""}</div>
    <div class="tags">${tags}</div>
    <div class="rx"><button class="btn small" data-edit>修正</button></div>
  </div>`;
}
function renderDay() {
  const iso = ui.date, kids = KIDS.filter(k => k.status === "enrolled" && (ui.cls === "all" || k.cls === ui.cls));
  const sum = { all: kids.length, in: 0, out: 0, none: 0, abs: 0 };
  const stOf = k => { const s = punchState(k.id, iso); return s.inside ? "in" : s.out ? "out" : msgsOf(k.id, iso).some(m => m.type === "absence") ? "abs" : "none"; };
  kids.forEach(k => sum[stOf(k)]++);
  const shown = kids.filter(k => ui.f === "all" || stOf(k) === ui.f);
  const groups = CLASSES.filter(c => ui.cls === "all" || c.id === ui.cls).map(c => [c, shown.filter(k => k.cls === c.id)]).filter(([, ks]) => ks.length);
  const log = punchesOn(iso).filter(p => isKidId(p.pid) && (ui.cls === "all" || K[p.pid]?.cls === ui.cls)).slice().reverse();
  $("#main").innerHTML = `
    <div class="bar2">${dateNavHTML(iso)}<span class="cp-sp"></span>
      <select class="sel" id="clsSel"><option value="all">全クラス</option>${CLASSES.map(c => `<option value="${c.id}" ${ui.cls === c.id ? "selected" : ""}>${c.name}</option>`).join("")}</select></div>
    <div class="stats">${[["all", "在籍", "", sum.all], ["in", "登園中", "green", sum.in], ["out", "降園済み", "blue", sum.out], ["none", "未登園", "gray", sum.none], ["abs", "欠席", "red", sum.abs]]
      .map(([k, l, c, n]) => `<button class="stat ${c} ${ui.f === k ? "on" : ""}" data-f="${k}"><small>${l}</small><b>${n}</b><span>名</span></button>`).join("")}</div>
    ${punchClosed(iso) && !log.length ? `<div class="card"><div class="empty2">休園日です</div></div>` : `
    <div class="card"><div class="row head"><div>園児</div><div>状態</div><div>登園</div><div>降園</div><div>保育・連絡</div><div></div></div>
      ${groups.map(([c, ks]) => `${ui.cls === "all" ? `<div class="grp"><i style="background:${c.color}"></i>${c.name}<small>${ks.length}名</small></div>` : ""}${ks.map(kidRow).join("")}`).join("") || `<div class="empty2">該当する園児はいません</div>`}
    </div>
    <details class="log"><summary>打刻の記録（${log.length}件）</summary><div class="log-list">${log.map(p => { const who = personOf(p.pid);
      return `<div class="log-row"><span class="t">${hmText(p.at)}</span><span>${esc(who?.name || p.pid)} <small>${esc(who?.sub || "")}</small></span><span class="ty ${p.type}">${p.type === "in" ? "登園" : "降園"}</span><span class="via"><small>${PUNCH_VIA[p.via]}</small></span><button class="btn small" data-undo="${p.id}">取り消す</button></div>`; }).join("") || `<div class="empty2">まだ打刻はありません</div>`}</div></details>`}`;
}
function editTimes(id) {
  const k = K[id], st = punchState(id, ui.date);
  dialog({ title: `${esc(k.name)}さんの登降園を修正`, html: `<p>${dLabel(ui.date)}の時刻を直します。打刻を忘れたときや、まちがえたときに使います。</p>
    <div class="dlg-grid"><label>登園<input type="time" class="tinput" id="eIn" value="${st.in}"></label><label>降園<input type="time" class="tinput" id="eOut" value="${st.out}"></label></div>
    <label class="dlg-full">理由<input class="tinput" id="eNote" placeholder="例：打刻忘れ（保護者に確認）"></label><p class="cp-err" id="eErr"></p>`,
    buttons: [{ label: "キャンセル" }, { label: "保存", cls: "primary", keep: true, onClick: close => {
      const i = $("#eIn").value, o = $("#eOut").value;
      if (o && !i) return ($("#eErr").textContent = "登園の時刻も入れてください");
      if (i && o && o < i) return ($("#eErr").textContent = "降園が登園より前になっています");
      setPunchTimes(id, ui.date, i, o, $("#eNote").value.trim() || "手で修正"); close(); render(); toast("修正しました");
    } }] });
}

let cards;
function render() {
  history.replaceState(null, "", `#t=${ui.tab}&d=${ui.date}`);
  $("#tabs").innerHTML = [["day", "登降園"], ["cards", "カード・QR"]].map(([k, l]) => `<button class="${ui.tab === k ? "on" : ""}" data-tab="${k}">${l}</button>`).join("");
  if (ui.tab === "day") renderDay();
  else { $("#main").innerHTML = `<div id="cp"></div>`; cards = cardsPanel($("#cp"), () => KIDS.filter(k => k.status === "enrolled").map(k => k.id), { toast, dialog }); }
}
$("#tabs").onclick = e => { const b = e.target.closest("[data-tab]"); if (b) { ui.tab = b.dataset.tab; render(); } };
bindDateNav($("#main"), () => ui.date, d => { ui.date = d; render(); });
$("#main").addEventListener("change", e => { if (e.target.id === "clsSel") { ui.cls = e.target.value; render(); } });
$("#main").addEventListener("click", e => {
  if (ui.tab !== "day") return;
  const f = e.target.closest("[data-f]"); if (f) { ui.f = ui.f === f.dataset.f ? "all" : f.dataset.f; render(); return; }
  const ed = e.target.closest("[data-edit]"); if (ed) return editTimes(ed.closest("[data-id]").dataset.id);
  const u = e.target.closest("[data-undo]");
  if (u) dialog({ title: "この打刻を取り消しますか？", html: "<p>打刻の記録から消えます。</p>", buttons: [{ label: "キャンセル" }, { label: "取り消す", cls: "danger", onClick: () => { const open = $(".log")?.open; undoPunch(ui.date, u.dataset.undo); render(); if (open) $(".log").open = true; toast("取り消しました"); } }] });
});
$("#resetPunch").onclick = () => dialog({ title: "サンプルに戻しますか？", html: "<p>打刻・修正・カードの登録が、すべてサンプルに戻ります。</p>",
  buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "danger", onClick: () => { resetPunch(); render(); toast("サンプルに戻しました"); } }] });
addEventListener("storage", e => { if (e.key === PUNCH_KEY) { reloadPunch(); if (ui.tab === "day" && !$(".dialog-backdrop")) render(); } });
setInterval(() => { if (ui.tab === "day" && ui.date === todayISO() && !$(".dialog-backdrop")) { const open = $(".log")?.open; punchSeed = {}; render(); if (open) $(".log").open = true; } }, 60000);
render();
