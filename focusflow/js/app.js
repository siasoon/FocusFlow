import { loadState, saveState } from "./storage.js";
import { fetchSuggestedTasks } from "./api.js";
import { todayISO, escapeHTML, formatDate, makeId, priorityLabel } from "./utils.js";

const state = loadState();
let editingTaskId = null;
let toastTimer;
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const today = todayISO();

function persist() {
  const saved = saveState(state);
  if (!saved) showToast("Не удалось сохранить данные. Проверьте свободное место браузера.");
}
function showToast(message) {
  const toast = $("#toast"); toast.textContent = message; toast.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}
function setView(name) {
  $$(".view").forEach(view => view.classList.toggle("active", view.id === `view-${name}`));
  $$(".nav-link").forEach(link => link.classList.toggle("active", link.dataset.view === name));
  $("#crumb-current").textContent = ({ overview:"Обзор", tasks:"Все задачи", habits:"Привычки", analytics:"Аналитика" })[name];
  $("#sidebar").classList.remove("open");
  renderAll();
}
function taskRow(task) {
  return `<div class="task-row ${task.completed ? "is-done" : ""}">
    <button class="check-button ${task.completed ? "checked" : ""}" data-action="toggle-task" data-id="${escapeHTML(task.id)}" aria-label="${task.completed ? "Вернуть задачу" : "Завершить задачу"}">${task.completed ? "✓" : ""}</button>
    <div class="task-main"><div class="task-title">${escapeHTML(task.title)}</div><div class="task-meta">${escapeHTML(task.category || "Другое")} · ${formatDate(task.date)}${task.source === "api" ? " · API" : ""}</div></div>
    <span class="priority ${escapeHTML(task.priority || "medium")}">${priorityLabel(task.priority)}</span>
    <div class="row-actions"><button class="tiny-action" data-action="edit-task" data-id="${escapeHTML(task.id)}" aria-label="Редактировать">✎</button><button class="tiny-action" data-action="delete-task" data-id="${escapeHTML(task.id)}" aria-label="Удалить">×</button></div>
  </div>`;
}
function habitStreak(habit) {
  let streak = 0; const cursor = new Date();
  while (true) {
    const key = cursor.toISOString().slice(0, 10);
    if ((habit.logs || []).includes(key)) { streak++; cursor.setDate(cursor.getDate() - 1); }
    else break;
  }
  return streak;
}
function renderOverview() {
  const todays = state.tasks.filter(t => t.date === today);
  const completed = todays.filter(t => t.completed).length;
  const allDone = state.tasks.filter(t => t.completed).length;
  const habitsDone = state.habits.filter(h => (h.logs || []).includes(today)).length;
  const pct = todays.length ? Math.round(completed / todays.length * 100) : 0;
  $("#stat-today").textContent = todays.length;
  $("#stat-today-note").textContent = `${completed} выполнено`;
  $("#stat-done").textContent = allDone;
  $("#stat-habits").textContent = state.habits.length;
  $("#stat-progress").textContent = `${pct}%`;
  $("#progress-bar").style.width = `${pct}%`;
  $("#nav-task-count").textContent = state.tasks.filter(t => !t.completed).length;
  const list = todays.slice().sort((a,b) => Number(a.completed)-Number(b.completed)).slice(0,5);
  $("#today-task-list").innerHTML = list.length ? list.map(taskRow).join("") : `<div class="empty-state">На сегодня задач пока нет. Добавь первую ✨</div>`;
  $("#today-habit-list").innerHTML = state.habits.length ? state.habits.slice(0,5).map(h => {
    const done = (h.logs || []).includes(today);
    return `<div class="habit-row"><div class="habit-emoji">${escapeHTML(h.icon || "🌱")}</div><div class="habit-info"><strong>${escapeHTML(h.title)}</strong><small>${habitStreak(h)} дней подряд</small></div><button class="habit-check ${done ? "done" : ""}" data-action="toggle-habit" data-id="${escapeHTML(h.id)}" aria-label="Отметить привычку">${done ? "✓" : ""}</button></div>`;
  }).join("") : `<div class="empty-state">Добавь привычку, которую хочешь развивать 🌱</div>`;
}
function renderTasks() {
  const query = $("#task-search").value.trim().toLocaleLowerCase("ru");
  const filter = $("#task-filter").value;
  const sort = $("#task-sort").value;
  let tasks = state.tasks.filter(t => t.title.toLocaleLowerCase("ru").includes(query) || (t.description || "").toLocaleLowerCase("ru").includes(query));
  if (filter === "active") tasks = tasks.filter(t => !t.completed);
  if (filter === "completed") tasks = tasks.filter(t => t.completed);
  if (filter === "today") tasks = tasks.filter(t => t.date === today);
  tasks.sort((a,b) => sort === "priority" ? ({high:0,medium:1,low:2}[a.priority] - {high:0,medium:1,low:2}[b.priority]) : sort === "created" ? (b.createdAt || 0)-(a.createdAt || 0) : a.date.localeCompare(b.date));
  $("#task-summary").textContent = `Показано ${tasks.length} из ${state.tasks.length} задач`;
  $("#all-task-list").innerHTML = tasks.length ? tasks.map(taskRow).join("") : `<div class="no-results">Ничего не найдено. Попробуй изменить запрос или фильтр.</div>`;
}
function renderHabits() {
  const done = state.habits.filter(h => (h.logs || []).includes(today)).length;
  const best = state.habits.reduce((max,h) => Math.max(max, habitStreak(h)), 0);
  $("#habit-total").textContent = state.habits.length;
  $("#habit-checked").textContent = done;
  $("#habit-best").textContent = `${best} дней`;
  $("#all-habit-list").innerHTML = state.habits.length ? state.habits.map(h => {
    const isDone = (h.logs || []).includes(today);
    return `<article class="habit-card"><div class="habit-card-top"><div class="habit-card-emoji">${escapeHTML(h.icon || "🌱")}</div><div><h3>${escapeHTML(h.title)}</h3><p>${isDone ? "Сегодня выполнено — так держать!" : "Ещё один шанс укрепить привычку"}</p></div></div><div class="habit-card-bottom"><span class="streak">🔥 ${habitStreak(h)} дней подряд</span><div class="habit-card-actions"><button data-action="delete-habit" data-id="${escapeHTML(h.id)}">Удалить</button><button class="habit-check ${isDone ? "done" : ""}" data-action="toggle-habit" data-id="${escapeHTML(h.id)}">${isDone ? "✓" : ""}</button></div></div></article>`;
  }).join("") : `<div class="no-results">Пока нет привычек. Создай первую и начни свою серию!</div>`;
}
function renderAnalytics() {
  const total = state.tasks.length, done = state.tasks.filter(t => t.completed).length, active = total-done;
  const max = Math.max(total,1);
  $("#status-chart").innerHTML = [["Выполнено",done,"done-fill"],["В процессе",active,"pending-fill"]].map(([label,n,cls]) => `<div class="bar-line"><span>${label}</span><div class="bar-track"><div class="bar-fill ${cls}" style="width:${n/max*100}%"></div></div><b>${n}</b></div>`).join("");
  const habitsDone = state.habits.filter(h => (h.logs || []).includes(today)).length;
  const pct = state.habits.length ? Math.round(habitsDone/state.habits.length*100) : 0;
  $("#habit-ring").style.background = `conic-gradient(var(--green) ${pct}%, #f0eff5 ${pct}%)`;
  $("#habit-ring-value").textContent = `${pct}%`;
  $("#insight-created").textContent = total;
  $("#insight-completed").textContent = done;
  $("#insight-habits").textContent = state.habits.length;
}
function renderAll() { renderOverview(); renderTasks(); renderHabits(); renderAnalytics(); }
function openTaskDialog(task = null) {
  editingTaskId = task?.id || null;
  $("#task-modal-title").textContent = task ? "Редактировать задачу" : "Новая задача";
  $("#task-title").value = task?.title || "";
  $("#task-description").value = task?.description || "";
  $("#task-date").value = task?.date || today;
  $("#task-priority").value = task?.priority || "medium";
  $("#task-category").value = task?.category || "Личное";
  $("#task-error").textContent = "";
  $("#task-dialog").showModal();
  $("#task-title").focus();
}
function handleTaskSubmit(event) {
  event.preventDefault();
  const title = $("#task-title").value.trim();
  if (!title) { $("#task-error").textContent = "Введите название задачи."; $("#task-title").focus(); return; }
  const task = { id: editingTaskId || makeId(), title, description: $("#task-description").value.trim(), date: $("#task-date").value, priority: $("#task-priority").value, category: $("#task-category").value, completed: editingTaskId ? Boolean(state.tasks.find(t=>t.id===editingTaskId)?.completed) : false, createdAt: editingTaskId ? (state.tasks.find(t=>t.id===editingTaskId)?.createdAt || Date.now()) : Date.now() };
  if (!task.date) { $("#task-error").textContent = "Выберите дату выполнения."; return; }
  if (editingTaskId) state.tasks = state.tasks.map(t => t.id === editingTaskId ? task : t);
  else state.tasks.unshift(task);
  persist(); $("#task-dialog").close(); renderAll(); showToast(editingTaskId ? "Задача обновлена" : "Задача добавлена");
}
function handleHabitSubmit(event) {
  event.preventDefault();
  const title = $("#habit-title").value.trim();
  if (!title) { $("#habit-error").textContent = "Введите название привычки."; return; }
  state.habits.push({ id: makeId(), title, icon: $("#habit-icon").value.trim() || "🌱", logs: [], createdAt: Date.now() });
  persist(); $("#habit-dialog").close(); $("#habit-form").reset(); $("#habit-icon").value = "🌱"; renderAll(); showToast("Привычка добавлена");
}
function handleAction(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === "toggle-task") state.tasks = state.tasks.map(t => t.id === id ? {...t, completed: !t.completed} : t);
  if (action === "delete-task") { if (!confirm("Удалить эту задачу?")) return; state.tasks = state.tasks.filter(t => t.id !== id); showToast("Задача удалена"); }
  if (action === "edit-task") { const task = state.tasks.find(t => t.id === id); if (task) openTaskDialog(task); return; }
  if (action === "toggle-habit") {
    state.habits = state.habits.map(h => {
      if (h.id !== id) return h;
      const logs = h.logs || [];
      return {...h, logs: logs.includes(today) ? logs.filter(d => d !== today) : [...logs, today]};
    });
  }
  if (action === "delete-habit") { if (!confirm("Удалить привычку и её историю?")) return; state.habits = state.habits.filter(h => h.id !== id); showToast("Привычка удалена"); }
  persist(); renderAll();
}
async function importFromAPI() {
  const button = $("#api-import");
  if (button) { button.disabled = true; button.textContent = "Загружаем…"; }
  try {
    const imported = await fetchSuggestedTasks();
    const known = new Set(state.tasks.map(t => t.id));
    const fresh = imported.filter(t => !known.has(t.id));
    state.tasks.push(...fresh); persist(); renderAll();
    showToast(fresh.length ? `Импортировано задач: ${fresh.length}` : "Новых задач для импорта нет");
  } catch (error) {
    console.error(error);
    showToast("Не удалось загрузить данные API. Проверь интернет и попробуй снова.");
  } finally {
    if (button) { button.disabled = false; button.textContent = "Импортировать примеры из API"; }
  }
}
function init() {
  document.body.classList.toggle("dark", state.theme === "dark");
  $("#today-date").textContent = new Intl.DateTimeFormat("ru-RU",{weekday:"short",day:"numeric",month:"long"}).format(new Date());
  $("#welcome-date").textContent = new Intl.DateTimeFormat("ru-RU",{weekday:"long",day:"numeric",month:"long"}).format(new Date()).toUpperCase();
  $$(".nav-link").forEach(link => link.addEventListener("click", () => setView(link.dataset.view)));
  $$("[data-go]").forEach(link => link.addEventListener("click", () => setView(link.dataset.go)));
  $("#quick-add").addEventListener("click", () => openTaskDialog());
  $("#inline-add").addEventListener("click", () => openTaskDialog());
  $("#tasks-add").addEventListener("click", () => openTaskDialog());
  $("#habit-add").addEventListener("click", () => $("#habit-dialog").showModal());
  $("#task-form").addEventListener("submit", handleTaskSubmit);
  $("#habit-form").addEventListener("submit", handleHabitSubmit);
  $("#task-search").addEventListener("input", renderTasks);
  $("#task-filter").addEventListener("change", renderTasks);
  $("#task-sort").addEventListener("change", renderTasks);
  document.addEventListener("click", handleAction);
  $$("[data-close]").forEach(btn => btn.addEventListener("click", () => $(`#${btn.dataset.close}`).close()));
  $("#mobile-menu").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
  $("#theme-toggle").addEventListener("click", () => { state.theme = state.theme === "dark" ? "light" : "dark"; document.body.classList.toggle("dark", state.theme === "dark"); persist(); });
  renderAll();
  // API-кнопка добавляется в панель задач программно, чтобы импорт оставался отдельным действием.
  const toolbar = document.querySelector("#view-tasks .toolbar");
  const apiButton = document.createElement("button");
  apiButton.id = "api-import"; apiButton.className = "secondary-button"; apiButton.textContent = "Импортировать примеры из API";
  apiButton.addEventListener("click", importFromAPI); toolbar.append(apiButton);
}
init();
