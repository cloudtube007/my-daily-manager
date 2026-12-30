export function renderSavings({ data, currentUser, money, section }) {
  const total = data.savings.reduce((s, n) => s + Number(n), 0);
  const doneSet = new Set(data.savings);
  const gridHtml = Array.from({ length: 365 }, (_, i) => i + 1)
    .map((n) => {
      const done = doneSet.has(n);
      return `<button type="button" class="num ${done ? 'done' : ''}" data-save="${n}" aria-pressed="${done ? 'true' : 'false'}">${n}</button>`;
    })
    .join('');

  const lockNote = currentUser
    ? 'Tap any number to mark or unmark saved. Fingerprint / PIN or Password verification is required.'
    : 'Tap a number when you put that amount into your piggy bank. Tap again to undo.';

  return `<h2>365-Days Piggy Bank Challenge</h2>${section('Your savings', `<div class="grid"><div class="stat">Total saved<strong class="green" id="savingsTotalVal">${money(total)}</strong></div><div class="stat">Numbers completed<strong id="savingsCountVal">${data.savings.length}/365</strong></div><div class="stat">Challenge target<strong>₹66,795</strong></div></div><div class="actions" style="justify-content:space-between;align-items:center;margin:10px 0 12px"><p class="muted" style="margin:0;font-size:13px">${lockNote}</p><button type="button" class="danger" id="clearSavingsBtn" ${data.savings.length ? '' : 'disabled style="opacity:.5;cursor:not-allowed"'}>Clear Task</button></div><div class="savings" id="savingsGrid">${gridHtml}</div>`)}`;
}
