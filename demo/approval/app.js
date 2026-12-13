"use strict";
/* ───────── 承認トレイ：お知らせ・ドキュメンテーション・アンケート・記録を、公開の前に承認する ─────────
   それぞれのデータ（お知らせ・ドキュメンテーション・アンケート・記録と計画）の「承認待ち」を集めて表示する。 */

const ui = { tab: "pending", kind: "all" };
const approver = canApprove();
const atText = at => { if (!at) return ""; const d = new Date(at.slice(0, 10) + "T00:00:00"), t = todayISO(); return `${at.slice(0, 10) === t ? "今日" : at.slice(0, 10) === addDays(t, -1) ? "昨日" : `${d.getMonth() + 1}/${d.getDate()}（${WK[d.getDay()]}）`} ${hmText(at.slice(11, 16))}`; };
const clsText = t => (t.kids ? targetLabel(t) : t.all ? "全園児" : (t.classes || []).map(c => C[c]?.name).filter(Boolean).join("・") || "（宛先なし）");
const recTitle = d => { const v = d.values || {}; return d.kind === "plan" ? `${v.type || "指導案"}：${v.activity || "（活動名なし）"}` : d.kind === "incident" ? `${v.kind || "ヒヤリハット"}：${v.kid || "（対象園児なし）"}` : `苦情受付：${(v.content || "（内容なし）").split("\n")[0]}`; };

/* ── すべての承認待ち・差し戻しを、同じ形にまとめる ── */
function collect() {
  const out = [];
  BROADCASTS.forEach(b => {
    if (b.status === "pending") out.push({ kind: "broadcast", ref: b, id: b.id, title: b.title, by: b.author, at: b.requestedAt, target: `${clsText(b.target)}（${recipientsOf(b).length}名）`, ex: b.body, state: "pending" });
    else if (b.status === "draft" && b.returnNote) out.push({ kind: "broadcast", ref: b, id: b.id, title: b.title, by: b.author, at: b.updatedAt, target: clsText(b.target), ex: b.body, state: "returned", note: b.returnNote, retBy: b.returnedBy });
  });
  DOCU.list.forEach(d => {
    if (d.status === "pending") out.push({ kind: "docu", ref: d, id: d.id, title: d.title, by: d.author, at: d.requestedAt, target: `${clsText(d.target)}（${docuKids(d).length}名）・写真${d.photos.length}枚`, ex: d.body, state: "pending" });
    else if (d.status === "draft" && d.returnNote) out.push({ kind: "docu", ref: d, id: d.id, title: d.title, by: d.author, at: d.updatedAt, target: clsText(d.target), ex: d.body, state: "returned", note: d.returnNote, retBy: d.returnedBy });
  });
  SURVEYS.forEach(s => {
    if (s.status === "pending") out.push({ kind: "survey", ref: s, id: s.id, title: s.title, by: s.author, at: s.requestedAt, target: `${clsText(s.target)}（${surveyKids(s).length}名）・質問${s.questions.length}問${s.anonymous ? "・匿名" : ""}`, ex: s.desc || "", state: "pending" });
    else if (s.status === "draft" && s.returnNote) out.push({ kind: "survey", ref: s, id: s.id, title: s.title, by: s.author, at: s.createdAt, target: clsText(s.target), ex: s.desc || "", state: "returned", note: s.returnNote, retBy: s.returnedBy });
  });
  REC.docs.forEach(d => {
    const base = { kind: "record", ref: d, id: d.id, title: recTitle(d), by: d.by, at: d.updatedAt, target: `${REC_DEFS[d.kind].title}${d.values?.cls ? "・" + d.values.cls : ""}`, ex: "" };
    if (d.status === "submitted") out.push({ ...base, state: "pending" });
    else if (d.status === "draft" && d.returnNote) out.push({ ...base, state: "returned", note: d.returnNote });
  });
  // 承認する人はすべて、そのほかの人は自分が作ったものだけ
  return out.filter(x => approver || x.by === ME.name || x.by?.endsWith(ME.name)).sort((a, b) => (b.at || "").localeCompare(a.at || ""));
}

