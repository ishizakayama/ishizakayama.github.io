"use strict";
/* ───────── 打刻端末（玄関の iPad・Windows タブレット） ─────────
   ICカード：キーボードとして動くカードリーダー（カードIDを入力して Enter を送るもの）に対応。
   QRコード：端末のカメラで読む（BarcodeDetector がない端末では、jsQR があればそれを使う）。
   タッチ：名前を押して打刻。
   園児か職員かは、カード・QRに入っているIDで見分ける（K…＝園児、S…＝職員）。 */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const WK = ["日", "月", "火", "水", "木", "金", "土"];
const MODES = { ic: "ICカード", qr: "QRコード", touch: "タッチ" };
const PREF_KEY = "kodomoen.kiosk.v1"; // この端末だけの設定（音・カメラの向き）
const pref = (() => { try { return { sound: "pikon", cam: "user", ...JSON.parse(localStorage.getItem(PREF_KEY) || "{}") }; } catch (e) { return { sound: "pikon", cam: "user" }; } })();
const savePref = () => localStorage.setItem(PREF_KEY, JSON.stringify(pref));
const enabledModes = () => Object.keys(MODES).filter(m => PUNCH.kiosk.modes[m]);
let mode = enabledModes().includes(PUNCH.kiosk.first) ? PUNCH.kiosk.first : enabledModes()[0] || "touch";
let group = "hiyoko";

