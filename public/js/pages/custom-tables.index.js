export function renderCustomTables({ data, esc, section, renderTableCardBody }) {
  return `<h2>Custom Table Creator</h2>
    ${section('Create a table', `<form id="tableForm"><div class="fields"><div><label>Table name</label><input name="name" required placeholder="e.g. Monthly Expenses"></div><div><label>Column names (comma separated)</label><input name="columns" required placeholder="Date, Description, Amount, Status"></div></div><div class="actions"><button class="primary">Create table</button></div></form>`)}
    ${data.tables.map((t) => renderTableCardBody(t, 'custom')).join('') || '<p class="muted">Create your first custom table above.</p>'}`;
}
