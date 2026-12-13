"use strict";
/* ───────── カード・QRの管理（登降園管理・出退勤管理で共通） ─────────
   ../shared/punch.js と ../shared/qr.js の後に読み込む。
   cardsPanel(el, ids, { toast, dialog }) で、一覧・ICカード登録・QRカード印刷を表示する。 */

function cardsPanel(el, ids, ui) {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const sel = new Set();
  let q = "";
  function render() {
    const list = ids().filter(id => { const p = personOf(id); return p && (!q || (p.name + p.sub + id).includes(q)); });
    const reg = list.filter(id => cardOf(id)).length;
    el.innerHTML = `
      <div class="cp-top">
        <div class="cp-stat"><b>${reg}</b> / ${list.length}名 ICカード登録済み</div>
        <input type="search" class="cp-q" placeholder="名前・IDで探す" value="${esc(q)}">
        <span class="cp-sp"></span>
        <button class="btn" data-a="all">${sel.size === list.length && list.length ? "選択をやめる" : "すべて選ぶ"}</button>
        <button class="btn primary" data-a="print" ${sel.size ? "" : "disabled"}>QRカードを印刷${sel.size ? `（${sel.size}枚）` : ""}</button>
      </div>
      <div class="cp-list">${list.map(id => {
        const p = personOf(id), c = cardOf(id);
        return `<div class="cp-row ${sel.has(id) ? "sel" : ""}" data-id="${id}">
          <label class="cp-chk"><input type="checkbox" data-a="sel" ${sel.has(id) ? "checked" : ""}></label>
          <span class="cp-av" style="background:${p.color}">${esc(p.name.split(" ")[1]?.[0] || p.name[0])}</span>
          <div class="cp-who"><b>${esc(p.name)}</b><small>${esc(p.sub)}・ID ${id}</small></div>
          <div class="cp-card">${c ? `<span class="cp-ok">ICカード ${esc(c.slice(0, 4))}…${esc(c.slice(-4))}</span>` : `<span class="cp-no">ICカード未登録</span>`}</div>
          <div class="cp-acts"><button class="btn small" data-a="reg">${c ? "カードを変える" : "カードを登録"}</button>${c ? `<button class="btn small" data-a="unreg">解除</button>` : ""}<button class="btn small" data-a="qr">QR</button></div>
        </div>`;
      }).join("") || `<div class="cp-empty">見つかりませんでした</div>`}</div>
      <p class="cp-hint">QRコードには「KDM:」と ID（園児は K から、職員は S から始まる番号）が入っています。打刻の画面は、この ID で園児か職員かを見分けます。カードやQRをなくしたときは、カードを変える・QRを印刷し直してください（ICカードは古いカードが使えなくなります）。</p>`;
  }
  el.addEventListener("input", e => { if (e.target.classList.contains("cp-q")) { q = e.target.value; const pos = e.target.selectionStart; render(); const i = el.querySelector(".cp-q"); i.focus(); i.setSelectionRange(pos, pos); } });
  el.addEventListener("click", e => {
    const a = e.target.closest("[data-a]")?.dataset.a, id = e.target.closest("[data-id]")?.dataset.id;
    if (!a) return;
    if (a === "sel") { sel.has(id) ? sel.delete(id) : sel.add(id); render(); }
    if (a === "all") { const list = ids().filter(x => { const p = personOf(x); return p && (!q || (p.name + p.sub + x).includes(q)); }); if (sel.size === list.length) sel.clear(); else list.forEach(x => sel.add(x)); render(); }
    if (a === "print") printQR([...sel]);
    if (a === "qr") showQR(id);
    if (a === "unreg") ui.dialog({ title: "ICカードの登録を解除しますか？", html: `<p>${esc(personOf(id).name)}さんのカードで打刻できなくなります。</p>`,
      buttons: [{ label: "キャンセル" }, { label: "解除する", cls: "danger", onClick: () => { unregisterCard(id); render(); ui.toast("解除しました"); } }] });
    if (a === "reg") registerFlow(id);
  });
  function registerFlow(id) {
    const p = personOf(id);
    ui.dialog({ title: `${esc(p.name)}さんのICカードを登録`,
      html: `<p>パソコン・タブレットにつないだカードリーダーに、カードをかざしてください。カードの番号が下に入ります。<br>（番号を手で入力することもできます）</p>
        <input class="cp-uid" id="cpUid" placeholder="カードの番号" autocomplete="off" autocapitalize="characters" spellcheck="false">
        <p class="cp-err" id="cpErr"></p>`,
      buttons: [{ label: "キャンセル" }, { label: "登録する", cls: "primary", keep: true, onClick: close => {
        const v = document.getElementById("cpUid").value.trim().toUpperCase().replace(/\s/g, "");
        const err = document.getElementById("cpErr");
        if (v.length < 4 || !/^[0-9A-Z]+$/.test(v)) { err.textContent = "カードの番号を読み取れていません"; return; }
        const other = pidOfCard(v);
        if (other && other !== id) { err.textContent = `このカードは ${personOf(other)?.name || other} さんに登録されています`; return; }
        registerCard(v, id); close(); render(); ui.toast("カードを登録しました");
      } }] });
    setTimeout(() => document.getElementById("cpUid")?.focus(), 50);
  }
  function showQR(id) {
    const p = personOf(id);
    ui.dialog({ title: `${esc(p.name)}さんのQRコード`, html: `<div class="cp-qrbig">${qrSVG(qrPayload(id), 220)}<div>${esc(p.sub)}・ID ${id}</div></div>`,
      buttons: [{ label: "閉じる" }, { label: "印刷する", cls: "primary", onClick: () => printQR([id]) }] });
  }
  function printQR(list) {
    const area = document.getElementById("printArea");
    area.innerHTML = `<div class="qr-sheet">${list.map(id => { const p = personOf(id);
      return `<div class="qr-card"><div class="qc-top" style="background:${p.color}">${esc(SCHOOL)}　${p.kind === "kid" ? "園児カード" : "職員カード"}</div>
        <div class="qc-body">${qrSVG(qrPayload(id), 120)}<div class="qc-who"><small>${esc(p.sub)}</small><b>${esc(p.name)}</b><span>ID ${id}</span></div></div></div>`; }).join("")}</div>`;
    const title = document.title;
    document.title = `QRカード_${list.length}枚`;
    addEventListener("afterprint", () => { document.title = title; area.innerHTML = ""; }, { once: true });
    window.print();
  }
  render();
  return { render };
}
