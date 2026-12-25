const STORAGE_KEY = "focusflow-data-v1";
export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { tasks: [], habits: [], theme: "light" };
    const parsed = JSON.parse(raw);
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      theme: parsed.theme === "dark" ? "dark" : "light"
    };
  } catch (error) {
    console.error("Не удалось прочитать локальные данные:", error);
    return { tasks: [], habits: [], theme: "light" };
  }
}
export function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); return true; }
  catch (error) { console.error("Не удалось сохранить данные:", error); return false; }
}
