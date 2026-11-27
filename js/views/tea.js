// Khobgoh Tea Menu View v3.10 (Simple Breakfast & Dinner Menu)
import { store } from "../store.js?v=3.10";

export function renderTea() {
  const menu = (store.state.tea && Array.isArray(store.state.tea.menu)) ? store.state.tea.menu : [];
  const breakfastItems = menu.filter(item => item.meal === "breakfast");
  const dinnerItems = menu.filter(item => item.meal === "dinner");

  const renderList = (items, mealType, emptyText) => {
    if (items.length === 0) {
      return `
        <div style="text-align:center; padding:28px 16px; color:var(--text-muted); font-size:14px;">
          ${emptyText}
        </div>
      `;
    }
    return `
      <div style="display:flex; flex-direction:column; gap:10px;">
        ${items.map(item => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; padding:12px 14px; border:1px solid var(--border); border-radius:var(--radius-md); background:var(--surface-muted);">
            <div style="min-width:0;">
              <div style="font-weight:700; font-size:15px; color:var(--text-main); word-break:break-word;">${item.title}</div>
              ${item.note ? `<div style="font-size:13px; color:var(--text-muted); margin-top:2px; word-break:break-word;">${item.note}</div>` : ''}
            </div>
            <div style="display:inline-flex; gap:6px; flex-shrink:0;">
              <button class="btn btn-secondary btn-sm" style="padding:4px 8px;" onclick="window.khobgoh.openEditTeaMenuModal('${item.id}')" title="Таҳрир">✏️</button>
              <button class="btn btn-danger btn-sm" style="padding:4px 8px;" onclick="window.khobgoh.deleteTeaMenuItem('${item.id}')" title="Нест кардан">🗑️</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  };

  return `
    <div class="page-container">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; flex-wrap:wrap; gap:12px;">
        <h1 style="font-size:24px; font-weight:800; margin:0; color:var(--text-main);">Менюи чойнӯшӣ</h1>
        <button class="btn btn-primary" onclick="window.khobgoh.openAddTeaMenuModal()">
          + Илова ба меню
        </button>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:20px;">
        <!-- Субҳона -->
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid var(--border);">
            <h3 style="margin:0; font-size:18px; font-weight:800; color:var(--emerald-800);">☀️ Субҳона</h3>
            <button class="btn btn-outline btn-sm" onclick="window.khobgoh.openAddTeaMenuModal('breakfast')">+ Илова</button>
          </div>
          ${renderList(breakfastItems, 'breakfast', 'Менюи субҳона ҳоло холӣ аст.')}
        </div>

        <!-- Шом -->
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid var(--border);">
            <h3 style="margin:0; font-size:18px; font-weight:800; color:var(--indigo-500);">🌙 Шом</h3>
            <button class="btn btn-outline btn-sm" onclick="window.khobgoh.openAddTeaMenuModal('dinner')">+ Илова</button>
          </div>
          ${renderList(dinnerItems, 'dinner', 'Менюи шом ҳоло холӣ аст.')}
        </div>
      </div>
    </div>
  `;
}
