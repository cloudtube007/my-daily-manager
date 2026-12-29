export function renderHome({ data, currentUser, getAccountMeta, esc, money, section }) {
  const pending = data.tasks.filter((x) => !x.done).length;
  const wage = data.wages.reduce((s, x) => s + +x.amount, 0);
  const saved = data.savings.reduce((s, x) => s + x, 0);
  const acctMeta = getAccountMeta(currentUser);
  const displayLabel = (data.profile?.name || '').trim() || acctMeta.identifier || 'User';
  const syncInfo = currentUser
    ? `<p>Signed in as <b>${esc(displayLabel)}</b>${data.profile?.name && acctMeta.identifier ? ` (${esc(acctMeta.identifier)})` : ''}. Your data works offline and automatically syncs across Android and Web when online.</p>`
    : `<p>Currently in <b>Guest Mode</b> (device-local storage). You can keep using it offline or <button type="button" class="ghost" id="inlineSignIn" style="padding:4px 9px;font-size:13px">Sign In / Login</button> anytime to sync across devices.</p>`;

  return `<h2>Dashboard</h2>
    <div class="grid">
      <div class="stat">🐷 Savings<strong class="green">${money(saved)}</strong><small>${data.savings.length}/365 numbers marked</small></div>
      <div class="stat">✅ Pending tasks<strong>${pending}</strong><small>${data.tasks.length - pending} completed</small></div>
      <div class="stat">💵 Wages recorded<strong>${money(wage)}</strong><small>${data.wages.length} sessions</small></div>
      <div class="stat">🔔 Reminders<strong>${data.reminders.length}</strong><small>Saved on this device</small></div>
    </div>
    ${section('Quick actions', `<div class="actions">${[['Savings', 'Mark savings'], ['To-do', 'Add task'], ['Daily Wages', 'Add wages'], ['Monthly Tables', 'Monthly tables'], ['Custom Tables', 'Create table']].map(([p, t]) => `<button data-go="${p}">${t}</button>`).join('')}</div>`)}
    ${section('Storage & Cloud Sync', `${syncInfo}<div class="actions"><button class="primary" id="backup">Export backup</button><button class="ghost" id="restoreBtn">Restore backup</button><input id="restoreFile" type="file" accept="application/json" class="hidden"></div>`)}`;
}
