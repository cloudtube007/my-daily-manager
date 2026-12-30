export function renderGeneral({ data, currentUser, section }) {
  const defaultTab = localStorage.getItem('mdm_default_tab') || 'Home';
  const currentTheme = localStorage.getItem('myro_theme') || 'light';
  const mainTabs = ['Home', 'Savings', 'To-do', 'Notes', 'Daily Wages', 'Reminders', 'Monthly Tables', 'Custom Tables', 'Reports'];
  return `<h2>General Settings</h2>
    ${section('App Theme', `
      <div style="margin-bottom:6px">
        <label>Choose Theme</label>
        <div class="theme-picker" role="group" aria-label="App Theme">
          <button type="button" class="theme-opt ${currentTheme === 'light' ? 'active' : ''}" data-set-theme="light">☀️ Light</button>
          <button type="button" class="theme-opt ${currentTheme === 'dark' ? 'active' : ''}" data-set-theme="dark">🌙 Dark</button>
          <button type="button" class="theme-opt ${currentTheme === 'system' ? 'active' : ''}" data-set-theme="system">📱 System</button>
        </div>
        <p class="hint">Changes the look of MYRO immediately across all screens.</p>
      </div>
    `)}
    ${section('App Preferences', `
      <div style="margin-bottom:12px">
        <label>Default Opening Screen</label>
        <select id="defaultTabSelect">
          ${mainTabs.map((t) => `<option value="${t}" ${defaultTab === t ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
        <p class="hint">Choose which screen MYRO opens on when you launch the app.</p>
      </div>
      <div class="actions">
        <button type="button" class="ghost" id="resetNotifBtn">Restore Cleared Notifications</button>
      </div>
    `)}
    ${section('Phone Notifications (All Categories)', `
      <p class="muted" style="margin:0 0 10px;font-size:13px">
        Allow MYRO to send alerts to your phone notification bar for Savings (daily from tomorrow), To-do due dates, Reminders, and Daily Wages.
      </p>
      <div class="sec-toggle-list" style="margin-bottom:10px">
        <div class="sec-toggle-row">
          <div class="sec-toggle-info">
            <strong>🐷 Daily Savings Reminder</strong>
            <small class="muted">Notifies you every day starting tomorrow once you begin the 365-Days challenge</small>
          </div>
          <label class="switch">
            <input type="checkbox" id="notifSavingsToggle" ${localStorage.getItem('myro_notif_savings') !== 'false' ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>
        <div class="sec-toggle-row">
          <div class="sec-toggle-info">
            <strong>✅ To-do Due Alerts</strong>
            <small class="muted">Notifies you on your phone when a scheduled task is due</small>
          </div>
          <label class="switch">
            <input type="checkbox" id="notifTodoToggle" ${localStorage.getItem('myro_notif_todo') !== 'false' ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>
        <div class="sec-toggle-row">
          <div class="sec-toggle-info">
            <strong>💵 Daily Wages / Spends Reminder</strong>
            <small class="muted">Daily evening reminder (8:00 PM) to log your daily spends</small>
          </div>
          <label class="switch">
            <input type="checkbox" id="notifWagesToggle" ${localStorage.getItem('myro_notif_wages') === 'true' ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>
      </div>
      <div style="margin-bottom:10px">
        <label>Daily Savings Reminder Time</label>
        <input type="time" id="savingsNotifTimeInput" value="${localStorage.getItem('myro_savings_notif_time') || '09:00'}">
      </div>
      <div class="actions">
        <button type="button" class="primary" id="allowAllNotifBtn">🔔 Allow Phone Notifications</button>
      </div>
    `)}
    ${section('Data & Backup', `
      <p class="muted" style="margin:0 0 10px;font-size:13px">
        ${currentUser ? 'Cloud Sync is active. You can also export an offline JSON backup anytime.' : 'You are in Guest Mode (stored on this device). Export a backup to keep your data safe.'}
      </p>
      <div class="actions">
        <button type="button" class="primary" id="backup">Export Backup (JSON)</button>
        <button type="button" class="ghost" id="restoreBtn">Restore Backup</button>
        <input id="restoreFile" type="file" accept="application/json" class="hidden">
      </div>
    `)}`;
}

export function renderSecurityPrivacy({ currentUser, section }) {
  const appLockOn = localStorage.getItem('myro_app_lock') === 'true';
  const lockType = localStorage.getItem('myro_lock_type') || 'phone';
  const lockTypeLabel = lockType === 'custom' ? 'Custom PIN' : 'Phone Fingerprint / PIN';
  const bioSavingsRaw = localStorage.getItem('myro_savings_lock');
  const savingsLockOn = bioSavingsRaw === null ? Boolean(currentUser) : bioSavingsRaw === 'true';
  const pinKey = 'mdm_savings_pin_' + (currentUser?.uid || 'guest');
  const hasPin = Boolean(localStorage.getItem(pinKey));

  return `<h2>Security &amp; Privacy</h2>
    ${section('App Lock & Biometrics', `
      <div class="sec-toggle-list">
        <div class="sec-toggle-row">
          <div class="sec-toggle-info">
            <strong>🔐 App Lock</strong>
            <small class="muted">${appLockOn ? 'Active: ' + lockTypeLabel : 'Choose Custom PIN or Phone Fingerprint / Password'}</small>
          </div>
          <label class="switch">
            <input type="checkbox" id="appLockToggle" ${appLockOn ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>
        <div class="sec-toggle-row">
          <div class="sec-toggle-info">
            <strong>👆 Fingerprint / PIN for Savings</strong>
            <small class="muted">Ask for Fingerprint / PIN when marking or unmarking 365-Days savings</small>
          </div>
          <label class="switch">
            <input type="checkbox" id="savingsLockToggle" ${savingsLockOn ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>
      </div>
      <div class="actions" style="margin-top:12px">
        ${currentUser
          ? `<button type="button" class="primary" id="openProfileFromSecBtn">Manage Account</button>`
          : '<button type="button" class="primary" id="inlineSignIn">Sign In / Login</button>'}
        ${appLockOn ? '<button type="button" class="ghost" id="changeLockMethodBtn">Change Lock Method</button>' : ''}
        ${hasPin ? '<button type="button" class="ghost" id="resetSavingsPinBtn">Reset Custom PIN</button>' : ''}
      </div>
    `)}
    ${section('Privacy & Account Control', `
      <p class="muted" style="margin:0 0 10px;font-size:13px">
        Your records stay on your device in Guest Mode, or sync privately to your Firebase account when signed in.
      </p>
      <div class="actions">
        <a href="./privacy.html" class="ghost" style="text-decoration:none;display:inline-flex;align-items:center;padding:10px 14px;border-radius:10px;font-weight:600;border:1px solid var(--line);color:var(--ink)">Privacy Policy</a>
        <a href="./delete-account.html" class="danger" style="text-decoration:none;display:inline-flex;align-items:center;padding:10px 14px;border-radius:10px;font-weight:600">Delete Account</a>
      </div>
    `)}
    ${section('Changes &amp; Contact', `
      <p class="muted" style="margin:0 0 6px;font-size:13px"><strong>Venkat and Venkatesh</strong></p>
      <p class="muted" style="margin:0 0 12px;font-size:13px">Email: <span id="contactEmailDisplay">Add your email in app.js</span></p>
      <form id="suggestionForm">
        <label>Suggestion Box</label>
        <input name="suggestion" id="suggestionInput" type="text" required placeholder="Write your suggestion and press Enter...">
        <p class="hint">Press Enter or tap Send to deliver your suggestion directly to our inbox.</p>
        <div class="actions">
          <button type="submit" class="primary" id="sendSuggestionBtn">Send Suggestion</button>
        </div>
      </form>
    `)}`;
}

export function renderHelpSupport({ section }) {
  return `<h2>Help &amp; Support</h2>
    ${section('Quick Guide', `
      <div class="help-list">
        <div class="help-item">
          <strong>🐷 365-Days Savings Challenge</strong>
          <p class="muted">Tap any number from 1 to 365 when you save that amount. Complete all 365 numbers to save ₹66,795 and unlock the Money Achiever celebration.</p>
        </div>
        <div class="help-item">
          <strong>📤 Export &amp; Share Reports</strong>
          <p class="muted">Open the <b>Reports</b> section to export or share any single category or multiple categories in PDF, Word, Excel, Image, or Text format.</p>
        </div>
        <div class="help-item">
          <strong>☁️ Offline &amp; Cloud Sync</strong>
          <p class="muted">MYRO works 100% offline. Sign in from the ☰ menu anytime to automatically sync across your Android phone and Web browser.</p>
        </div>
        <div class="help-item">
          <strong>⬅️ Android Back Button</strong>
          <p class="muted">Pressing Back from any category returns to Home. Double-press Back on Home to exit MYRO.</p>
        </div>
      </div>
    `)}
    ${section('Need More Help?', `
      <p class="muted" style="margin:0 0 10px;font-size:13px">
        If you run into any issue or want to suggest a feature, export a JSON backup first and reach out via our support page.
      </p>
      <div class="actions">
        <a href="./privacy.html" class="ghost" style="text-decoration:none;display:inline-flex;align-items:center;padding:10px 14px;border-radius:10px;font-weight:600;border:1px solid var(--line);color:var(--ink)">Privacy &amp; Support Info</a>
      </div>
    `)}`;
}

export function renderAbout({ section }) {
  return `<h2>About MYRO</h2>
    <div class="panel about-hero">
      <img src="./icon-192.png" class="about-logo" alt="MYRO">
      <h3 class="about-title">MYRO</h3>
      <p class="about-tagline">Make Your Money Grow</p>
      <span class="badge">Version 1.0.0</span>
    </div>
    ${section('What MYRO Does', `
      <p class="muted" style="margin:0 0 10px;font-size:13px">
        MYRO is your personal offline &amp; cloud organizer built to help you grow your savings, track daily wages &amp; spends, manage tasks, notes, reminders, and custom tables—all in one lightweight app.
      </p>
      <div class="actions">
        <a href="./privacy.html" class="ghost" style="text-decoration:none;display:inline-flex;align-items:center;padding:10px 14px;border-radius:10px;font-weight:600;border:1px solid var(--line);color:var(--ink)">Privacy Policy</a>
      </div>
    `)}`;
}