/* ───────── 時計 ───────── */
function tick() {
  const d = new Date();
  $("#clock").textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  $("#date").textContent = `${d.getMonth() + 1}月${d.getDate()}日（${WK[d.getDay()]}）`;
  const bc = $("#bigClock");
  if (bc) {
    const p2 = n => String(n).padStart(2, "0");
    bc.innerHTML = `<span class="hm">${d.getHours()}:${p2(d.getMinutes())}</span><span class="ss">:${p2(d.getSeconds())}</span>`;
    $("#bigDate").textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${WK[d.getDay()]}）`;
  }
}
// 秒の変わり目にそろえて、1秒ごとに更新
(function loop() { tick(); setTimeout(loop, 1000 - (Date.now() % 1000) + 5); })();
$("#school").textContent = SCHOOL;

/* ───────── 音 ───────── */
let actx;
/* 打刻音：3つから選べる（in＝登園・出勤、out＝降園・退勤、ng＝エラー） */
const SOUNDS = {
  pikon: { label: "ピコン",
    in: [[660, 0, .12], [880, .13, .18]], out: [[880, 0, .12], [660, .13, .18]], wave: "sine" },
  chime: { label: "チャイム",
    in: [[1047, 0, .7], [1319, .16, .7], [1568, .32, .9]], out: [[1568, 0, .7], [1319, .16, .7], [1047, .32, .9]], wave: "triangle", bell: true },
  pon: { label: "ポン（やわらか）",
    in: [[784, 0, .22]], out: [[587, 0, .22]], wave: "sine", drop: true },
  pinpon: { label: "ピンポーン",
    in: [[784, 0, .5], [622, .42, 1.4]], out: [[784, 0, .5], [622, .42, 1.4]], wave: "triangle", bell: true },
  voice: { label: "声だけ", voice: true },
  pinponVoice: { label: "ピンポーン＋声", voice: true, pre: "pinpon" },
  jarvis: { label: "ジャービスの声", file: true },
};
/* ジャービスの声：AivisSpeech「コハク」（ACML 1.0）で作り、機械風に加工した音声ファイル */
const JV_FILES = { in: "sounds/jarvis-in.m4a", out: "sounds/jarvis-out.m4a" }, jvBuf = {};
async function loadJarvis() {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    await Promise.all(Object.entries(JV_FILES).map(async ([k, url]) => {
      if (jvBuf[k]) return;
      const ab = await (await fetch(url)).arrayBuffer();
      jvBuf[k] = await new Promise((ok, ng) => actx.decodeAudioData(ab, ok, ng));
    }));
  } catch (e) {}
}
function playBuf(buf) { const src = actx.createBufferSource(), g = actx.createGain(); g.gain.value = 1; src.buffer = buf; src.connect(g); g.connect(actx.destination); src.start(); }
/* 声：端末に入っている日本語の読み上げ音声を使う（インターネット不要） */
const VOICE_TEXT = { in: "おはようございます", out: "さようなら" };
function jaVoice() { const vs = speechSynthesis.getVoices(); return vs.find(v => /ja[-_]JP/i.test(v.lang) && /Kyoko|Haruka|Nanami|O-ren|Google/i.test(v.name)) || vs.find(v => /^ja/i.test(v.lang)); }
function say(text) {
  if (!("speechSynthesis" in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text), v = jaVoice();
    u.lang = "ja-JP"; if (v) u.voice = v; u.rate = 1.0; u.pitch = 1.15; u.volume = 1;
    speechSynthesis.speak(u);
  } catch (e) {}
}
if ("speechSynthesis" in window) { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); }
const NG_NOTES = [[330, 0, .18], [262, .2, .25]];
if (typeof pref.sound === "boolean") pref.sound = pref.sound ? "pikon" : "off";
if (pref.sound !== "off" && !SOUNDS[pref.sound]) pref.sound = "pikon";
function beep(kind, type = pref.sound) {
  if (type === "off" || !SOUNDS[type]) return;
  const sv = SOUNDS[type];
  if (sv.file) {
    if (kind === "ng") return beep("ng", "pikon");
    if (actx?.state === "suspended") actx.resume();
    if (jvBuf[kind]) playBuf(jvBuf[kind]); else loadJarvis().then(() => jvBuf[kind] && playBuf(jvBuf[kind]));
    return;
  }
  if (sv.voice) {
    if (kind === "ng") return beep("ng", "pikon");
    if (sv.pre) { beep(kind, sv.pre); setTimeout(() => say(VOICE_TEXT[kind] || VOICE_TEXT.in), 1300); }
    else say(VOICE_TEXT[kind] || VOICE_TEXT.in);
    return;
  }
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
    const sd = SOUNDS[type], notes = kind === "ng" ? NG_NOTES : sd[kind] || sd.in;
    const tone = (f, t, len, wave, vol) => {
      const o = actx.createOscillator(), g = actx.createGain(), s = actx.currentTime + t;
      o.type = wave; o.frequency.setValueAtTime(f, s);
      if (sd.drop && kind !== "ng") o.frequency.exponentialRampToValueAtTime(f * 0.6, s + len);
      o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + len);
      o.start(s); o.stop(s + len + 0.02);
    };
    for (const [f, t, len] of notes) {
      tone(f, t, len, kind === "ng" ? "sine" : sd.wave, 0.3);
      if (sd.bell && kind !== "ng") tone(f * 2.76, t, len * 0.5, "sine", 0.06); // 鐘らしい響き
    }
  } catch (e) {}
}

/* ───────── 画面を暗くしない・全画面 ───────── */
let wake = null;
async function keepAwake() {
  try { if ("wakeLock" in navigator && document.visibilityState === "visible") { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => (wake = null)); } } catch (e) {}
  renderAdminState();
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !wake && started) keepAwake(); });
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const canFS = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
function toggleFS() {
  const el = document.documentElement;
  if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
}
const standalone = () => matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone;

/* ───────── はじめる（音・画面ロックの許可のため、最初に一度タップしてもらう） ───────── */
let started = false;
$("#startBtn").onclick = () => {
  started = true;
  $("#start").hidden = true;
  beep("in");
  if ("speechSynthesis" in window && SOUNDS[pref.sound]?.voice) say(""); // iPad：最初のタップで声を出せるようにする
  keepAwake();
  if (canFS() && !standalone() && !/iPad|Macintosh/.test(navigator.userAgent)) toggleFS();
  setMode(mode);
};

/* ───────── 方法の切り替え ───────── */
function renderModes() {
  const ms = enabledModes();
  $("#modes").innerHTML = ms.length > 1 ? ms.map(m => `<button class="${mode === m ? "on" : ""}" data-mode="${m}">${ICONS[m]}<span>${MODES[m]}</span></button>`).join("") : "";
}
$("#modes").onclick = e => { const b = e.target.closest("[data-mode]"); if (b) setMode(b.dataset.mode); };
function setMode(m) {
  mode = m;
  if (m !== "qr") stopCam();
  renderModes();
  $("#stage").className = `stage m-${m}`;
  if (m === "ic") renderIC();
  if (m === "qr") renderQR();
  if (m === "touch") renderTouch();
}
const ICONS = {
  ic: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M7 10h4M7 14h7"/><path d="M15 3.5a6 6 0 0 1 4 1.6M16.5 1.5a9 9 0 0 1 5 2"/></svg>`,
  qr: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3M14 21h1M21 14v1"/></svg>`,
  touch: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V12m0-1a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.6-2.2L4.5 16a1.6 1.6 0 0 1 2.4-2.1L9 16"/></svg>`,
};

/* ───────── 打刻の結果 ───────── */
let resultTimer;
const LABEL = { kid: { in: "登園", out: "降園" }, staff: { in: "出勤", out: "退勤" } };
const HELLO = { kid: { in: "おはよう！", out: "またあしたね！" }, staff: { in: "おはようございます", out: "おつかれさまでした" } };
function punch(pid, via) {
  const who = personOf(pid);
  if (!who) return showError("登録されていない人です", pid);
  const r = addPunch(pid, via);
  const p = r.punch, lb = LABEL[who.kind][p.type];
  if (r.dup) {
    beep("ng");
    return showResult(`<div class="r-ic dup">!</div><div class="r-name">${esc(who.name)}</div><div class="r-act">さきほど${lb}しました（${p.at.replace(/^0/, "")}）</div><div class="r-hello">続けて打刻した分は記録していません</div>`, "dup");
  }
  beep(p.type);
  showResult(`<div class="r-av" style="background:${who.color}">${esc(who.name.split(" ")[1]?.[0] || who.name[0])}</div>
    <div class="r-sub">${esc(who.sub)}</div><div class="r-name">${esc(who.name)}${who.kind === "kid" ? "<small>さん</small>" : ""}</div>
    <div class="r-act ${p.type}">${lb}<b>${p.at.replace(/^0/, "")}</b></div>
    <div class="r-hello">${HELLO[who.kind][p.type]}</div>
    <button class="r-undo" data-undo="${p.id}">まちがえたときは「取り消す」</button>`, p.type);
  if (mode === "touch") renderTouch();
}
function showResult(html, kind) {
  const el = $("#result");
  el.className = `result show ${kind}`;
  el.innerHTML = `<div class="r-card">${html}</div>`;
  clearTimeout(resultTimer);
  resultTimer = setTimeout(hideResult, kind === "ng" ? 4000 : 3800);
}
function hideResult() { $("#result").className = "result"; }
function showError(msg, detail) {
  beep("ng");
  showResult(`<div class="r-ic ng">×</div><div class="r-name">${esc(msg)}</div>${detail ? `<div class="r-hello">${esc(detail)}</div>` : ""}<div class="r-hello">先生に声をかけてください</div>`, "ng");
}
$("#result").addEventListener("click", e => {
  const u = e.target.closest("[data-undo]");
  if (u) { undoPunch(todayISO(), u.dataset.undo); hideResult(); toast("取り消しました"); if (mode === "touch") renderTouch(); return; }
  hideResult();
});
let toastTimer;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200); }

