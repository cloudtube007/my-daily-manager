export function renderWages({ data, esc, money, section }) {
  const total = data.wages.reduce((s, w) => s + Number(w.amount), 0);
  const categories = [
    'Spends',
    'Food',
    'Shopping',
    'Travel',
    'Groceries',
    'Bills & Recharge',
    'Rent',
    'Health',
    'Entertainment',
    'Other'
  ];

  return `<h2>Daily Wages &amp; Spends</h2>
    <div class="stat">Total recorded amount<strong class="green">${money(total)}</strong></div>
    ${section('Add record', `<form id="wageForm"><div class="fields">
      <div><label>Date</label><input name="date" type="date" required value="${new Date().toISOString().slice(0, 10)}"></div>
      <div><label>Session</label><select name="session"><option>Morning</option><option>Afternoon</option><option>Evening</option><option>Night</option><option>Other</option></select></div>
      <div><label>Category</label><select name="category" required>${categories.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
      <div><label>Details (optional)</label><input name="work" placeholder="e.g. Tea, Auto, Shirt"></div>
      <div><label>Amount (₹)</label><input name="amount" type="number" min="0" step="0.01" required></div>
      <div><label>Payment status</label><select name="status"><option>Received</option><option>Paid</option><option>Pending</option></select></div>
    </div><div class="actions"><button class="primary">Add record</button></div></form>`)}
    ${section('Records', data.wages.length ? `<div class="tablewrap"><table><tr><th>Date</th><th>Session</th><th>Category</th><th>Details</th><th>Amount</th><th>Status</th><th class="action-col">Action</th></tr>${data.wages.map((w) => `<tr><td>${esc(w.date)}</td><td>${esc(w.session)}</td><td><span class="cat-pill">${esc(w.category || 'Spends')}</span></td><td>${esc(w.work || '-')}</td><td>${money(w.amount)}</td><td>${esc(w.status)}</td><td class="action-cell"><div class="row-actions"><button type="button" class="edit-btn" data-edit-wage="${w.id}">Edit</button><button type="button" class="danger" data-del-wage="${w.id}">Delete</button></div></td></tr>`).join('')}</table></div>` : '<p class="muted">No records added yet.</p>')}`;
}