/* ───────── 表示 ───────── */
function render() {
  const all = collect(), pend = all.filter(x => x.state === "pending"), ret = all.filter(x => x.state === "returned");
  const myNeeds = APR_RULE_KINDS.filter(k => needsApproval(k)).map(k => APR_KINDS[k].label);
  $("#who").innerHTML = `<div class="who-bar"><span class="av">${esc(ME.name.split(" ")[1]?.[0] || ME.name[0])}</span><div><b>${esc(ME.name)}</b>（${esc(ME.role)}・権限：${esc(permLabel(ME.perm))}）<br>
    <span class="muted">${approver ? "あなたは承認する人です。職員が公開しようとしているものを確かめて、承認または差し戻しをします。" : `あなたが${myNeeds.length ? myNeeds.join("・") + "・" : ""}記録を公開・提出するときは、${esc(approverText())}の承認が必要です。ここでは、あなたが依頼したものが見られます。`}</span></div></div>`;
  $("#tabs").innerHTML = [["pending", approver ? "承認待ち" : "依頼中", pend.length, approver], ["returned", "差し戻し中", ret.length, !approver], ["log", "履歴"], ["rules", "承認のルール"]]
    .map(([k, l, n, red]) => `<button class="${ui.tab === k ? "on" : ""}" data-t="${k}">${l}${n != null ? `<small class="${red && n ? "red" : ""}">${n}</small>` : ""}</button>`).join("");
  const inTab = ui.tab === "pending" ? pend : ui.tab === "returned" ? ret : [];
  $("#kinds").hidden = !["pending", "returned"].includes(ui.tab);
  $("#kinds").innerHTML = [["all", "すべて"], ...Object.entries(APR_KINDS).map(([k, v]) => [k, v.label, v.color])]
    .map(([k, l, c]) => { const n = k === "all" ? inTab.length : inTab.filter(x => x.kind === k).length; return `<button class="chip ${ui.kind === k ? "on" : ""}" data-k="${k}">${c ? `<i style="background:${c}"></i>` : ""}${l}<small>${n}</small></button>`; }).join("");
  if (ui.tab === "log") return renderLog();
  if (ui.tab === "rules") return renderRules();
  const list = inTab.filter(x => ui.kind === "all" || x.kind === ui.kind);
  if (!list.length) {
    $("#main").innerHTML = `<div class="empty">${ui.tab === "pending" ? (approver ? "承認待ちはありません 🎉" : "承認を依頼しているものはありません") : "差し戻されたものはありません"}</div>`;
    return;
  }
  $("#main").innerHTML = `<div class="list">${list.map(x => {
    const k = APR_KINDS[x.kind];
    const acts = x.state === "pending" && approver
      ? `<button class="btn small" data-a="view">内容を見る</button><button class="btn small danger" data-a="ret">差し戻す</button><button class="btn small green" data-a="ok">承認</button>`
      : `<button class="btn small" data-a="view">内容を見る</button>${x.state === "returned" ? `<a class="btn small primary" href="${openHref(x)}">直す</a>` : ""}`;
    return `<div class="ap" data-key="${x.kind}:${x.id}"><div style="min-width:0">
        <div class="l1"><span class="kpill" style="background:${k.soft};color:${k.text}">${k.label}</span>${x.state === "pending" ? `<span>${atText(x.at)} 依頼</span>` : `<span class="pill orange">差し戻し</span>`}<span>${esc(x.by)}</span><span>${esc(x.target)}</span></div>
        <h3 data-a="view">${esc(x.title || "（タイトルなし）")}</h3>
        ${x.ex ? `<div class="ex">${esc(x.ex.replace(/\n+/g, " "))}</div>` : ""}
        ${x.note ? `<div class="ret">差し戻しの理由：${esc(x.note)}${x.retBy ? `（${esc(x.retBy)}）` : ""}</div>` : ""}
      </div><div class="acts">${acts}</div></div>`;
  }).join("")}</div>`;
}
const openHref = x => x.kind === "record" ? `../records/#open=${x.id}` : x.kind === "survey" ? `../survey/#${x.state === "pending" ? "s" : "edit"}/${x.id}` : APR_KINDS[x.kind].page;