/* ───────── ICカード（キーボードとして動くリーダー） ───────── */
function renderIC() {
  $("#stage").innerHTML = `<div class="ic-wrap">
    <div class="big-clock" id="bigClock"></div><div class="big-date" id="bigDate"></div>
    <h1><span class="h-ic">${ICONS.ic}</span>カードを リーダーに かざしてください</h1>
    <p>園児も職員も、同じリーダーで打刻できます</p>
    <button class="sim" id="simIC">（試作用）カードをかざしたことにする</button></div>`;
  $("#simIC").onclick = () => simulate("ic");
  tick();
}
let buf = "", bufT = 0, idleT;
document.addEventListener("keydown", e => {
  if (!started || e.target.closest?.("input, select, textarea") || $("#admin:not([hidden])") || $(".pick-sheet")) return;
  const now = performance.now();
  if (now - bufT > 400) buf = "";
  bufT = now;
  clearTimeout(idleT);
  if (e.key === "Enter") { if (buf.length >= 4) readCard(buf); buf = ""; e.preventDefault(); return; }
  if (e.key.length === 1 && /[0-9A-Za-z]/.test(e.key)) { buf += e.key; idleT = setTimeout(() => { if (buf.length >= 8) readCard(buf); buf = ""; }, 250); }
});
function readCard(raw) {
  const s = raw.trim();
  const pid = pidOfCard(s) || pidFromQR(s) || (personOf(s.toUpperCase()) ? s.toUpperCase() : null);
  if (!PUNCH.kiosk.modes.ic && !pidFromQR(s)) return;
  if (pid) punch(pid, pidOfCard(s) ? "ic" : "qr");
  else showError("登録されていないカードです", `カードID：${s.toUpperCase()}`);
}

