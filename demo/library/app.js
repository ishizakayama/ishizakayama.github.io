"use strict";
/* ───────── 資料室：よく使う書類・マニュアルを見る・追加する ───────── */

const ui = { view: "all", cat: "all", q: "", sort: "new" };
const FT = {
  sample: { label: "書式", color: "#5E5CE6" }, pdf: { label: "PDF", color: "#E5484D" }, word: { label: "Word", color: "#2B6CD9" },
  excel: { label: "Excel", color: "#1E8E3E" }, ppt: { label: "PPT", color: "#D9692B" }, image: { label: "画像", color: "#AF52DE" },
  link: { label: "リンク", color: "#4FB6C9" }, other: { label: "ファイル", color: "#8E8E93" },
};
function ftOf(d) {
  if (d.type === "sample") return "sample";
  if (d.type === "link") return "link";
  const n = (d.file?.name || "").toLowerCase(), m = d.file?.mime || "";
  if (n.endsWith(".pdf") || m === "application/pdf") return "pdf";
  if (/\.(docx?|rtf)$/.test(n)) return "word";
  if (/\.(xlsx?|csv)$/.test(n)) return "excel";
  if (/\.(pptx?|key)$/.test(n)) return "ppt";
  if (m.startsWith("image/")) return "image";
  return "other";
}
const sizeText = b => (b == null ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))}KB` : `${(b / 1024 / 1024).toFixed(1)}MB`);
const dText = at => { const d = new Date(at.slice(0, 10) + "T00:00:00"); return `${d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + "/" : ""}${d.getMonth() + 1}/${d.getDate()}`; };
const visible = () => LIB.docs.filter(d => canSeeLib(d));

/* ───────── 一覧 ───────── */
function render() {
  const all = visible(), favs = myFavs(), rec = myRecent();
  $("#views").innerHTML = [["all", "すべて", all.length], ["fav", "★ よく使う", all.filter(d => favs.includes(d.id)).length], ["recent", "最近見た", rec.filter(id => all.some(d => d.id === id)).length]]
    .map(([k, l, n]) => `<button class="${ui.view === k ? "on" : ""}" data-v="${k}">${l}<small>${n}</small></button>`).join("");
  const inView = all.filter(d => ui.view === "all" || (ui.view === "fav" ? favs.includes(d.id) : rec.includes(d.id)));
  $("#cats").innerHTML = [["all", "すべての分類", null], ...Object.entries(LIB_CATS).map(([k, c]) => [k, c.label, c.color])]
    .map(([k, l, c]) => { const n = k === "all" ? inView.length : inView.filter(d => d.cat === k).length; return k !== "all" && !n ? "" : `<button class="chip ${ui.cat === k ? "on" : ""}" data-cat="${k}">${c ? `<i style="background:${c}"></i>` : ""}${l}<small>${n}</small></button>`; }).join("");
  const q = ui.q.replace(/\s/g, "").toLowerCase();
  let list = inView.filter(d => (ui.cat === "all" || d.cat === ui.cat) && (!q || (d.title + d.desc + (d.file?.name || "")).replace(/\s/g, "").toLowerCase().includes(q)));
  if (ui.view === "recent") list.sort((a, b) => rec.indexOf(a.id) - rec.indexOf(b.id));
  else if (ui.sort === "name") list.sort((a, b) => a.title.localeCompare(b.title, "ja"));
  else if (ui.sort === "views") list.sort((a, b) => (b.views || 0) - (a.views || 0));
  else list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  $("#addBtn").hidden = !canAddLib();
  if (!list.length) {
    $("#list").innerHTML = `<div class="empty">${q ? "見つかりませんでした" : ui.view === "fav" ? "★を押した資料が、ここに並びます。<br>よく使う書類に★をつけておくと、すぐに開けます。" : ui.view === "recent" ? "まだ資料を開いていません" : "資料はありません"}</div>`;
    return;
  }
  const card = d => {
    const ft = FT[ftOf(d)], c = LIB_CATS[d.cat];
    return `<div class="doc" data-id="${d.id}" role="button" tabindex="0">
      <div class="ft" style="background:${ft.color}">${ft.label}</div>
      <div><div class="t">${esc(d.title)}</div><div class="d">${esc(d.desc || "")}</div></div>
      <button class="star ${favs.includes(d.id) ? "on" : ""}" data-star="${d.id}" aria-label="よく使う">${favs.includes(d.id) ? "★" : "☆"}</button>
      <div class="m"><span class="cat-dot"><i style="background:${c.color}"></i>${c.label}</span><span>${dText(d.updatedAt)} 更新</span><span>${esc(d.by)}</span>${d.file ? `<span>${sizeText(d.file.size)}</span>` : ""}${d.scope === "lead" ? `<span class="pill orange">管理者・主任のみ</span>` : ""}</div></div>`;
  };
  // 「すべて」で絞り込みがないときは、★の資料を上にまとめる
  if (ui.view === "all" && ui.cat === "all" && !q && list.some(d => favs.includes(d.id))) {
    const f = list.filter(d => favs.includes(d.id)), o = list.filter(d => !favs.includes(d.id));
    $("#list").innerHTML = `<div class="sec-h">★ よく使う</div><div class="grid">${f.map(card).join("")}</div>${o.length ? `<div class="sec-h">ほかの資料</div><div class="grid">${o.map(card).join("")}</div>` : ""}`;
  } else $("#list").innerHTML = `<div class="grid">${list.map(card).join("")}</div>`;
}

/* ───────── 見る ───────── */
let viewerUrl = "";
async function openDoc(id) {
  const d = LIB.docs.find(x => x.id === id); if (!d) return;
  if (d.type === "link") { libTouch(id); render(); window.open(d.url, "_blank", "noopener"); return; }
  libTouch(id);
  const kind = ftOf(d), favs = myFavs();
  const el = document.createElement("div");
  el.className = "viewer";
  el.innerHTML = `<div class="vbox" role="dialog" aria-modal="true"><div class="vhead">
      <button class="btn" data-a="close">閉じる</button>
      <div class="vt"><b>${esc(d.title)}</b><small>${LIB_CATS[d.cat].label}・${dText(d.updatedAt)} 更新・${esc(d.by)}${d.file ? `・${esc(d.file.name)}` : ""}</small></div>
      <button class="btn" data-a="star">${favs.includes(d.id) ? "★ よく使う" : "☆ よく使う"}</button>
      ${canEditLib(d) ? `<button class="btn" data-a="edit">編集</button>` : ""}
      ${d.type === "file" ? `<button class="btn" data-a="dl">ダウンロード</button>` : ""}
      ${kind === "sample" || kind === "pdf" || kind === "image" ? `<button class="btn primary" data-a="print">印刷</button>` : ""}
    </div><div class="vbody" id="vbody"><div class="vmsg">読み込んでいます…</div></div></div>`;
  document.body.appendChild(el);
  document.body.style.overflow = "hidden";
  const close = () => { el.remove(); document.body.style.overflow = ""; if (viewerUrl) { URL.revokeObjectURL(viewerUrl); viewerUrl = ""; } render(); };
  el.addEventListener("click", e => {
    if (e.target === el) return close();
    const a = e.target.closest("[data-a]")?.dataset.a; if (!a) return;
    if (a === "close") close();
    if (a === "star") { toggleFav(d.id); e.target.closest("[data-a]").textContent = myFavs().includes(d.id) ? "★ よく使う" : "☆ よく使う"; }
    if (a === "edit") { close(); editDoc(d.id); }
    if (a === "dl" && viewerUrl) { const x = document.createElement("a"); x.href = viewerUrl; x.download = d.file.name; x.click(); }
    if (a === "print") {
      if (kind === "pdf") { const f = $("#vbody iframe"); try { f.contentWindow.focus(); f.contentWindow.print(); } catch (err) { window.open(viewerUrl, "_blank"); } }
      else window.print();
    }
  });
  el.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  const body = $("#vbody");
  if (d.type === "sample") { body.innerHTML = `<p class="sample-note">見本の資料です（架空の園の内容）。そのまま印刷して使えます。</p><div class="paper">${(SAMPLES[d.sample] || (() => "<p>（内容がありません）</p>"))()}</div>`; return; }
  let blob = null; try { blob = await LibDB.get(d.id); } catch (e) {}
  if (!blob) { body.innerHTML = `<div class="vmsg">ファイルが見つかりません。<br>試作版のため、ファイルは追加した端末の中にだけ保存されています。</div>`; return; }
  // 表示する形式をこちらで決める（中身がHTMLのファイルを、名前だけ変えて入れても、ページとして動かないように）
  if (kind === "pdf") blob = new Blob([blob], { type: "application/pdf" });
  else if (kind === "image" && !/^image\/(png|jpeg|gif|webp|svg\+xml|heic|avif)$/.test(blob.type)) blob = new Blob([blob], { type: "image/png" });
  viewerUrl = URL.createObjectURL(blob);
  if (kind === "pdf") body.innerHTML = `<iframe src="${viewerUrl}" title="${esc(d.title)}"></iframe>`;
  else if (kind === "image") body.innerHTML = `<img src="${viewerUrl}" alt="${esc(d.title)}">`;
  else body.innerHTML = `<div class="vmsg">${FT[kind].label}のファイルは、ここでは中身を表示できません。<br>「ダウンロード」を押して、${kind === "word" ? "Word" : kind === "excel" ? "Excel" : kind === "ppt" ? "PowerPoint" : "対応するアプリ"}で開いてください。<br><br><button class="btn primary" data-a="dl">ダウンロード</button></div>`;
}
function toggleFav(id) {
  const f = myFavs(), i = f.indexOf(id);
  if (i >= 0) f.splice(i, 1); else f.unshift(id);
  persistLib(); toast(i >= 0 ? "よく使うから外しました" : "よく使うに入れました");
}

/* ───────── 追加・編集 ───────── */
function editDoc(id) {
  const d = id ? LIB.docs.find(x => x.id === id) : null;
  let type = d?.type === "link" ? "link" : "file", picked = null;
  const isSample = d?.type === "sample";
  const el = dialog({ title: d ? "資料を編集" : "資料を追加", html: `
    <div class="fld"><label>資料の名前<span class="req">必須</span></label><input class="inp" id="fT" value="${esc(d?.title || "")}" placeholder="例：登園届"></div>
    <div class="fld"><label>分類</label><select class="inp" id="fC">${Object.entries(LIB_CATS).map(([k, c]) => `<option value="${k}" ${(d?.cat || "form") === k ? "selected" : ""}>${c.label}</option>`).join("")}</select></div>
    <div class="fld"><label>説明</label><textarea class="inp" id="fD" rows="2" placeholder="どんなときに使うか">${esc(d?.desc || "")}</textarea></div>
    ${isSample ? "" : `<div class="fld"><div class="lb">中身</div><div class="radio-row"><button class="chip ${type === "file" ? "on" : ""}" data-type="file">ファイル</button><button class="chip ${type === "link" ? "on" : ""}" data-type="link">リンク（URL）</button></div>
      <div id="fileBox" ${type === "file" ? "" : "hidden"} style="margin-top:8px"><label class="drop ${d?.file ? "has" : ""}" id="drop"><input type="file" id="fF" hidden><span id="dropTx">${d?.file ? `${esc(d.file.name)}（${sizeText(d.file.size)}）<br><b>別のファイルにする</b>` : "<b>ファイルを選ぶ</b><br>PDF・Word・Excel・画像など（20MBまで）"}</span></label></div>
      <div id="linkBox" ${type === "link" ? "" : "hidden"} style="margin-top:8px"><input class="inp" id="fU" type="url" value="${esc(d?.url || "")}" placeholder="https://"></div></div>`}
    <div class="fld"><div class="lb">見られる人</div><div class="radio-row">${Object.entries(LIB_SCOPES).map(([k, l]) => `<button class="chip ${(d?.scope || "all") === k ? "on" : ""}" data-scope="${k}" ${!isLead() && k === "lead" ? "disabled" : ""}>${l}</button>`).join("")}</div></div>
    <p class="err" id="fErr"></p>`,
    buttons: [...(d ? [{ label: "削除", cls: "danger", keep: true, onClick: close => delDoc(d, close) }] : []), { label: "キャンセル" }, { label: "保存", cls: "primary", keep: true, onClick: close => save(close) }] });
  el.querySelector(".dialog").classList.add("wide");
  let scope = d?.scope || "all";
  el.addEventListener("click", e => {
    const t = e.target.closest("[data-type]");
    if (t) { type = t.dataset.type; el.querySelectorAll("[data-type]").forEach(b => b.classList.toggle("on", b === t)); $("#fileBox").hidden = type !== "file"; $("#linkBox").hidden = type !== "link"; }
    const s = e.target.closest("[data-scope]");
    if (s && !s.disabled) { scope = s.dataset.scope; el.querySelectorAll("[data-scope]").forEach(b => b.classList.toggle("on", b === s)); }
  });
  $("#fF")?.addEventListener("change", e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 20 * 1024 * 1024) { $("#fErr").textContent = "20MBより大きいファイルは追加できません"; return; }
    picked = f; $("#fErr").textContent = "";
    $("#drop").classList.add("has"); $("#dropTx").innerHTML = `${esc(f.name)}（${sizeText(f.size)}）<br><b>別のファイルにする</b>`;
    if (!$("#fT").value.trim()) $("#fT").value = f.name.replace(/\.[^.]+$/, "");
  });
  async function save(close) {
    const title = $("#fT").value.trim(), url = $("#fU")?.value.trim() || "";
    if (!title) return ($("#fErr").textContent = "資料の名前を入れてください");
    if (!isSample && type === "file" && !picked && !d?.file) return ($("#fErr").textContent = "ファイルを選んでください");
    if (!isSample && type === "link" && !/^https?:\/\/\S+$/.test(url)) return ($("#fErr").textContent = "https:// から始まるURLを入れてください");
    const now = aprNow(), rec = d || { id: "L" + String(++LIB.seq).padStart(3, "0"), by: ME.name, byId: ME.id, at: now, views: 0 };
    Object.assign(rec, { title, cat: $("#fC").value, desc: $("#fD").value.trim(), scope, updatedAt: now });
    if (!isSample) {
      if (type === "link") { rec.type = "link"; rec.url = url; if (rec.file) { delete rec.file; LibDB.del(rec.id).catch(() => {}); } }
      else {
        rec.type = "file"; delete rec.url;
        if (picked) {
          try { await LibDB.put(rec.id, picked); } catch (e) { return ($("#fErr").textContent = "ファイルを保存できませんでした（端末の空きを確かめてください）"); }
          rec.file = { name: picked.name, size: picked.size, mime: picked.type };
        }
      }
    }
    if (!d) LIB.docs.push(rec);
    persistLib(); close(); render(); toast(d ? "保存しました" : "資料を追加しました");
  }
}
function delDoc(d, closeEdit) {
  dialog({ title: "削除しますか？", html: `<p>「${esc(d.title)}」を資料室から削除します。元に戻せません。</p>`,
    buttons: [{ label: "キャンセル" }, { label: "削除", cls: "danger", onClick: () => {
      LIB.docs = LIB.docs.filter(x => x.id !== d.id);
      Object.values(LIB.favs).forEach(f => { const i = f.indexOf(d.id); if (i >= 0) f.splice(i, 1); });
      Object.values(LIB.recent).forEach(f => { const i = f.indexOf(d.id); if (i >= 0) f.splice(i, 1); });
      LibDB.del(d.id).catch(() => {});
      persistLib(); closeEdit(); render(); toast("削除しました");
    } }] });
}

/* ───────── 操作 ───────── */
$("#views").onclick = e => { const b = e.target.closest("[data-v]"); if (b) { ui.view = b.dataset.v; ui.cat = "all"; render(); } };
$("#cats").onclick = e => { const b = e.target.closest("[data-cat]"); if (b) { ui.cat = b.dataset.cat; render(); } };
$("#q").oninput = e => { ui.q = e.target.value; render(); };
$("#sort").onchange = e => { ui.sort = e.target.value; render(); };
$("#addBtn").onclick = () => editDoc(null);
$("#list").addEventListener("click", e => {
  const s = e.target.closest("[data-star]"); if (s) { toggleFav(s.dataset.star); render(); return; }
  const c = e.target.closest("[data-id]"); if (c) openDoc(c.dataset.id);
});
$("#list").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("[data-id]")) openDoc(e.target.dataset.id); });
$("#meBox").innerHTML = meSelectHTML(); bindMeSelect();
$("#reset").onclick = () => dialog({ title: "サンプルに戻しますか？", html: "<p>追加した資料・★・最近見た資料が、すべてサンプルに戻ります。</p>",
  buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "danger", onClick: async () => { await resetLib(); render(); toast("サンプルに戻しました"); } }] });
render();
