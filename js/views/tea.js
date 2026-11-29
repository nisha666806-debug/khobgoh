// Khobgoh Kitchen Menu View v3.13 (Weekly Day-by-Day Breakfast & Dinner Menu)
import { store } from "../store.js?v=3.13";

const WEEK_DAYS = [
  { key: "mon", label: "Душанбе" },
  { key: "tue", label: "Сешанбе" },
  { key: "wed", label: "Чоршанбе" },
  { key: "thu", label: "Панҷшанбе" },
  { key: "fri", label: "Ҷумъа" },
  { key: "sat", label: "Шанбе" },
  { key: "sun", label: "Якшанбе" }
];

function getTodayKey() {
  const map = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  return map[new Date().getDay()] || "mon";
}

export function renderTea() {
  const menu = (store.state.tea && Array.isArray(store.state.tea.menu)) ? store.state.tea.menu : [];
  const selectedDay = (typeof window !== "undefined" && window.khobgoh?.selectedKitchenDay) || "";
  const todayKey = getTodayKey();

  const daysToShow = selectedDay
    ? WEEK_DAYS.filter(d => d.key === selectedDay)
    : WEEK_DAYS;

  const renderMealList = (items, dayKey, mealType) => {
    if (items.length === 0) {
      return `
        <div style="padding:14px 10px; text-align:center; color:var(--text-faint); font-size:13px; border:1px dashed var(--border); border-radius:var(--radius-sm);">
          Холӣ
        </div>
      `;
    }
    return `
      <div style="display:flex; flex-direction:column; gap:8px;">
        ${items.map(item => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 12px; border:1px solid var(--border); border-radius:var(--radius-sm); background:var(--surface-muted);">
            <div style="min-width:0;">
              <div style="font-weight:700; font-size:14px; color:var(--text-main); word-break:break-word;">${item.title}</div>
              ${item.note ? `<div style="font-size:12px; color:var(--text-muted); margin-top:2px; word-break:break-word;">${item.note}</div>` : ''}
            </div>
            <div style="display:inline-flex; gap:4px; flex-shrink:0;">
              <button class="btn btn-secondary btn-sm" style="padding:3px 7px; font-size:12px;" onclick="window.khobgoh.openEditTeaMenuModal('${item.id}')" title="Таҳрир">✏️</button>
              <button class="btn btn-danger btn-sm" style="padding:3px 7px; font-size:12px;" onclick="window.khobgoh.deleteTeaMenuItem('${item.id}')" title="Нест кардан">🗑️</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  };

  return `
    <div class="page-container">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:12px;">
        <h1 style="font-size:24px; font-weight:800; margin:0; color:var(--text-main);">Менюи ошхона</h1>
        <button class="btn btn-primary" onclick="window.khobgoh.openAddTeaMenuModal('${selectedDay || todayKey}', 'breakfast')">
          + Илова ба меню
        </button>
      </div>

      <!-- Day of Week Filter Bar -->
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:20px;">
        <button
          class="btn btn-sm ${!selectedDay ? 'btn-primary' : 'btn-outline'}"
          onclick="window.khobgoh.changeKitchenDayFilter('')">
          Ҳамаи рӯзҳо
        </button>
        ${WEEK_DAYS.map(d => `
          <button
            class="btn btn-sm ${selectedDay === d.key ? 'btn-primary' : 'btn-outline'}"
            style="${d.key === todayKey && selectedDay !== d.key ? 'border-color:var(--emerald-500); color:var(--emerald-700); font-weight:700;' : ''}"
            onclick="window.khobgoh.changeKitchenDayFilter('${d.key}')">
            ${d.label}${d.key === todayKey ? ' •' : ''}
          </button>
        `).join('')}
      </div>

      <!-- Weekly Menu Cards -->
      <div style="display:flex; flex-direction:column; gap:16px;">
        ${daysToShow.map(d => {
          const isToday = d.key === todayKey;
          const dayItems = menu.filter(item => (item.day || "mon") === d.key);
          const breakfastItems = dayItems.filter(item => item.meal === "breakfast");
          const dinnerItems = dayItems.filter(item => item.meal === "dinner");

          return `
            <div class="card" style="${isToday ? 'border-left:4px solid var(--emerald-600);' : ''}">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid var(--border); flex-wrap:wrap; gap:8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <h3 style="margin:0; font-size:17px; font-weight:800; color:var(--text-main);">📅 ${d.label}</h3>
                  ${isToday ? `<span class="status-pill status-active" style="font-size:11px;">Имрӯз</span>` : ''}
                </div>
                <button class="btn btn-outline btn-sm" onclick="window.khobgoh.openAddTeaMenuModal('${d.key}', 'breakfast')">
                  + Илова
                </button>
              </div>

              <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:14px;">
                <!-- Субҳона -->
                <div>
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                    <span style="font-weight:700; font-size:14px; color:var(--emerald-800);">☀️ Субҳона</span>
                    <button class="btn btn-secondary btn-sm" style="padding:2px 8px; font-size:12px;" onclick="window.khobgoh.openAddTeaMenuModal('${d.key}', 'breakfast')">+</button>
                  </div>
                  ${renderMealList(breakfastItems, d.key, 'breakfast')}
                </div>

                <!-- Шом -->
                <div>
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                    <span style="font-weight:700; font-size:14px; color:var(--indigo-500);">🌙 Шом</span>
                    <button class="btn btn-secondary btn-sm" style="padding:2px 8px; font-size:12px;" onclick="window.khobgoh.openAddTeaMenuModal('${d.key}', 'dinner')">+</button>
                  </div>
                  ${renderMealList(dinnerItems, d.key, 'dinner')}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}