/* ───────── QRコード（端末のカメラ） ───────── */
let stream = null, detector = null, scanTimer = null, lastCode = "", lastCodeAt = 0;
async function renderQR() {
  $("#stage").innerHTML = `<div class="qr-wrap">
    <div class="cam"><video id="video" playsinline muted autoplay></video><div class="frame"><i></i><i></i><i></i><i></i></div><div class="cam-msg" id="camMsg">カメラを起動しています…</div></div>
    <div class="qr-side"><h1>QRコードを カメラに 向けてください</h1><p>園児カード・職員カードのQRコードを、枠の中に入れてください</p>
      <button class="sim" id="simQR">（試作用）QRを読んだことにする</button></div></div>`;
  $("#simQR").onclick = () => simulate("qr");
  if ("BarcodeDetector" in window) { try { detector ||= new BarcodeDetector({ formats: ["qr_code"] }); } catch (e) {} }
  if (!detector && typeof jsQR !== "function") {
    $("#camMsg").innerHTML = "<div>この端末のブラウザは、QRコードの読み取りにまだ対応していません。<br><small>（読み取り用の部品を組み込むと使えるようになります）</small></div>";
    $("#camMsg").classList.add("warn");
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: pref.cam, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (mode !== "qr") return stopCam();
    const v = $("#video");
    v.srcObject = stream;
    v.classList.toggle("mirror", pref.cam === "user");
    await v.play().catch(() => {});
    if (detector || typeof jsQR === "function") { $("#camMsg").hidden = true; scanLoop(); }
  } catch (e) {
    $("#camMsg").innerHTML = "<div>カメラを使えませんでした。<br><small>ブラウザの設定でカメラを許可してください（https のページで動きます）</small></div>";
    $("#camMsg").classList.add("warn"); $("#camMsg").hidden = false;
  }
}
const cv = document.createElement("canvas");
async function scanLoop() {
  clearTimeout(scanTimer);
  const v = $("#video");
  if (!v || mode !== "qr" || !stream) return;
  if (v.readyState >= 2 && !$("#result.show")) {
    try {
      let text = "";
      if (detector) { const r = await detector.detect(v); text = r[0]?.rawValue || ""; }
      else {
        const w = 640, h = Math.round((v.videoHeight / v.videoWidth) * w) || 360;
        cv.width = w; cv.height = h;
        const ctx = cv.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(v, 0, 0, w, h);
        text = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" })?.data || "";
      }
      if (text) onQR(text);
    } catch (e) {}
  }
  scanTimer = setTimeout(scanLoop, 220);
}
function onQR(text) {
  const now = Date.now();
  if (text === lastCode && now - lastCodeAt < 6000) return; // 同じQRを続けて読まない
  lastCode = text; lastCodeAt = now;
  const pid = pidFromQR(text);
  if (pid) punch(pid, "qr"); else showError("このQRコードは使えません");
}
function stopCam() { clearTimeout(scanTimer); stream?.getTracks().forEach(t => t.stop()); stream = null; }

/* ───────── タッチ ───────── */
const GROUPS = () => [...CLASSES.map(c => ({ id: c.id, name: c.name, color: c.color, ids: KIDS.filter(k => k.status === "enrolled" && k.cls === c.id).map(k => k.id) })),
  { id: "staff", name: "職員", color: "#5E5CE6", ids: TC_STAFF.map(s => s.id) }];
