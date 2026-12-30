export function renderReminders({ data, esc, section }) {
  const beforeLabel = (m) => {
    const n = Number(m) || 0;
    if (n <= 0) return 'At exact time';
    if (n === 60) return '1 hour before';
    return `${n} min before`;
  };
  return `<h2>Reminders</h2>${section('Add reminder', `<form id="remForm"><div class="fields">
    <div><label>Reminder</label><input name="title" required placeholder="What should you remember?"></div>
    <div><label>Date</label><input name="date" type="date" required value="${new Date().toISOString().slice(0, 10)}"></div>
    <div><label>Time</label><input name="time" type="time" value="09:00" required></div>
    <div><label>Remind me before</label><select name="beforeMinutes"><option value="0">At exact time</option><option value="5" selected>5 minutes before</option><option value="10">10 minutes before</option><option value="15">15 minutes before</option><option value="30">30 minutes before</option><option value="60">1 hour before</option></select></div>
    <div><label>Repeat</label><select name="repeat"><option>Does not repeat</option><option>Daily</option><option>Weekly</option><option>Monthly</option></select></div>
  </div><div class="actions"><button class="primary">Save reminder</button></div></form><p class="muted">You will receive both the early alert (if selected) and the final reminder alert on your phone.</p>`)}${section('Saved reminders', data.reminders.length ? data.reminders.map((r) => `<div class="item"><div class="grow"><b>${esc(r.title)}</b><small> ${esc(r.date)} · ${esc(r.time)} · ${esc(beforeLabel(r.beforeMinutes))} · ${esc(r.repeat)}</small></div><button class="danger" data-del-rem="${r.id}">Delete</button></div>`).join('') : '<p class="muted">No reminders yet.</p>')}`;
}