function renderLog() {
  const log = APR.log.filter(l => approver || l.by === ME.name);
  $("#main").innerHTML = log.length ? `<div class="log">${log.map(l => {
    const k = APR_KINDS[l.kind] || APR_KINDS.broadcast;
    return `<div class="log-row"><span class="when">${atText(l.at)}</span>
      <div><span class="kpill" style="background:${k.soft};color:${k.text}">${k.label}</span> <b>${esc(l.title || "（タイトルなし）")}</b><small>作成 ${esc(l.by || "")}・${l.decision === "approved" ? "承認" : "差し戻し"} ${esc(l.decidedBy)}${l.note ? `・「${esc(l.note)}」` : ""}</small></div>
      <span class="pill ${l.decision === "approved" ? "green" : "orange"}">${l.decision === "approved" ? "承認" : "差し戻し"}</span></div>`;
  }).join("")}</div>` : `<div class="empty">まだ承認・差し戻しの記録はありません</div>`;
}

function renderRules() {
  const admin = ME.perm === "admin";
  const rows = Object.entries(PERMS).map(([p, v]) => {
    const isApr = APR.approvers.includes(p), n = ORG.staff.filter(s => s.active && s.perm === p).length;
    return `<tr><td><b>${v.label}</b><small>${n}名</small></td>
      <td>${p === "admin" ? `<span class="pill green">承認する</span>` : `<label class="switch"><input type="checkbox" data-apr="${p}" ${isApr ? "checked" : ""} ${admin ? "" : "disabled"}><span></span></label>`}</td>
      ${APR_RULE_KINDS.map(k => `<td>${isApr ? `<span class="muted">不要</span>` : `<label class="switch"><input type="checkbox" data-need="${p}:${k}" ${(APR.need[p] || []).includes(k) ? "checked" : ""} ${admin ? "" : "disabled"}><span></span></label>`}</td>`).join("")}
      <td>${isApr ? `<span class="muted">不要</span>` : `<span class="muted">必要</span>`}</td></tr>`;
  }).join("");
  $("#main").innerHTML = `<div class="card"><h3>だれの、何に承認が必要か</h3>
    <p class="note" style="margin-top:-6px">オンにしたものは、公開（配信・提出）の前に「承認する人」の承認が必要になります。${admin ? "" : "ルールを変えられるのは管理者だけです。"}</p>
    <div class="twrap"><table class="rules"><thead><tr><th>権限</th><th>承認する人</th>${APR_RULE_KINDS.map(k => `<th>${APR_KINDS[k].label}</th>`).join("")}<th>記録と計画</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">・記録と計画（指導案・事故報告書・苦情受付）は、いつも「提出 → 承認」です。<br>・職員の権限は「設定」の職員で変えられます。</p></div>`;
}

