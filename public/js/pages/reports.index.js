export function renderReports({ data, money, section }) {
  const saved = data.savings.reduce((s, n) => s + n, 0);
  const wage = data.wages.reduce((s, w) => s + Number(w.amount), 0);
  const pending = data.tasks.filter((t) => !t.done).length;
  return `<h2>Reports &amp; Summary</h2><div class="grid"><div class="stat">Savings<strong class="green">${money(saved)}</strong><small>${data.savings.length} numbers selected</small></div><div class="stat">Wages<strong>${money(wage)}</strong><small>${data.wages.length} sessions</small></div><div class="stat">Tasks pending<strong>${pending}</strong><small>${data.tasks.length} total tasks</small></div><div class="stat">Notes<strong>${data.notes.length}</strong><small>Saved notes</small></div></div>${section('Backup & restore', `<p>Keep a backup file so you can restore your records anytime, even without cloud sign-in.</p><div class="actions"><button class="primary" id="backup">Export all data (JSON)</button><button class="ghost" id="restoreBtn">Restore backup</button><input id="restoreFile" type="file" accept="application/json" class="hidden"></div>`)}`;
}
