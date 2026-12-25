const API_URL = "https://dummyjson.com/todos?limit=8";
export async function fetchSuggestedTasks() {
  const response = await fetch(API_URL, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Ошибка сервера: ${response.status}`);
  const payload = await response.json();
  if (!Array.isArray(payload.todos)) throw new Error("Сервер вернул данные в неожиданном формате.");
  return payload.todos.map(item => ({
    id: `api-${item.id}`,
    title: String(item.todo).slice(0, 90),
    description: "Импортировано из демонстрационного REST API",
    date: new Date().toISOString().slice(0, 10),
    priority: "medium",
    category: "Другое",
    completed: Boolean(item.completed),
    createdAt: Date.now(),
    source: "api"
  }));
}
