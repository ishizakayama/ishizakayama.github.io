"use strict";
/* ───────── 行事・献立：データ管理 ─────────
   ../shared/settings.js と ../children/store.js の後に読み込む。
   いまはブラウザの localStorage に保存する試作版（写真は縮小してから保存）。 */

const MENU_STAFF = typeof ME !== "undefined" ? { name: ME.name, role: meRoleText() } : { name: "山田 花子", role: "ひまわり組 担任" }; // ログイン中の職員
const MENU_KEY = "kodomoen.menu.v2";
const PHOTO_KEY = "kodomoen.menuPhotos.v1";

// 祝日（2026年度・行事・献立表に「祝」と出すため）
const HOLIDAYS = {
  "2026-04-29": "昭和の日", "2026-05-04": "みどりの日", "2026-05-05": "こどもの日", "2026-05-06": "振替休日",
  "2026-07-20": "海の日", "2026-08-11": "山の日", "2026-09-21": "敬老の日", "2026-09-22": "国民の休日", "2026-09-23": "秋分の日",
  "2026-10-12": "スポーツの日", "2026-11-03": "文化の日", "2026-11-23": "勤労感謝の日",
  "2027-01-01": "元日", "2027-01-11": "成人の日", "2027-02-11": "建国記念の日", "2027-02-23": "天皇誕生日",
  "2027-03-21": "春分の日", "2027-03-22": "振替休日",
};
// 園の休園日（年末年始）
const CLOSED_DEFAULT = ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-02", "2027-01-03"];

/* 見本：2026年12月の昼食（平日） */
const SAMPLE_LUNCH = [
  "ごはん\n鮭の塩焼き\nほうれん草のおひたし\n豆腐とわかめのみそ汁",
  "ごはん\n鶏肉のてりやき\nかぼちゃの煮物\n大根のみそ汁\nみかん",
  "カレーライス\nツナとコーンのサラダ\nりんご",
  "ごはん\nさばのみそ煮\nひじきの煮物\nなめこのみそ汁",
  "きつねうどん\nかぼちゃのそぼろ煮\nバナナ",
  "ごはん\nハンバーグ\nブロッコリーのごまあえ\nコンソメスープ",
  "ごはん\n白身魚のフライ\nキャベツの塩もみ\n白菜のみそ汁\nみかん",
  "ちらし寿司\n茶わん蒸し\nすまし汁",
  "ごはん\n肉じゃが\nきゅうりの酢の物\nなすのみそ汁",
  "ロールパン\nクリームシチュー\nマカロニサラダ\nりんご",
  "ごはん\nぶりの照り焼き\n五目豆\n小松菜のみそ汁",
  "ごはん\n八宝菜\n春雨サラダ\n中華スープ",
  "ごはん\n筑前煮\nほうれん草のおかかあえ\n油あげのみそ汁\nバナナ",
  "【クリスマス会】\nケチャップライス\nチキンのから揚げ\nポテトサラダ\nコーンスープ\nいちご",
  "ごはん\n鮭のちゃんちゃん焼き\nれんこんのきんぴら\n豚汁",
  "焼きそば\nかぼちゃサラダ\n卵スープ\nみかん",
  "ごはん\nマーボー豆腐\nもやしのナムル\nわかめスープ",
  "【年越しメニュー】\n年越しそば\nかき揚げ\n煮しめ\nみかん",
];

function seedMenu() {
  const days = {};
  const d = new Date("2026-12-01T00:00:00");
  let i = 0;
  while (d.getMonth() === 11) {
    const iso = isoOf(d), w = d.getDay();
    if (CLOSED_DEFAULT.includes(iso)) days[iso] = { closed: true, note: "年末年始休園", items: {} };
    else if (w >= 1 && w <= 5 && !HOLIDAYS[iso] && i < SAMPLE_LUNCH.length) {
      const text = SAMPLE_LUNCH[i++];
      const note = (text.match(/^【(.+)】/) || [])[1] || "";
      days[iso] = { closed: false, note, items: { "lunch.all": text.replace(/^【.+】\n/, "") } };
    }
    d.setDate(d.getDate() + 1);
  }
  // 見本の行事（12月）
  const EV = {
    "2026-12-04": [{ name: "避難訓練", time: "10:00", cls: "all" }],
    "2026-12-08": [{ name: "身体測定", time: "", cls: "all" }],
    "2026-12-11": [{ name: "12月生まれの誕生会", time: "10:30", cls: "all" }],
    "2026-12-15": [{ name: "生活発表会の練習", time: "", cls: "tulip" }, { name: "生活発表会の練習", time: "", cls: "sakura" }],
    "2026-12-18": [{ name: "クリスマス会", time: "10:00", cls: "all" }],
    "2026-12-22": [{ name: "もちつき見学", time: "10:00", cls: "himawari" }],
    "2026-12-28": [{ name: "大掃除", time: "", cls: "all" }, { name: "年内最終保育日", time: "", cls: "all" }],
  };
  for (const [iso, evs] of Object.entries(EV)) { days[iso] = days[iso] || { closed: false, note: "", items: {} }; days[iso].events = evs; }
  return {
    months: { "2026-12": { publishedAt: "2026-11-25T16:00", publishedBy: "給食室 高橋 みき", changed: false } },
    days,
  };
}

function loadMenu() {
  try { const s = localStorage.getItem(MENU_KEY); if (s) return JSON.parse(s); } catch (e) {}
  return seedMenu();
}
let MENU = loadMenu();
function persistMenu() { try { localStorage.setItem(MENU_KEY, JSON.stringify(MENU)); return true; } catch (e) { return false; } }

let PHOTOS = (() => { try { return JSON.parse(localStorage.getItem(PHOTO_KEY) || "{}"); } catch (e) { return {}; } })();
function persistPhotos() { try { localStorage.setItem(PHOTO_KEY, JSON.stringify(PHOTOS)); return true; } catch (e) { return false; } }
function resetMenu() { try { localStorage.removeItem(MENU_KEY); localStorage.removeItem(PHOTO_KEY); } catch (e) {} MENU = seedMenu(); PHOTOS = {}; }

/* その日の、ある食事・区分の献立（区分の入力がなければ共通の献立を使う） */
function dishesOf(iso, meal, variant) {
  const it = MENU.days[iso]?.items || {};
  return (it[`${meal}.${variant}`] ?? (variant !== "all" ? it[`${meal}.all`] : undefined) ?? "").trim();
}
const dishList = text => text.split(/\n+/).map(s => s.trim()).filter(Boolean);
const photoOf = (iso, meal, variant) => PHOTOS[`${iso}|${meal}.${variant}`] || (variant !== "all" ? PHOTOS[`${iso}|${meal}.all`] : null) || null;

/* その日の行事（名前の入っているもの） */
const eventsOf = iso => (MENU.days[iso]?.events || []).filter(e => e.name && e.name.trim());
const evClassLabel = c => (c === "all" ? "全園" : (CLASSES.find(x => x.id === c)?.name || ""));

/* 献立が入っているか（設定でオンの食事のどれか） */
function dayFilled(iso) {
  const d = MENU.days[iso];
  if (!d || d.closed) return false;
  return enabledMeals().some(m => variantsOf(m.key).some(v => dishesOf(iso, m.key, v)));
}
