"use strict";
/* ───────── 園全体の設定（各画面で共通） ─────────
   いまはブラウザの localStorage に保存する試作版。 */

const SETTINGS_KEY = "kodomoen.settings.v1";

// 初期値（この園の設定）
const DEFAULT_SETTINGS = {
  earlySlots: [{ start: "07:30", end: "08:00" }],
  extendedSlots: [
    { start: "16:00", end: "17:00" },
    { start: "16:00", end: "18:00" },
    { start: "16:00", end: "19:00" },
  ],
  // 献立配信：配信する食事と、乳児・幼児で献立を分けるか（この園は昼食のみ・1種類）
  menu: {
    meals: {
      amSnack: { on: false, split: false },
      lunch:   { on: true,  split: false },
      pmSnack: { on: false, split: false },
    },
  },
};

/* 献立の食事の種類 */
const MEALS = [
  { key: "amSnack", label: "朝のおやつ", short: "朝おやつ" },
  { key: "lunch",   label: "昼食",       short: "昼食" },
  { key: "pmSnack", label: "午後のおやつ", short: "午後おやつ" },
];
const MENU_VARIANTS = { infant: "乳児（0〜2歳児）", child: "幼児（3〜5歳児）", all: "" };
const enabledMeals = () => MEALS.filter(m => SETTINGS.menu?.meals?.[m.key]?.on);
const variantsOf = mealKey => (SETTINGS.menu?.meals?.[mealKey]?.split ? ["infant", "child"] : ["all"]);

function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
    if (s) {
      const d = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
      return { ...d, ...s, menu: { meals: { ...d.menu.meals, ...(s.menu?.meals || {}) } } };
    }
  } catch (e) { /* 読めなければ初期値 */ }
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
}
function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) {}
}

let SETTINGS = loadSettings();

/* 時間帯は "07:30-08:00" の形の文字列で園児に保存する */
const slotKey = s => `${s.start}-${s.end}`;
const slotLabel = key => (key ? key.split("-").map(t => t.replace(/^0(\d)/, "$1")).join("〜") : "");
const sortSlots = list => list.slice().sort((a, b) => (a.start + a.end).localeCompare(b.start + b.end));
