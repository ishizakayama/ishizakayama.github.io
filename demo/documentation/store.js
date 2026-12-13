"use strict";
/* ───────── ドキュメンテーション：データ管理 ─────────
   ../shared/settings.js → ../children/store.js の後に読み込む。
   本文などは localStorage、写真は容量が大きいので端末のデータベース（IndexedDB）に保存する。
   { id, date, target: { all, classes: [] }, title, body,
     photos: [{ id, cmt, sample? }], status: "draft"|"sent", sentAt, updatedAt, author, reads: { 園児ID: 日時 } } */

const DOCU_KEY = "kodomoen.documentation.v1";
const DOCU_STAFF = typeof ME !== "undefined" ? { name: ME.name, cls: meCls() || "himawari" } : { name: "山田 花子", cls: "himawari" }; // ログイン中の職員
const DOCU_MAX_PHOTOS = 30;

/* ── 写真の保存（IndexedDB） ── */
const PhotoDB = (() => {
  let dbp;
  const open = () => (dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open("kodomoen-photos", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("docu");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction("docu", mode), s = t.objectStore("docu"), q = fn(s); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  return {
    put: (id, blob) => tx("readwrite", s => s.put(blob, id)),
    get: id => tx("readonly", s => s.get(id)),
    del: ids => tx("readwrite", s => { ids.forEach(id => s.delete(id)); }),
    clear: () => tx("readwrite", s => s.clear()),
  };
})();

/* ── サンプル写真（イラスト） ── */
const SAMPLE_SCENES = {
  xmas:   { bg: "#DDEBFF", ground: "#F7F7F7", draw: `<polygon points="400,90 300,330 500,330" fill="#2E9E5B"/><polygon points="400,170 280,430 520,430" fill="#258A4E"/><rect x="380" y="430" width="40" height="50" fill="#8B5A2B"/><circle cx="400" cy="85" r="18" fill="#FFCC00"/><circle cx="350" cy="300" r="12" fill="#FF3B30"/><circle cx="440" cy="360" r="12" fill="#007AFF"/><circle cx="380" cy="400" r="12" fill="#FF9500"/>` },
  music:  { bg: "#FFF1DE", ground: "#F2D3A8", draw: `<rect x="230" y="200" width="340" height="190" rx="18" fill="#FF8A65"/><circle cx="300" cy="300" r="34" fill="#FFE0B2"/><circle cx="400" cy="300" r="34" fill="#FFE0B2"/><circle cx="500" cy="300" r="34" fill="#FFE0B2"/><path d="M620 110v120a28 22 0 1 1-12-18V140l70-20v90a28 22 0 1 1-12-18v-102z" fill="#5856D6"/>` },
  garden: { bg: "#CFEFFF", ground: "#9BD67E", draw: `<circle cx="660" cy="110" r="56" fill="#FFD54F"/><rect x="150" y="250" width="18" height="190" fill="#8D6E63"/><circle cx="160" cy="230" r="80" fill="#4CAF50"/><circle cx="380" cy="400" r="28" fill="#FF7043"/><rect x="368" y="428" width="24" height="60" rx="10" fill="#42A5F5"/><circle cx="500" cy="390" r="28" fill="#FFB74D"/><rect x="488" y="418" width="24" height="60" rx="10" fill="#EC407A"/>` },
  leaf:   { bg: "#FFF6E5", ground: "#E9C99A", draw: `<ellipse cx="260" cy="300" rx="80" ry="40" transform="rotate(-30 260 300)" fill="#FF8F00"/><ellipse cx="420" cy="380" rx="80" ry="40" transform="rotate(20 420 380)" fill="#E64A19"/><ellipse cx="560" cy="260" rx="80" ry="40" transform="rotate(-10 560 260)" fill="#FBC02D"/><ellipse cx="340" cy="190" rx="60" ry="30" transform="rotate(40 340 190)" fill="#D84315"/>` },
  craft:  { bg: "#F3E8FF", ground: "#D7B98E", draw: `<circle cx="400" cy="270" r="140" fill="none" stroke="#6D4C41" stroke-width="44"/><circle cx="300" cy="190" r="20" fill="#8D6E63"/><circle cx="500" cy="190" r="20" fill="#8D6E63"/><circle cx="270" cy="320" r="20" fill="#A1887F"/><circle cx="530" cy="330" r="20" fill="#A1887F"/><circle cx="400" cy="140" r="16" fill="#FF3B30"/><path d="M370 400l30 40 30-40z" fill="#FF3B30"/>` },
  clay:   { bg: "#FFF8E1", ground: "#E0E0E0", draw: `<ellipse cx="280" cy="340" rx="90" ry="50" fill="#FFFDE7" stroke="#E6DDB5" stroke-width="6"/><ellipse cx="480" cy="360" rx="70" ry="40" fill="#FFF9C4" stroke="#E6DDB5" stroke-width="6"/><circle cx="380" cy="250" r="40" fill="#FFFDE7" stroke="#E6DDB5" stroke-width="6"/><circle cx="600" cy="300" r="26" fill="#FFF59D"/>` },
  rope:   { bg: "#E3F2FD", ground: "#C8B08C", draw: `<path d="M260 380 Q400 40 540 380" fill="none" stroke="#FF5722" stroke-width="10"/><circle cx="400" cy="250" r="34" fill="#FFCC80"/><rect x="376" y="284" width="48" height="90" rx="18" fill="#26A69A"/><rect x="380" y="372" width="14" height="50" fill="#455A64"/><rect x="406" y="372" width="14" height="50" fill="#455A64"/>` },
  lunch:  { bg: "#FFF3E0", ground: "#BCAAA4", draw: `<circle cx="400" cy="290" r="170" fill="#fff" stroke="#E0E0E0" stroke-width="8"/><circle cx="340" cy="250" r="60" fill="#FFFDE7"/><circle cx="470" cy="250" r="50" fill="#A5D6A7"/><circle cx="400" cy="360" r="55" fill="#FFAB91"/>` },
};
const sampleSrc = kind => {
  const s = SAMPLE_SCENES[kind] || SAMPLE_SCENES.garden;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><rect width="800" height="600" fill="${s.bg}"/><rect y="440" width="800" height="160" fill="${s.ground}"/>${s.draw}</svg>`);
};

/* ── サンプル ── */
function seedDocus() {
  const t = todayISO(), back = n => { let d = addDays(t, -n); if (new Date(d + "T00:00:00").getDay() === 0) d = addDays(d, -1); return d; };
  const P = (kind, cmt) => ({ id: `S-${kind}-${Math.random().toString(36).slice(2, 7)}`, sample: kind, cmt });
  const list = [
    { id: "D0006", date: t, target: { all: false, classes: ["usagi"] }, title: "ままごとコーナーでお店屋さん", status: "pending", author: "石井 なつみ", requestedAt: `${t}T11:40`,
      body: "ままごとコーナーで、お店屋さんごっこが始まりました。\n「いらっしゃいませ」「これください」と、やりとりを楽しむ姿が見られました。\n友だちのまねをして、お皿にごちそうを並べる子もいました。",
      photos: [P("lunch", "どうぞ、めしあがれ"), P("clay", "おだんごを作ったよ")] },
    { id: "D0005", date: t, target: { all: false, classes: ["himawari"] }, title: "縄跳びに挑戦！", status: "draft", author: "山田 花子",
      body: "今日は園庭で縄跳びをしました。\n前回は1回跳ぶのがやっとだった子も、今日は「見て見て！」と連続で跳ぶ姿を見せてくれました。",
      photos: [P("rope", "5回連続で跳べたよ！"), P("garden", "")] },
    { id: "D0004", date: back(2), target: { all: false, classes: ["himawari"] }, title: "クリスマス会の合奏練習", status: "sent", author: "山田 花子",
      body: "クリスマス会に向けて、鈴とカスタネットで合奏の練習をしています。\n\nはじめは自分の楽器を鳴らすことに夢中でしたが、今日は「ここで鳴らすんだよ」と友だち同士で教え合う姿が見られました。友だちの音を聞きながら合わせようとする気持ちが育ってきています。\n\n当日の発表を、どうぞ楽しみにしていてください。",
      photos: [P("music", "鈴の音をそろえて"), P("xmas", "ツリーの前で練習"), P("music", "指揮者役も交代で"), P("garden", "練習のあとは園庭で一休み")] },
    { id: "D0003", date: back(3), target: { all: false, classes: ["sakura"] }, title: "どんぐりでリース作り", status: "sent", author: "佐々木 美穂",
      body: "散歩で集めたどんぐりや松ぼっくりを使って、クリスマスリースを作りました。\nどこに何を飾るか、一人ひとりがじっくり考えて作っていました。完成したリースは、お迎えの時に玄関でご覧ください。",
      photos: [P("craft", "どれを飾ろうかな"), P("leaf", "集めた葉っぱも使いました"), P("craft", "完成！")] },
    { id: "D0002", date: back(4), target: { all: false, classes: ["hiyoko"] }, title: "はじめての小麦粉粘土", status: "sent", author: "高橋 由美",
      body: "ひよこ組で、はじめて小麦粉粘土にふれました。\n最初はそっと指でつついていましたが、だんだん手のひらでぎゅっと握ったり、ちぎったりして感触を楽しんでいました。\n※小麦アレルギーのお子さんは、米粉粘土で一緒に楽しみました。",
      photos: [P("clay", "ふわふわ、ぎゅっ"), P("clay", "")] },
    { id: "D0001", date: back(6), target: { all: false, classes: ["usagi", "risu"] }, title: "園庭で落ち葉あそび", status: "sent", author: "伊藤 さくら",
      body: "園庭の落ち葉を集めて、うさぎ組・りす組いっしょに遊びました。\n落ち葉を空に投げて「雨みたい！」と大喜び。色や形の違う葉っぱを見比べる姿も見られました。",
      photos: [P("leaf", "落ち葉のシャワー"), P("leaf", "いろんな色があるね"), P("garden", "みんなで集めました")] },
  ];
  for (const d of list) {
    d.updatedAt = `${d.date}T16:30`;
    if (d.status === "sent") { d.sentAt = `${d.date}T17:05`; d.reads = sampleReads(d); } else d.reads = {};
  }
  return { list, seq: 6 };
}
const docuRand = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
function docuKids(d) { return KIDS.filter(k => k.status === "enrolled" && (d.target.all || d.target.classes.includes(k.cls))); }
function sampleReads(d) {
  const r = {};
  for (const k of docuKids(d)) if (docuRand(d.id + k.id) < 0.85) r[k.id] = `${d.date}T${String(17 + Math.floor(docuRand(k.id + d.id) * 5)).padStart(2, "0")}:${String(Math.floor(docuRand(d.id + k.id + "m") * 60)).padStart(2, "0")}`;
  return r;
}
/* 承認：承認待ち（pending）を配信する・差し戻す */
function approveDocu(d, by) { d.status = "sent"; d.sentAt = nowAt(); d.reads = {}; d.approvedBy = by; d.approvedAt = nowAt(); delete d.returnNote; persistDocu(); }
function returnDocu(d, note, by) { d.status = "draft"; d.returnNote = note; d.returnedBy = by; d.updatedAt = nowAt(); persistDocu(); }
let DOCU = (() => { try { const s = JSON.parse(localStorage.getItem(DOCU_KEY) || "null"); if (s?.list) return s; } catch (e) {} return seedDocus(); })();
function persistDocu() { try { localStorage.setItem(DOCU_KEY, JSON.stringify(DOCU)); return true; } catch (e) { return false; } }
async function resetDocu() { localStorage.removeItem(DOCU_KEY); try { await PhotoDB.clear(); } catch (e) {} DOCU = seedDocus(); }
const docuTargetLabel = t => (t.all ? "全クラス" : t.classes.map(c => C[c]?.name).filter(Boolean).join("・") || "（クラス未選択）");
