export function renderHome({ data, currentUser, getAccountMeta, esc, money, section }) {
  const pending = data.tasks.filter((x) => !x.done).length;
  const wage = data.wages.reduce((s, x) => s + +x.amount, 0);
  const saved = data.savings.reduce((s, x) => s + x, 0);
  const acctMeta = getAccountMeta(currentUser);
  const displayLabel = (data.profile?.name || '').trim() || acctMeta.identifier || 'User';
  const syncInfo = currentUser
    ? `<p style="margin:0 0 8px">Signed in as <b>${esc(displayLabel)}</b>${data.profile?.name && acctMeta.identifier ? ` (${esc(acctMeta.identifier)})` : ''}. Works offline &amp; syncs automatically when online.</p>`
    : `<p style="margin:0 0 8px">Currently in <b>Guest Mode</b> (device-local storage). <button type="button" class="ghost" id="inlineSignIn" style="padding:4px 10px;font-size:12px">Sign In / Login</button> anytime to sync across devices.</p>`;

  const primaryTiles = [
    ['Savings', '🐷', 'Savings'],
    ['To-do', '✅', 'To-do'],
    ['Notes', '📝', 'Notes'],
    ['Daily Wages', '💵', 'Wages'],
  ];
  const moreTiles = [
    ['Reminders', '<img src="./reminder-icon.png" class="rem-logo-img" alt="Reminders">', 'Reminders'],
    ['Monthly Tables', '📅', 'Monthly'],
    ['Custom Tables', '📊', 'Tables'],
    ['Reports', '📈', 'Reports'],
  ];

  return `
    <div class="panel hero-card">
      <div class="card-head">
        <h3>Quick Access</h3>
      </div>
      <div class="quick-grid">
        ${primaryTiles.map(([p, ic, lbl]) => `
          <button type="button" class="quick-tile" data-go="${p}">
            <span class="quick-tile-icon">${ic}</span>
            <span class="quick-tile-label">${lbl}</span>
          </button>
        `).join('')}
      </div>
    </div>

    <div class="pill-strip">
      <button type="button" class="pill-chip" data-go="Savings">Mark Savings</button>
      <button type="button" class="pill-chip" data-go="To-do">Add Task</button>
      <button type="button" class="pill-chip" data-go="Daily Wages">Add Wages</button>
      <button type="button" class="pill-chip" data-go="Notes">New Note</button>
    </div>

    <div class="panel">
      <div class="card-head">
        <h3>More Tools</h3>
      </div>
      <div class="quick-grid">
        ${moreTiles.map(([p, ic, lbl]) => `
          <button type="button" class="quick-tile" data-go="${p}">
            <span class="quick-tile-icon soft">${ic}</span>
            <span class="quick-tile-label">${lbl}</span>
          </button>
        `).join('')}
      </div>
    </div>

    <div class="panel">
      <div class="card-head"><h3>Overview</h3></div>
      <div class="grid overview-grid">
        <div class="stat" data-go="Savings" style="cursor:pointer">🐷 Savings<strong class="green">${money(saved)}</strong><small>${data.savings.length}/365 marked</small></div>
        <div class="stat" data-go="To-do" style="cursor:pointer">✅ Pending tasks<strong>${pending}</strong><small>${data.tasks.length - pending} completed</small></div>
        <div class="stat" data-go="Daily Wages" style="cursor:pointer">💵 Wages recorded<strong>${money(wage)}</strong><small>${data.wages.length} sessions</small></div>
        <div class="stat" data-go="Reminders" style="cursor:pointer"><img src="./reminder-icon.png" class="rem-logo-sm" alt=""> Reminders<strong>${data.reminders.length}</strong><small>Saved on device</small></div>
      </div>
    </div>

    ${section('Storage & Cloud Sync', `${syncInfo}<div class="actions"><button class="primary" id="backup">Export backup</button><button class="ghost" id="restoreBtn">Restore backup</button><input id="restoreFile" type="file" accept="application/json" class="hidden"></div>`)}
  `;
}
