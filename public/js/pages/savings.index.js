export function renderSavings({ data, money, section }) {
  const total = data.savings.reduce((s, n) => s + Number(n), 0);
  const doneSet = new Set(data.savings);
  const gridHtml = Array.from({ length: 365 }, (_, i) => i + 1)
    .map((n) => {
      const done = doneSet.has(n);
      return `<button type="button" class="num ${done ? 'done' : ''}" data-save="${n}" aria-pressed="${done ? 'true' : 'false'}">${n}</button>`;
    })
    .join('');

  return `<h2>365-Day Piggy Bank Challenge</h2>${section('Your savings', `<div class="grid"><div class="stat">Total saved<strong class="green" id="savingsTotalVal">${money(total)}</strong></div><div class="stat">Numbers completed<strong id="savingsCountVal">${data.savings.length}/365</strong></div><div class="stat">Challenge target<strong>₹66,795</strong></div></div><div class="actions" style="justify-content:space-between;align-items:center;margin:12px 0"><p class="muted" style="margin:0">Tap a number when you put that amount into your piggy bank. Tap again to undo.</p><button type="button" class="danger" id="clearSavingsBtn" ${data.savings.length ? '' : 'disabled style="opacity:.5;cursor:not-allowed"'}>Clear Task</button></div><div class="savings" id="savingsGrid">${gridHtml}</div>`)}`;
}
