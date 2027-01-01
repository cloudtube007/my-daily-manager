const CHART_COLORS = ['#2563eb', '#10b981', '#06b6d4', '#f59e0b', '#8b5cf6', '#f97316', '#ec4899', '#64748b'];

function asAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(key) {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'short' });
}

function safeDate(value) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function renderFinancialAnalytics({ data, money, esc }) {
  const savings = Array.isArray(data.savings) ? data.savings : [];
  const wages = Array.isArray(data.wages) ? data.wages : [];
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const savedTotal = savings.reduce((sum, n) => sum + asAmount(n), 0);
  const savingsPct = Math.min(100, (savings.length / 365) * 100);
  const circumference = 2 * Math.PI * 43;
  const dash = circumference * savingsPct / 100;

  const now = new Date();
  const monthKeys = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    monthKeys.push(monthKey(d));
  }
  const monthTotals = Object.fromEntries(monthKeys.map((key) => [key, 0]));
  const categoryTotals = new Map();
  const statusTotals = new Map();
  wages.forEach((record) => {
    const amount = asAmount(record.amount);
    const date = safeDate(record.date);
    if (date) {
      const key = monthKey(date);
      if (Object.prototype.hasOwnProperty.call(monthTotals, key)) monthTotals[key] += amount;
    }
    const category = String(record.category || 'Uncategorized');
    categoryTotals.set(category, (categoryTotals.get(category) || 0) + amount);
    const status = String(record.status || 'Unspecified');
    statusTotals.set(status, (statusTotals.get(status) || 0) + amount);
  });

  const maxMonth = Math.max(1, ...Object.values(monthTotals));
  const hasRecentMonthRecords = Object.values(monthTotals).some((value) => value > 0);
  const monthChart = hasRecentMonthRecords
    ? `<div class="myro-bar-chart" role="img" aria-label="Recorded amount by month for the last six months">${monthKeys.map((key) => {
        const value = monthTotals[key];
        const height = Math.max(value > 0 ? 5 : 2, (value / maxMonth) * 100);
        return `<div class="myro-bar-col"><span class="myro-bar-value">${value ? esc(money(value)) : '—'}</span><div class="myro-bar-track"><div class="myro-bar-fill" style="height:${height}%"></div></div><span class="myro-bar-label">${monthLabel(key)}</span></div>`;
      }).join('')}</div>`
    : `<p class="myro-empty-chart">${wages.length ? 'No dated records in the last six months.' : 'Add your first wage or spend record to see the monthly trend.'}</p>`;

  const categories = [...categoryTotals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxCategory = Math.max(1, ...categories.map(([, value]) => value));
  const categoryChart = categories.length
    ? `<div class="myro-category-chart">${categories.map(([name, value], index) => `<div class="myro-category-row"><div class="myro-category-meta"><span>${esc(name)}</span><b>${esc(money(value))}</b></div><div class="myro-category-track"><span style="width:${Math.max(2, value / maxCategory * 100)}%;background:${CHART_COLORS[index % CHART_COLORS.length]}"></span></div></div>`).join('')}</div>`
    : '<p class="myro-empty-chart">Your category totals will appear here after you add records.</p>';

  const recent = [...wages].sort((a, b) => {
    const da = safeDate(a.date)?.getTime() || 0;
    const db = safeDate(b.date)?.getTime() || 0;
    return db - da || Number(b.id || 0) - Number(a.id || 0);
  }).slice(0, 5);
  const recentRecords = recent.length
    ? `<div class="myro-record-list">${recent.map((record) => `<div class="myro-record-row"><div class="myro-record-icon">${record.status === 'Received' ? '↗' : '₹'}</div><div class="myro-record-main"><b>${esc(record.work || record.category || 'Record')}</b><small>${esc(record.date || 'No date')} · ${esc(record.category || 'Uncategorized')}</small></div><div class="myro-record-amount"><b>${esc(money(record.amount))}</b><small class="myro-status ${String(record.status || '').toLowerCase().replace(/[^a-z]/g, '')}">${esc(record.status || 'Unspecified')}</small></div></div>`).join('')}</div>`
    : '<p class="myro-empty-chart">No records yet. Add a record in Daily Wages & Spends.</p>';

  const completedTasks = tasks.filter((task) => task.done).length;
  const taskPct = tasks.length ? Math.round(completedTasks / tasks.length * 100) : 0;
  const statusItems = [...statusTotals.entries()].sort((a, b) => b[1] - a[1]);
  const statusHtml = statusItems.length
    ? `<div class="myro-status-summary">${statusItems.map(([status, value]) => `<div><span>${esc(status)}</span><b>${esc(money(value))}</b></div>`).join('')}</div>`
    : '<p class="myro-empty-chart">Status totals appear when you save records.</p>';

  return `
    <section class="myro-analytics-block" aria-label="Financial overview">
      <div class="myro-section-heading"><div><span class="myro-eyebrow">YOUR PROGRESS</span><h2>Financial overview</h2></div><span class="myro-live-dot">Live records</span></div>
      <div class="myro-analytics-grid">
        <article class="myro-insight-card myro-savings-card">
          <div class="myro-insight-title"><span>🐷</span><div><h3>365-Day Savings</h3><small>Challenge progress</small></div></div>
          <div class="myro-savings-content">
            <svg class="myro-progress-ring" viewBox="0 0 100 100" role="img" aria-label="${savings.length} of 365 savings days completed"><circle class="myro-ring-bg" cx="50" cy="50" r="43"/><circle class="myro-ring-value" cx="50" cy="50" r="43" stroke-dasharray="${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}" transform="rotate(-90 50 50)"/><text x="50" y="47" text-anchor="middle" class="myro-ring-number">${Math.round(savingsPct)}%</text><text x="50" y="61" text-anchor="middle" class="myro-ring-caption">complete</text></svg>
            <div class="myro-savings-stats"><strong>${esc(money(savedTotal))}</strong><span>total saved</span><b>${savings.length} / 365 days</b><small>${Math.max(0, 365 - savings.length)} days remaining</small></div>
          </div>
          <button type="button" class="myro-card-link" data-go="Savings">Open savings challenge <span>→</span></button>
        </article>
        <article class="myro-insight-card">
          <div class="myro-insight-title"><span>📈</span><div><h3>Monthly records</h3><small>Recorded amount · last 6 months</small></div></div>
          ${monthChart}
          <button type="button" class="myro-card-link" data-go="Monthly Records">View all records <span>→</span></button>
        </article>
        <article class="myro-insight-card">
          <div class="myro-insight-title"><span>🧾</span><div><h3>Category breakdown</h3><small>Amount recorded by category</small></div></div>
          ${categoryChart}
          <button type="button" class="myro-card-link" data-go="Category Breakdown">Manage categories <span>→</span></button>
        </article>
        <article class="myro-insight-card">
          <div class="myro-insight-title"><span>📋</span><div><h3>Daily organizer</h3><small>Task completion</small></div></div>
          <div class="myro-task-progress"><div class="myro-task-progress-head"><strong>${completedTasks} / ${tasks.length}</strong><span>${taskPct}% done</span></div><div class="myro-category-track"><span style="width:${taskPct}%"></span></div><p>${tasks.length ? `${tasks.length - completedTasks} task(s) still to do` : 'Add tasks to track your daily progress.'}</p></div>
          ${statusHtml}
          <button type="button" class="myro-card-link" data-go="Daily Organizer">Open organizer <span>→</span></button>
        </article>
      </div>
      <article class="myro-insight-card myro-recent-card"><div class="myro-insight-title"><span>🗂️</span><div><h3>Recent records</h3><small>Your latest saved wage and spend entries</small></div></div>${recentRecords}<button type="button" class="myro-card-link" data-go="Monthly Records">See complete record history <span>→</span></button></article>
    </section>`;
}