function renderTouch() {
  const gs = GROUPS(), g = gs.find(x => x.id === group) || gs[0], iso = todayISO();
  const html = `<div class="t-wrap">
    <nav class="groups">${gs.map(x => `<button class="${x.id === g.id ? "on" : ""}" data-g="${x.id}" style="--c:${x.color}"><i></i>${x.name}</button>`).join("")}</nav>
    <div class="tiles">${g.ids.map(id => {
      const p = personOf(id), st = punchState(id, iso), kind = p.kind;
      const s = st.inside ? `<span class="st in">${LABEL[kind].in}中・${st.in.replace(/^0/, "")}</span>` : st.out ? `<span class="st out">${LABEL[kind].out}済み・${st.out.replace(/^0/, "")}</span>` : `<span class="st none">まだです</span>`;
      return `<button class="tile ${st.inside ? "is-in" : ""}" data-pid="${id}"><span class="av" style="background:${p.color}">${esc(p.name.split(" ")[1]?.[0] || p.name[0])}</span><b>${esc(p.name)}</b>${kind === "staff" ? `<small>${esc(p.s.role)}</small>` : ""}${s}</button>`;
    }).join("")}</div></div>`;
  const y = $(".tiles")?.scrollTop;
  $("#stage").innerHTML = html;
  if (y) $(".tiles").scrollTop = y;
}
$("#stage").addEventListener("click", e => {
  if (mode !== "touch") return;
  const gb = e.target.closest("[data-g]");
  if (gb) { group = gb.dataset.g; renderTouch(); return; }
  const t = e.target.closest("[data-pid]");
  if (t) confirmTouch(t.dataset.pid);
});
let confirmTimer;
function confirmTouch(pid) {
  const p = personOf(pid), st = punchState(pid, todayISO()), type = st.inside ? "out" : "in", lb = LABEL[p.kind][type];
  const el = document.createElement("div");
  el.className = "pick-sheet";
  el.innerHTML = `<div class="ps-card"><span class="av big" style="background:${p.color}">${esc(p.name.split(" ")[1]?.[0] || p.name[0])}</span>
    <div class="r-sub">${esc(p.sub)}</div><div class="ps-name">${esc(p.name)}</div>
    <div class="ps-q">${lb}しますか？</div>
    <div class="ps-btns"><button class="cancel">やめる</button><button class="go ${type}">${lb}する</button></div></div>`;
  document.body.appendChild(el);
  const close = () => { clearTimeout(confirmTimer); el.remove(); };
  el.addEventListener("click", e => {
    if (e.target.closest(".go")) { close(); punch(pid, "touch"); }
    else if (e.target.closest(".cancel") || e.target === el) close();
  });
  confirmTimer = setTimeout(close, 12000);
}

/* ───────── 試作用：カード・QRをかざしたことにする ───────── */
function simulate(via) {
  const el = document.createElement("div");
  el.className = "pick-sheet";
  const ids = [...KIDS.filter(k => k.status === "enrolled").map(k => k.id), ...TC_STAFF.map(s => s.id)];
  el.innerHTML = `<div class="ps-card wide"><div class="ps-name">${via === "ic" ? "どのカードをかざしますか？" : "どのQRコードを読みますか？"}</div>
    <p class="ps-hint">本番では、${via === "ic" ? "カードリーダーにかざすと" : "カメラにQRコードを向けると"}自動で打刻されます。ここでは、かざす人を選んでください。</p>
    <div class="sim-list">${ids.map(id => { const p = personOf(id); return `<button data-sim="${id}"><span class="av" style="background:${p.color}">${esc(p.name.split(" ")[1]?.[0] || p.name[0])}</span><span><b>${esc(p.name)}</b><small>${esc(p.sub)}・${id}</small></span></button>`; }).join("")}
      <button data-sim="unknown"><span class="av" style="background:#8E8E93">?</span><span><b>登録されていないカード</b><small>エラーの表示を確認</small></span></button></div>
    <div class="ps-btns"><button class="cancel">閉じる</button></div></div>`;
  document.body.appendChild(el);
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-sim]");
    if (b) {
      el.remove();
      const id = b.dataset.sim;
      if (via === "ic") readCard(id === "unknown" ? "0123ABCD4567EF89" : cardOf(id) || id);
      else onQR(id === "unknown" ? "https://example.com/" : qrPayload(id));
      lastCode = "";
    } else if (e.target.closest(".cancel") || e.target === el) el.remove();
  });
}

