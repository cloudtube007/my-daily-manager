export function renderReports({ data, money, section }) {
  const saved = data.savings.reduce((s, n) => s + n, 0);
  const wage = data.wages.reduce((s, w) => s + Number(w.amount), 0);
  const pending = data.tasks.filter((t) => !t.done).length;

  const summaryBar = `<div class="export-bar">
    <button type="button" class="ghost export-btn" data-export-cat="reports:excel">📊 Export Summary (Excel)</button>
    <button type="button" class="ghost export-btn" data-export-cat="reports:pdf">📄 Export Summary (PDF)</button>
    <button type="button" class="ghost export-btn" data-open-share="cat:reports">📤 Share Summary</button>
  </div>`;

  const catList = [
    { key: 'savings', icon: '🐷', label: 'Savings', count: `${data.savings.length}/365 marked` },
    { key: 'wages', icon: '💵', label: 'Daily Wages & Spends', count: `${data.wages.length} records` },
    { key: 'todo', icon: '✅', label: 'To-do Tasks', count: `${data.tasks.length} tasks` },
    { key: 'notes', icon: '📝', label: 'Notes', count: `${data.notes.length} notes` },
    { key: 'reminders', icon: '🔔', label: 'Reminders', count: `${data.reminders.length} reminders` },
    { key: 'monthly', icon: '📅', label: 'Monthly Tables', count: `${data.monthlyTables.length} tables` },
    { key: 'custom', icon: '📊', label: 'Custom Tables', count: `${data.tables.length} tables` },
  ];

  const multiShareHtml = `
    <p class="muted" style="margin:0 0 10px;font-size:13px">Select one or more categories to export or share together, or tap <b>Share</b> on any category individually.</p>
    <div class="cat-share-list" id="reportCatList">
      ${catList.map((c) => `
        <div class="cat-share-row">
          <label class="cat-check-label">
            <input type="checkbox" class="report-cat-cb" value="${c.key}" checked>
            <span>${c.icon} <b>${c.label}</b> <small class="muted">(${c.count})</small></span>
          </label>
          <button type="button" class="ghost share-mini-btn" data-open-share="cat:${c.key}">📤 Share</button>
        </div>
      `).join('')}
    </div>
    <div style="margin-top:12px">
      <label>Format for Selected Categories</label>
      <select id="reportMultiFormat">
        <option value="pdf">📄 PDF Document (.pdf)</option>
        <option value="word">📝 Word Document (.doc)</option>
        <option value="excel">📊 Excel Sheet (.xls)</option>
        <option value="image">🖼️ Image (.png)</option>
        <option value="text">💬 Plain Text</option>
      </select>
    </div>
    <div class="actions" style="margin-top:12px">
      <button type="button" class="primary" id="shareSelectedCatsBtn" style="flex:1">📤 Share Selected</button>
      <button type="button" class="ghost" id="exportSelectedCatsBtn" style="flex:1">⬇️ Export Selected</button>
    </div>
  `;

  return `<h2>Reports &amp; Summary</h2>
    <div class="grid">
      <div class="stat">Savings<strong class="green">${money(saved)}</strong><small>${data.savings.length} numbers selected</small></div>
      <div class="stat">Wages &amp; Spends<strong>${money(wage)}</strong><small>${data.wages.length} records</small></div>
      <div class="stat">Tasks pending<strong>${pending}</strong><small>${data.tasks.length} total tasks</small></div>
      <div class="stat">Notes<strong>${data.notes.length}</strong><small>Saved notes</small></div>
    </div>
    ${section('Export reports', `<p class="muted" style="margin:0 0 8px">Export or share your complete summary in Excel, PDF, Word, or Image format.</p>${summaryBar}`)}
    ${section('Share & Export by Category', multiShareHtml)}
    ${section('Backup & restore', `<p>Keep a backup file so you can restore your records anytime, even without cloud sign-in.</p><div class="actions"><button class="primary" id="backup">Export all data (JSON)</button><button class="ghost" id="restoreBtn">Restore backup</button><input id="restoreFile" type="file" accept="application/json" class="hidden"></div>`)}`;
}