/* ───────── 内容を見る ───────── */
function findItem(key) { const [kind, id] = key.split(":"); return collect().find(x => x.kind === kind && x.id === id); }
async function openView(x) {
  const k = APR_KINDS[x.kind], r = x.ref;
  let body = "";
  if (x.kind === "broadcast") body = `<div class="card" style="margin-top:0"><div class="meta">宛先：${esc(x.target)}${r.requireAck ? "・「確認しました」ボタンあり" : ""}${r.scheduledAt ? `<br>配信予定：${atText(r.scheduledAt)}` : ""}</div>
      <div class="doc-t">${esc(r.title)}</div><div class="body-text">${esc(r.body)}</div>${r.attachments?.length ? `<div class="meta" style="margin-top:10px">📎 ${r.attachments.map(esc).join("、")}</div>` : ""}</div>`;
  if (x.kind === "docu") body = `<div class="card" style="margin-top:0"><div class="meta">${dLabel(r.date)}・${esc(x.target)}</div><div class="doc-t">${esc(r.title)}</div>
      <div class="body-text">${esc(r.body)}</div><div class="photos" id="ph">${r.photos.map((p, i) => `<figure><img data-i="${i}" alt="">${p.cmt ? `<figcaption>${esc(p.cmt)}</figcaption>` : ""}</figure>`).join("")}</div></div>`;
  if (x.kind === "survey") body = `<div class="card" style="margin-top:0"><div class="meta">宛先：${esc(x.target)}・締め切り ${dLabel(r.deadline)}</div><div class="doc-t">${esc(r.title)}</div>
      ${r.desc ? `<div class="body-text">${esc(r.desc)}</div>` : ""}</div><div class="card">${r.questions.map((q, i) => `<div class="qrow"><b>${i + 1}. ${esc(q.label)}</b><small>${Q_TYPES[q.type].label}${q.required ? "・必須" : ""}</small>${q.options.length ? `<div class="meta">${q.options.map(esc).join("　/　")}</div>` : ""}</div>`).join("")}</div>`;
  if (x.kind === "record") {
    const def = REC_DEFS[r.kind], v = r.values || {};
    const rows = def.sections.flatMap(s => s.fields).filter(f => f && f.type !== "table" && v[f.k] != null && String(v[f.k]).trim() !== "" && !(Array.isArray(v[f.k]) && !v[f.k].length))
      .map(f => `<dt>${esc(f.label)}</dt><dd>${esc(Array.isArray(v[f.k]) ? v[f.k].join("、") : v[f.k])}</dd>`).join("");
    body = `<div class="card" style="margin-top:0"><div class="meta">${esc(def.title)}・作成 ${esc(r.by)}</div><div class="doc-t">${esc(x.title)}</div><dl class="kv">${rows || "<dd>（入力なし）</dd>"}</dl>
      <p class="note">表の部分などは「記録と計画で開く」から確かめられます。</p></div>`;
  }
  const el = document.createElement("div");
  el.className = "sheet";
  el.innerHTML = `<div class="sbox" role="dialog" aria-modal="true"><div class="shead"><b><span class="kpill" style="background:${k.soft};color:${k.text}">${k.label}</span> ${x.state === "pending" ? "承認待ち" : "差し戻し"}</b><button class="btn small" data-a="close">閉じる</button></div>
    <div class="sbody"><div class="meta" style="margin-bottom:10px">作成 ${esc(x.by)}・${atText(x.at)} ${x.state === "pending" ? "依頼" : "差し戻し"}</div>
      ${x.note ? `<div class="info" style="background:#FFF4E5;color:#7A5300">差し戻しの理由：${esc(x.note)}</div>` : ""}${body}</div>
    <div class="sfoot"><a class="btn" href="${openHref(x)}">${k.label}で開く</a><span class="spacer"></span>
      ${x.state === "pending" && approver ? `<button class="btn danger" data-a="ret">差し戻す</button><button class="btn green" data-a="ok">承認して${x.kind === "record" ? "確定" : "公開"}</button>` : ""}</div></div>`;
  document.body.appendChild(el);
  document.body.style.overflow = "hidden";
  const close = () => { el.remove(); document.body.style.overflow = ""; };
  el.addEventListener("click", e => {
    if (e.target === el) return close();
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "close") close();
    if (a === "ok") approve(x, close);
    if (a === "ret") returnItem(x, close);
  });
  el.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  if (x.kind === "docu") for (const img of el.querySelectorAll("#ph img")) {
    const p = r.photos[+img.dataset.i];
    if (p.sample) img.src = sampleSrc(p.sample);
    else try { const b = await PhotoDB.get(p.id); if (b) img.src = URL.createObjectURL(b); } catch (e) {}
  }
}