/* ───────── 管理（⚙ を長押し） ───────── */
let pressT;
const gear = $("#gear");
gear.addEventListener("pointerdown", () => { gear.classList.add("pressing"); pressT = setTimeout(() => { gear.classList.remove("pressing"); openAdmin(); }, 1200); });
["pointerup", "pointerleave", "pointercancel"].forEach(ev => gear.addEventListener(ev, () => { clearTimeout(pressT); gear.classList.remove("pressing"); }));
gear.addEventListener("click", () => { if (!$("#admin").hidden) return; toast("⚙ を長押しすると設定を開けます"); });
gear.addEventListener("contextmenu", e => e.preventDefault());
function openAdmin() { $("#admin").hidden = false; renderAdmin(); }
function renderAdmin() {
  const k = PUNCH.kiosk;
  $("#adminBody").innerHTML = `
    <div class="ad-sec"><h3>使う打刻の方法</h3>
      ${Object.entries(MODES).map(([m, l]) => `<label class="ad-row"><span>${ICONS[m]}${l}</span><input type="checkbox" data-m="${m}" ${k.modes[m] ? "checked" : ""}></label>`).join("")}
      <label class="ad-row"><span>最初に表示する方法</span><select id="adFirst">${enabledModes().map(m => `<option value="${m}" ${k.first === m ? "selected" : ""}>${MODES[m]}</option>`).join("")}</select></label></div>
    <div class="ad-sec"><h3>この端末</h3>
      <div class="ad-row"><span>打刻したときの音</span><button class="ad-btn" id="adTry" ${pref.sound === "off" ? "disabled" : ""}>試しに鳴らす</button></div>
      <div class="snd" style="padding-bottom:4px">${[...Object.entries(SOUNDS).map(([k, v]) => [k, v.label]), ["off", "鳴らさない"]].map(([k, l]) => `<button class="${pref.sound === k ? "on" : ""}" data-snd="${k}">${l}</button>`).join("")}</div>
      <p class="ad-hint" style="margin:0 0 10px">声・ジャービスの声は、登園・出勤のとき「おはようございます」、降園・退勤のとき「さようなら」と話します。ジャービスの声は AivisSpeech「コハク」で作った音声です。</p>
      <label class="ad-row"><span>QRを読むカメラ</span><select id="adCam"><option value="user" ${pref.cam === "user" ? "selected" : ""}>前のカメラ（画面側）</option><option value="environment" ${pref.cam === "environment" ? "selected" : ""}>後ろのカメラ</option></select></label>
      <div class="ad-row"><span>画面を暗くしない</span><b id="adWake"></b></div>
      ${canFS() ? `<div class="ad-row"><span>全画面表示</span><button class="ad-btn" id="adFS">${fsEl() ? "全画面をやめる" : "全画面にする"}</button></div>` : ""}
      <p class="ad-hint">iPad では、Safari の共有ボタンから「ホーム画面に追加」して開くと、アドレスバーのない画面で使えます。Windows では、Edge・Chrome で「全画面にする」を押すか、F11 キーで全画面になります。</p></div>
    <div class="ad-sec"><h3>ほかの画面</h3>
      <div class="ad-links"><a href="../attendance/">登降園管理</a><a href="../timecard/">出退勤管理</a><a href="../home/">職員ホーム</a></div></div>`;
  renderAdminState();
  const b = $("#adminBody");
  b.querySelectorAll("[data-m]").forEach(c => c.onchange = () => {
    k.modes[c.dataset.m] = c.checked;
    if (!enabledModes().length) { k.modes[c.dataset.m] = true; c.checked = true; return toast("1つ以上選んでください"); }
    if (!k.modes[k.first]) k.first = enabledModes()[0];
    persistPunch(); renderAdmin();
  });
  $("#adFirst").onchange = e => { k.first = e.target.value; persistPunch(); };
  b.querySelectorAll("[data-snd]").forEach(x => x.onclick = () => { pref.sound = x.dataset.snd; savePref(); renderAdmin(); if (pref.sound !== "off") playSample(); });
  $("#adTry").onclick = playSample;
  $("#adCam").onchange = e => { pref.cam = e.target.value; savePref(); };
  if ($("#adFS")) $("#adFS").onclick = () => { toggleFS(); setTimeout(renderAdmin, 300); };
}
let sampleT;
function playSample() { clearTimeout(sampleT); beep("in"); const v = SOUNDS[pref.sound]; sampleT = setTimeout(() => beep("out"), v?.pre ? 3600 : v?.voice || v?.file ? 2000 : v === SOUNDS.pinpon ? 2000 : 1100); }
function renderAdminState() { const w = $("#adWake"); if (w) w.textContent = wake ? "オン" : "wakeLock" in navigator ? "オフ（再読み込みでオン）" : "この端末では設定できません"; }
$("#adminClose").onclick = () => {
  $("#admin").hidden = true;
  if (!enabledModes().includes(mode)) mode = PUNCH.kiosk.first;
  setMode(mode);
};

/* 日付が変わったら表示を更新・ほかの画面での変更を反映 */
let today = todayISO();
setInterval(() => { if (todayISO() !== today) { today = todayISO(); punchSeed = {}; if (mode === "touch") renderTouch(); } }, 60000);
addEventListener("storage", e => { if (e.key === PUNCH_KEY) { reloadPunch(); if (mode === "touch") renderTouch(); } });
renderModes();
if (pref.sound === "jarvis") loadJarvis();
