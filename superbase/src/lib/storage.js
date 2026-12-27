import { DEFAULT_SETTINGS } from "./finance.js";

const STORAGE_KEY = "chitflow-data-v2";

export function loadAppData() {
  const defaults = {
    settings: { ...DEFAULT_SETTINGS },
    history: [],
    draft: null,
    bids: null,
    winners: ["", ""],
    page: "bidding",
    actualInput: "",
    memberNumber: "1",
    memberPayout: "",
  };
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return defaults;
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") return defaults;
    return {
      ...defaults,
      ...parsed,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      history: Array.isArray(parsed.history) ? parsed.history : [],
      winners: Array.isArray(parsed.winners) ? parsed.winners : ["", ""],
    };
  } catch (error) {
    console.error("Could not load ChitFlow data from local storage.", error);
    return defaults;
  }
}

export function saveAppData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error("Could not save ChitFlow data to local storage.", error);
    throw new Error(
      "Your browser could not save the latest changes. Check available storage.",
    );
  }
}