/* ───────── 承認・差し戻し ───────── */
function approve(x, after) {
  const what = { broadcast: "保護者に配信されます", docu: "保護者に配信されます", survey: "保護者に配信され、回答を受け付けます", record: "承認済みになり、内容は直せなくなります" }[x.kind];
  dialog({ title: "承認しますか？", html: `<p><b>${esc(x.title)}</b></p><p>${x.kind === "broadcast" && x.ref.scheduledAt && x.ref.scheduledAt > nowISO() ? `${atText(x.ref.scheduledAt)}に配信されます` : what}。</p>`,
    buttons: [{ label: "キャンセル" }, { label: "承認する", cls: "green", onClick: () => {
      const r = x.ref, by = ME.name;
      if (x.kind === "broadcast") approveBroadcast(r, by);
      if (x.kind === "docu") approveDocu(r, by);
      if (x.kind === "survey") approveSurvey(r, by);
      if (x.kind === "record") { r.status = "approved"; r.approvedBy = `${ME.role} ${ME.name}`; r.approvedAt = recNow(); r.updatedAt = recNow(); r.returnNote = ""; persistRec(); }
      aprLog({ kind: x.kind, title: x.title, by: x.by, decision: "approved" });
      after?.(); render(); toast("承認しました");
    } }] });
}
function returnItem(x, after) {
  const el = dialog({ title: "差し戻しますか？", html: `<p>作成者（${esc(x.by)}）に、直してほしいところを伝えます。</p><textarea class="inp" id="retNote" rows="3" style="margin-top:8px" placeholder="例：持ち物をもう少しくわしく書いてください"></textarea><p class="err" id="retErr"></p>`,
    buttons: [{ label: "キャンセル" }, { label: "差し戻す", cls: "danger", keep: true, onClick: close => {
      const note = el.querySelector("#retNote").value.trim();
      if (!note) { el.querySelector("#retErr").textContent = "直してほしいところを書いてください"; return; }
      const r = x.ref, by = ME.name;
      if (x.kind === "broadcast") returnBroadcast(r, note, by);
      if (x.kind === "docu") returnDocu(r, note, by);
      if (x.kind === "survey") returnSurvey(r, note, by);
      if (x.kind === "record") { r.status = "draft"; r.returnNote = note; r.updatedAt = recNow(); persistRec(); }
      aprLog({ kind: x.kind, title: x.title, by: x.by, decision: "returned", note });
      close(); after?.(); render(); toast("差し戻しました");
    } }] });
  setTimeout(() => el.querySelector("#retNote")?.focus(), 50);
}

/* ───────── 操作 ───────── */
$("#tabs").onclick = e => { const b = e.target.closest("[data-t]"); if (b) { ui.tab = b.dataset.t; ui.kind = "all"; render(); } };
$("#kinds").onclick = e => { const b = e.target.closest("[data-k]"); if (b) { ui.kind = b.dataset.k; render(); } };
$("#main").addEventListener("click", e => {
  const a = e.target.closest("[data-a]")?.dataset.a, card = e.target.closest("[data-key]");
  if (!a || !card) return;
  const x = findItem(card.dataset.key); if (!x) return render();
  if (a === "view") openView(x);
  if (a === "ok") approve(x);
  if (a === "ret") returnItem(x);
});
$("#main").addEventListener("change", e => {
  const n = e.target.closest("[data-need]"), ap = e.target.closest("[data-apr]");
  if (n) { const [p, k] = n.dataset.need.split(":"), list = (APR.need[p] ||= []), i = list.indexOf(k); if (n.checked && i < 0) list.push(k); if (!n.checked && i >= 0) list.splice(i, 1); persistApr(); toast("ルールを保存しました"); }
  if (ap) { const p = ap.dataset.apr, i = APR.approvers.indexOf(p); if (ap.checked && i < 0) APR.approvers.push(p); if (!ap.checked && i >= 0) APR.approvers.splice(i, 1); persistApr(); render(); toast("ルールを保存しました"); }
});
$("#meBox").innerHTML = meSelectHTML(); bindMeSelect();
$("#reset").onclick = () => dialog({ title: "元に戻しますか？", html: "<p>承認のルールと履歴が、はじめの状態に戻ります（承認待ちのお知らせなどは、そのままです）。</p>",
  buttons: [{ label: "キャンセル" }, { label: "戻す", cls: "danger", onClick: () => { resetApr(); location.reload(); } }] });
if (!approver) ui.tab = collect().some(x => x.state === "returned") ? "returned" : "pending";
render();
