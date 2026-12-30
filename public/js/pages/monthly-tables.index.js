export function renderMonthlyTables({ data, esc, section, renderTableCardBody }) {
  return `<h2>Monthly Tables</h2>
    ${section('Create a monthly table', `<form id="monthlyTableForm"><div class="fields"><div><label>Table name</label><input name="name" required placeholder="e.g. Monthly Expenses"></div><div><label>Month</label><input name="month" type="month" required value="${new Date().toISOString().slice(0, 7)}"></div><div><label>Column names (comma separated)</label><input name="columns" required placeholder="Date, Category, Amount, Status"></div></div><div class="actions"><button class="primary">Create monthly table</button></div></form>`)}
    ${data.monthlyTables.map((t) => renderTableCardBody(t, 'monthly')).join('') || '<p class="muted">No monthly tables yet. Create your first table above.</p>'}`;
}
