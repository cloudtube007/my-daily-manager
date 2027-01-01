const COLORS = ['#2563eb','#10b981','#06b6d4','#f59e0b','#8b5cf6','#f97316','#ec4899','#64748b'];
export function renderCategoryBreakdown({ data, money, esc }) {
  const totals = new Map();
  for (const r of (data.wages || [])) {
    const name = String(r.category || 'Uncategorized');
    totals.set(name, (totals.get(name) || 0) + (Number(r.amount) || 0));
  }
  const entries = [...totals.entries()].sort((a,b)=>b[1]-a[1]);
  const all = entries.reduce((s,[,v])=>s+v,0);
  const max = Math.max(1,...entries.map(([,v])=>v));
  const content = entries.length ? `<div class="myro-insight-card"><div class="myro-insight-title"><span>🧾</span><div><h3>Amount by category</h3><small>${entries.length} categories · total ${money(all)}</small></div></div><div class="myro-category-chart">${entries.map(([name,value],i)=>`<div class="myro-category-row"><div class="myro-category-meta"><span>${esc(name)}</span><b>${money(value)} · ${all ? Math.round(value/all*100) : 0}%</b></div><div class="myro-category-track"><span style="width:${Math.max(2,value/max*100)}%;background:${COLORS[i%COLORS.length]}"></span></div></div>`).join('')}</div></div>` : '<p class="muted">Category totals will appear after you add wage or spending records.</p>';
  const statuses = new Map();
  for (const r of (data.wages || [])) { const k=String(r.status || 'Unspecified'); statuses.set(k,(statuses.get(k)||0)+(Number(r.amount)||0)); }
  const statusHtml = statuses.size ? `<div class="myro-insight-card" style="margin-top:12px"><div class="myro-insight-title"><span>💳</span><div><h3>Payment status</h3><small>Amounts grouped by status</small></div></div><div class="myro-status-summary">${[...statuses.entries()].map(([k,v])=>`<div><span>${esc(k)}</span><b>${money(v)}</b></div>`).join('')}</div></div>` : '';
  return `<h2>Category Breakdown</h2><p class="muted">See where your recorded amounts are distributed.</p>${content}${statusHtml}<div class="actions"><button type="button" class="primary" data-go="Daily Wages">Add or manage records</button><button type="button" class="ghost" data-go="Reports">Back to reports</button></div>`;
}
