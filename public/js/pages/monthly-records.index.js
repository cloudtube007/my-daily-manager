function dateValue(value) {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}
function monthName(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}
export function renderMonthlyRecords({ data, money, esc, section }) {
  const records = [...(data.wages || [])].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const groups = new Map();
  for (const r of records) {
    const d = dateValue(r.date);
    const key = d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}` : 'undated';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const body = groups.size ? [...groups.entries()].map(([key, rows]) => {
    const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    return `<article class="myro-insight-card" style="margin:0 0 12px"><div class="myro-insight-title"><span>📅</span><div><h3>${key === 'undated' ? 'Records without a date' : esc(monthName(key))}</h3><small>${rows.length} record(s)</small></div><strong style="margin-left:auto">${money(total)}</strong></div><div class="tablewrap"><table><tr><th>Date</th><th>Category</th><th>Details</th><th>Amount</th><th>Status</th></tr>${rows.map(r => `<tr><td>${esc(r.date || '—')}</td><td>${esc(r.category || 'Spends')}</td><td>${esc(r.work || '—')}</td><td>${money(r.amount)}</td><td>${esc(r.status || '—')}</td></tr>`).join('')}</table></div></article>`;
  }).join('') : '<p class="muted">No monthly records yet. Add your first entry in Daily Wages & Spends.</p>';
  return `<h2>Monthly Records</h2><p class="muted">Your saved wage and spending records grouped by month.</p><div class="actions"><button type="button" class="primary" data-go="Daily Wages">Add or manage records</button><button type="button" class="ghost" data-go="Reports">Back to reports</button></div>${body}`;
}
