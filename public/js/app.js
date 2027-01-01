import { renderHome } from './pages/home.index.js';
import { renderSavings } from './pages/savings.index.js';
import { renderTodo } from './pages/todo.index.js';
import { renderNotes } from './pages/notes.index.js';
import { renderWages } from './pages/wages.index.js';
import { renderReminders } from './pages/reminders.index.js';
import { renderMonthlyTables } from './pages/monthly-tables.index.js';
import { renderCustomTables } from './pages/custom-tables.index.js';
import { renderReports } from './pages/reports.index.js';
import { renderGeneral, renderSecurityPrivacy, renderHelpSupport, renderAbout } from './pages/settings.index.js';

// =========================================================================
// 1. FIREBASE CONFIGURATION
// Replace the placeholder values below with your Firebase Web App config
// from Firebase Console -> Project Settings -> Your apps -> Web app.
// Until you add your keys, the app runs 100% offline in Guest Mode.
// =========================================================================
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDBIsHmxu0azHp0GKwckGnYO84G8u0mkL8",
  authDomain: "my-daily-manager-5e1c3.firebaseapp.com",
  projectId: "my-daily-manager-5e1c3",
  storageBucket: "my-daily-manager-5e1c3.firebasestorage.app",
  messagingSenderId: "534968498530",
  appId: "1:534968498530:web:447169f7284e2493f0143b"
};

const isFirebaseConfigured = !FIREBASE_CONFIG.apiKey.startsWith('PASTE_');

// Firebase SDK imports (loaded from CDN; cached by browser)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  FacebookAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

// =========================================================================
// 2. PWA SERVICE WORKER & INSTALL PROMPT
// =========================================================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const registration =
        await navigator.serviceWorker.register('/sw.js', {
          scope: '/'
        });

      console.log(
        'Service Worker registered successfully:',
        registration.scope
      );
    } catch (error) {
      console.error('Service Worker registration failed:', error);
    }
  });
}

let deferredPrompt = null;
const installBtn = document.getElementById('installBtn');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.classList.remove('hidden');
});
installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.classList.add('hidden');
});

// =========================================================================
// 3. APP STATE & LOCAL STORAGE
// =========================================================================
const KEY = 'myDailyManager_v2';
const LEGACY_KEY = 'myDailyManager_v1';
const LAST_UID_KEY = 'myDailyManager_lastUid';
const MOBILE_DOMAIN = 'mobile.mydailymanager.app';

const emptyProfile = () => ({ name: '', dob: '', gender: '', photo: '', mobile: '' });

const defaults = () => ({
  savings: [],
  tasks: [],
  notes: [],
  wages: [],
  reminders: [],
  tables: [],
  monthlyTables: [],
  profile: emptyProfile(),
  updatedAt: 0
});

function sanitizeProfile(p) {
  const src = p && typeof p === 'object' ? p : {};
  return {
    title: typeof src.title === 'string' ? src.title : '',
    name: typeof src.name === 'string' ? src.name : '',
    age: src.age !== undefined && src.age !== null ? String(src.age).trim() : '',
    dob: typeof src.dob === 'string' ? src.dob : '',
    gender: typeof src.gender === 'string' ? src.gender : '',
    photo: typeof src.photo === 'string' ? src.photo : '',
    mobile: typeof src.mobile === 'string' ? src.mobile : ''
  };
}

function unwrapTables(arr) {
  return (Array.isArray(arr) ? arr : []).map((t) => ({
    ...t,
    columns: Array.isArray(t?.columns) ? t.columns.map((c) => String(c ?? '')) : [],
    rows: (Array.isArray(t?.rows) ? t.rows : []).map((r) =>
      Array.isArray(r)
        ? r.map((v) => String(v ?? ''))
        : (r && Array.isArray(r.cells) ? r.cells.map((v) => String(v ?? '')) : [])
    )
  }));
}

function wrapTablesForFirestore(arr) {
  return unwrapTables(arr).map((t) => ({
    ...t,
    rows: t.rows.map((cells) => ({ cells }))
  }));
}

function toFirestoreData(src) {
  return {
    savings: Array.isArray(src.savings) ? src.savings.map(Number).filter(Number.isFinite) : [],
    tasks: Array.isArray(src.tasks) ? src.tasks : [],
    notes: Array.isArray(src.notes) ? src.notes : [],
    wages: Array.isArray(src.wages) ? src.wages : [],
    reminders: Array.isArray(src.reminders) ? src.reminders : [],
    tables: wrapTablesForFirestore(src.tables),
    monthlyTables: wrapTablesForFirestore(src.monthlyTables),
    profile: sanitizeProfile(src.profile),
    updatedAt: Number(src.updatedAt || 0)
  };
}

function fromFirestoreData(remote) {
  const src = remote && typeof remote === 'object' ? remote : {};
  return {
    ...defaults(),
    savings: Array.isArray(src.savings) ? src.savings : [],
    tasks: Array.isArray(src.tasks) ? src.tasks : [],
    notes: Array.isArray(src.notes) ? src.notes : [],
    wages: Array.isArray(src.wages) ? src.wages : [],
    reminders: Array.isArray(src.reminders) ? src.reminders : [],
    tables: unwrapTables(src.tables),
    monthlyTables: unwrapTables(src.monthlyTables),
    profile: sanitizeProfile(src.profile),
    updatedAt: Number(src.updatedAt || 0)
  };
}

function loadLocalData() {
  try {
    const raw = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw);
    return fromFirestoreData(parsed);
  } catch (e) {
    return defaults();
  }
}

let data = loadLocalData();
const MAIN_PAGES = ['Home', 'Savings', 'To-do', 'Notes', 'Daily Wages', 'Reminders', 'Monthly Tables', 'Custom Tables', 'Reports'];
const SETTINGS_PAGES = ['General', 'Security & Privacy', 'Help & Support', 'About'];
const VALID_PAGES = [...MAIN_PAGES, ...SETTINGS_PAGES];
function pageToSlug(p) { return String(p || 'Home').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function slugToPage(slug) {
  const clean = String(slug || '').replace(/^#\/?/, '').toLowerCase();
  return VALID_PAGES.find((p) => pageToSlug(p) === clean) || null;
}
function getInitialPage() {
  const fromHash = slugToPage(window.location.hash);
  if (fromHash) return fromHash;
  try {
    const saved = sessionStorage.getItem('mdm_active_page');
    if (saved && VALID_PAGES.includes(saved)) return saved;
    const def = localStorage.getItem('mdm_default_tab');
    if (def && MAIN_PAGES.includes(def)) return def;
  } catch (e) {}
  return 'Home';
}
function persistPageRoute(p) {
  try { sessionStorage.setItem('mdm_active_page', p); } catch (e) {}
  const targetHash = '#/' + pageToSlug(p);
  if (window.location.hash !== targetHash) {
    try { history.replaceState(null, '', targetHash); } catch (e) { window.location.hash = targetHash; }
  }
}
let page = getInitialPage();
window.addEventListener('hashchange', () => {
  const hp = slugToPage(window.location.hash);
  if (hp && hp !== page) { page = hp; render(); }
});
let currentUser = null;
let unsubscribeCloud = null;
let auth = null;
let db = null;
let isApplyingRemote = false;
let firebaseInitError = '';
let pendingPhoto = null; // null = unchanged, '' = removed, string = new data URL
let activeAuthTab = 'mobile';
let justCreatedAccount = false;
let cloudSyncTimer = null;
let pendingCloudSyncUid = '';
let lastHeaderBtnKey = '';
let tableEditDraft = null; // { kind: 'custom'|'monthly', id, cols: [{ origIndex, label }] }
let rowEditState = null;   // { kind: 'custom'|'monthly', id, rowIndex }
let wageEditId = null;     // id of wage session being edited

const $ = (s) => document.querySelector(s);
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function isMobileSyntheticEmail(email) {
  return typeof email === 'string' && email.endsWith('@' + MOBILE_DOMAIN) && email.startsWith('m_');
}

function extractMobileFromEmail(email) {
  if (!isMobileSyntheticEmail(email)) return '';
  const digits = email.slice(2, email.indexOf('@'));
  return digits ? '+' + digits : '';
}

function normalizeMobile(raw, countryCode) {
  const trimmed = String(raw || '').trim();
  const digitsOnly = trimmed.replace(/\D/g, '');
  const ccDigits = String(countryCode || '+91').replace(/\D/g, '');
  if (!digitsOnly) return '';
  let full = '';
  if (trimmed.startsWith('+')) {
    full = digitsOnly;
  } else {
    const noLeadingZero = (digitsOnly.length === 11 && digitsOnly.startsWith('0')) ? digitsOnly.slice(1) : digitsOnly;
    if (noLeadingZero.length === 10 && ccDigits) {
      full = ccDigits + noLeadingZero;
    } else {
      full = noLeadingZero;
    }
  }
  if (full.length < 10 || full.length > 15) return '';
  return full;
}

function formatMobileDisplay(mob) {
  const digits = String(mob || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) {
    return '+91 ' + digits.slice(2, 7) + ' ' + digits.slice(7);
  }
  return '+' + digits;
}

function getAccountMeta(user) {
  if (!user) return { method: 'GUEST', identifier: '', isMobile: false };
  if (isMobileSyntheticEmail(user.email)) {
    const formatted = formatMobileDisplay(data.profile?.mobile || extractMobileFromEmail(user.email));
    return { method: 'MOBILE', identifier: formatted, isMobile: true };
  }
  const hasGoogle = Array.isArray(user.providerData) && user.providerData.some((p) => p.providerId === 'google.com');
  const hasFacebook = Array.isArray(user.providerData) && user.providerData.some((p) => p.providerId === 'facebook.com');
  return {
    method: hasGoogle ? 'GOOGLE' : (hasFacebook ? 'FACEBOOK' : 'EMAIL'),
    identifier: user.email || user.displayName || 'Signed-in user',
    isMobile: false
  };
}

function getInitials(name, fallback) {
  const src = String(name || fallback || 'U').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  const clean = src.replace(/[^a-zA-Z0-9]/g, '');
  return (clean.slice(0, 2) || 'U').toUpperCase();
}

function calcAge(dobStr) {
  if (!dobStr) return '';
  const d = new Date(dobStr + 'T00:00:00');
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return (age >= 0 && age < 130) ? `(${age} yrs)` : '';
}

function getEffectiveAvatarUrl(user, overridePhoto) {
  if (overridePhoto !== null && overridePhoto !== undefined) {
    return overridePhoto || '';
  }
  if (data.profile && data.profile.photo) return data.profile.photo;
  if (user && user.photoURL) return user.photoURL;
  return '';
}

function fillAvatarEl(el, user, overridePhoto) {
  const url = getEffectiveAvatarUrl(user, overridePhoto);
  const meta = getAccountMeta(user);
  const initials = getInitials(data.profile?.name || user?.displayName, meta.identifier);
  el.textContent = initials;
  if (url) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = 'Profile photo';
    img.onerror = () => { el.textContent = initials; };
    el.innerHTML = '';
    el.appendChild(img);
  }
}

function updateStatusUI() {
  const badge = $('#syncBadge');
  const avEl = document.getElementById('drawerAvatar');
  const nameEl = document.getElementById('drawerProfileName');
  const subEl = document.getElementById('drawerProfileSub');
  const verEl = document.getElementById('drawerVerifiedBadge');
  const online = navigator.onLine;

  if (currentUser) {
    const meta = getAccountMeta(currentUser);
    const fullName = [data.profile?.title, data.profile?.name].filter(Boolean).join(' ').trim() || currentUser.displayName || 'My Account';
    const subText = meta.identifier || 'Signed in';
    const avatarUrl = getEffectiveAvatarUrl(currentUser, null);
    const btnKey = `${currentUser.uid}|${fullName}|${subText}|${avatarUrl.length}:${avatarUrl.slice(0, 32)}:${avatarUrl.slice(-16)}`;
    if (btnKey !== lastHeaderBtnKey) {
      lastHeaderBtnKey = btnKey;
      if (avEl) fillAvatarEl(avEl, currentUser, null);
      if (nameEl) nameEl.textContent = fullName;
      if (subEl) subEl.textContent = subText;
      if (verEl) verEl.classList.remove('hidden');
    }

    if (badge) {
      if (online) {
        badge.className = 'dp-status online';
        badge.textContent = '● Cloud Sync On';
      } else {
        badge.className = 'dp-status offline';
        badge.textContent = '● Offline · Will Sync';
      }
    }
  } else {
    if (lastHeaderBtnKey !== '__GUEST__') {
      lastHeaderBtnKey = '__GUEST__';
      if (avEl) avEl.innerHTML = '👤';
      if (nameEl) nameEl.textContent = 'Sign In / Login';
      if (subEl) subEl.textContent = 'Tap to sync across devices';
      if (verEl) verEl.classList.add('hidden');
    }
    if (badge) {
      badge.className = online ? 'dp-status guest' : 'dp-status offline';
      badge.textContent = online ? '● Guest · Device Only' : '● Offline · Guest Mode';
    }
  }
}

window.addEventListener('offline', updateStatusUI);

// =========================================================================
// 4. FIREBASE INITIALIZATION & REAL-TIME OFFLINE/ONLINE SYNC
// =========================================================================
if (isFirebaseConfigured) {
  try {
    const app = initializeApp(FIREBASE_CONFIG);
    auth = getAuth(app);
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
    });

    // Handle redirect sign-in results (e.g. mobile Facebook login)
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          closeAuthModal();
          showToast('Signed in successfully.');
        }
      })
      .catch((err) => {
        openAuthModal();
        showAuthError(friendlyAuthError(err, false));
      });

    onAuthStateChanged(auth, async (user) => {
      currentUser = user;
      pendingPhoto = null;
      if (unsubscribeCloud) {
        unsubscribeCloud();
        unsubscribeCloud = null;
      }

      if (user) {
        const uid = user.uid;
        const prevUid = localStorage.getItem(LAST_UID_KEY) || '';
        const switchedAccount = Boolean(prevUid && prevUid !== uid);
        const userDocRef = doc(db, 'users', uid, 'appData', 'manager');

        try {
          const snap = await getDoc(userDocRef);
          if (!currentUser || currentUser.uid !== uid) return;

          if (snap.exists()) {
            const remote = fromFirestoreData(snap.data());
            // Always load cloud data when switching accounts or when cloud is newer
            if (prevUid !== uid || (remote.updatedAt || 0) > (data.updatedAt || 0)) {
              data = remote;
              localStorage.setItem(KEY, JSON.stringify(data));
            } else if (prevUid === uid && (data.updatedAt || 0) > (remote.updatedAt || 0)) {
              // Local device has newer unsynced changes (e.g. closed right after tapping) — push them up
              pushDataToCloud(uid);
            }
          } else {
            // New cloud account: keep guest data only if no previous signed-in account was stored here
            if (switchedAccount) {
              data = defaults();
            }
            data.profile = sanitizeProfile(data.profile);
            if (isMobileSyntheticEmail(user.email) && !data.profile.mobile) {
              data.profile.mobile = extractMobileFromEmail(user.email);
            } else if (!data.profile.name && user.displayName) {
              data.profile.name = user.displayName;
            }
            data.updatedAt = Math.max(Date.now(), (data.updatedAt || 0) + 1);
            localStorage.setItem(KEY, JSON.stringify(data));
            await setDoc(userDocRef, toFirestoreData(data));
          }
        } catch (err) {
          console.warn('Cloud startup sync notice:', err);
          // Offline startup: keep cached local state if same account, otherwise wait for sync
          if (switchedAccount) {
            data = defaults();
          }
        }

        if (!currentUser || currentUser.uid !== uid) return;
        localStorage.setItem(LAST_UID_KEY, uid);

        // Fill default display info if blank
        if (isMobileSyntheticEmail(user.email) && !data.profile.mobile) {
          data.profile = sanitizeProfile({ ...data.profile, mobile: extractMobileFromEmail(user.email) });
        } else if (!data.profile.name && user.displayName) {
          data.profile = sanitizeProfile({ ...data.profile, name: user.displayName });
        }

        // Real-time listener (works offline from cache & syncs when online)
        unsubscribeCloud = onSnapshot(userDocRef, (snap) => {
          if (!snap.exists() || !currentUser || currentUser.uid !== uid) return;
          const remote = fromFirestoreData(snap.data());
          const remoteTs = remote.updatedAt || 0;
          const localTs = data.updatedAt || 0;
          // Skip echoes of our own pending writes and equal/older snapshots to prevent double-render lag
          if (snap.metadata && snap.metadata.hasPendingWrites && remoteTs <= localTs) return;
          if (remoteTs <= localTs) return;

          if (cloudSyncTimer) {
            clearTimeout(cloudSyncTimer);
            cloudSyncTimer = null;
            pendingCloudSyncUid = '';
          }
          isApplyingRemote = true;
          data = remote;
          localStorage.setItem(KEY, JSON.stringify(data));
          updateStatusUI();
          if (!$('#authModal').classList.contains('hidden')) {
            updateAuthModalUI();
          }
          if (page === 'Savings' && $('#savingsGrid')) {
            syncSavingsDOM();
          } else {
            render();
          }
          isApplyingRemote = false;
        }, (err) => {
          console.warn('Cloud listener notice:', err);
        });
      } else {
        if (cloudSyncTimer) {
          clearTimeout(cloudSyncTimer);
          cloudSyncTimer = null;
          pendingCloudSyncUid = '';
        }
      }

      updateStatusUI();
      updateAuthModalUI();
      if (user && justCreatedAccount) {
        justCreatedAccount = false;
        showAuthOk('Account created! Add your Name, DOB, Gender, and Photo below (optional).');
      }
      render();
    });
  } catch (err) {
    firebaseInitError = err.message || String(err);
    console.error('Firebase init failed:', err);
  }
}

function pushDataToCloud(uid) {
  if (!db || !uid || isApplyingRemote) return;
  try {
    const userDocRef = doc(db, 'users', uid, 'appData', 'manager');
    const payload = toFirestoreData(data);
    setDoc(userDocRef, payload).catch((err) => console.warn('Sync queued/error:', err));
  } catch (err) {
    // Never let a cloud serialization error interrupt the local UI
    console.warn('Cloud write skipped due to error:', err);
  }
}

function flushCloudSync() {
  if (!cloudSyncTimer) return;
  const uid = pendingCloudSyncUid;
  clearTimeout(cloudSyncTimer);
  cloudSyncTimer = null;
  pendingCloudSyncUid = '';
  if (uid && currentUser && currentUser.uid === uid) {
    pushDataToCloud(uid);
  }
}

window.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushCloudSync();
});
window.addEventListener('pagehide', flushCloudSync);
window.addEventListener('online', () => {
  updateStatusUI();
  flushCloudSync();
});

function save(opts) {
  const debounceMs = opts && Number(opts.debounceCloud) > 0 ? Number(opts.debounceCloud) : 0;
  data.updatedAt = Math.max(Date.now(), (data.updatedAt || 0) + 1);
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Local storage write error:', err);
  }

  if (currentUser && db && !isApplyingRemote) {
    const uid = currentUser.uid;
    if (debounceMs > 0) {
      if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
      pendingCloudSyncUid = uid;
      cloudSyncTimer = setTimeout(() => {
        cloudSyncTimer = null;
        if (currentUser && currentUser.uid === uid) {
          pendingCloudSyncUid = '';
          pushDataToCloud(uid);
        }
      }, debounceMs);
    } else {
      if (cloudSyncTimer) {
        clearTimeout(cloudSyncTimer);
        cloudSyncTimer = null;
        pendingCloudSyncUid = '';
      }
      pushDataToCloud(uid);
    }
  }
}

// =========================================================================
// 5. SIGN IN / LOGIN MODAL, MOBILE AUTH & PROFILE EDITOR
// =========================================================================
function showAuthError(msg) {
  const el = $('#authError');
  const okEl = $('#authOk');
  okEl.classList.add('hidden');
  okEl.textContent = '';
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

function showAuthOk(msg) {
  const el = $('#authOk');
  const errEl = $('#authError');
  errEl.classList.add('hidden');
  errEl.textContent = '';
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

function friendlyAuthError(err, isMobile) {
  const code = err?.code || '';
  if (code === 'auth/email-already-in-use') {
    return isMobile
      ? 'This mobile number is already registered. Tap Sign In instead.'
      : 'This email is already registered. Tap Sign In instead.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return isMobile ? 'Incorrect mobile number or password.' : 'Incorrect email or password.';
  }
  if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
  if (code === 'auth/invalid-email') return isMobile ? 'Please enter a valid mobile number.' : 'Please enter a valid email address.';
  if (code === 'auth/network-request-failed') return 'No internet connection. Try again when online, or continue offline in Guest Mode.';
  if (code === 'auth/popup-blocked') return 'Pop-up was blocked by your browser. Allow pop-ups for this site and try again.';
  if (code === 'auth/popup-closed-by-user') return 'Sign-in pop-up was closed before finishing.';
  if (code === 'auth/operation-not-allowed') return 'Email/Password sign-in is not enabled in Firebase Console.';
  return err?.message || 'Authentication failed.';
}

function setAuthTab(tab) {
  activeAuthTab = tab;
  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.authTab === tab);
  });
  $('#mobileAuthForm').classList.toggle('hidden', tab !== 'mobile');
  $('#emailAuthForm').classList.toggle('hidden', tab !== 'email');
  showAuthError('');
}

function updateProfileAgeHint() {
  const dobInput = $('#profileForm input[name="dob"]');
  const hint = $('#ageHint');
  if (dobInput && hint) hint.textContent = calcAge(dobInput.value);
}

function updateAuthModalUI() {
  const titleEl = $('#authModalTitle');
  const subEl = $('#authModalSub');
  if (currentUser) {
    titleEl.textContent = 'My Account & Profile';
    subEl.textContent = 'Your profile and data save offline first and sync automatically when online.';
    $('#signedOutView').classList.add('hidden');
    $('#signedInView').classList.remove('hidden');

    const meta = getAccountMeta(currentUser);
    $('#accountMethodBadge').textContent = meta.method + ' ACCOUNT';
    $('#userEmailLabel').textContent = meta.identifier;
    const heroNameEl = document.getElementById('profileHeroName');
    if (heroNameEl) {
      const fullDisplay = [data.profile?.title, data.profile?.name].filter(Boolean).join(' ').trim() || meta.identifier || 'User';
      heroNameEl.textContent = fullDisplay;
    }

    const pf = $('#profileForm');
    if (pf) {
      if (pf.elements.title) pf.elements.title.value = data.profile?.title || '';
      pf.elements.name.value = data.profile?.name || '';
      if (pf.elements.age) pf.elements.age.value = data.profile?.age || '';
      pf.elements.dob.value = data.profile?.dob || '';
      pf.elements.dob.max = new Date().toISOString().slice(0, 10);
      pf.elements.gender.value = data.profile?.gender || '';
      updateProfileAgeHint();
    }

    const preview = $('#profileAvatarPreview');
    if (preview) fillAvatarEl(preview, currentUser, pendingPhoto);
    const hasCustomPhoto = pendingPhoto !== null ? Boolean(pendingPhoto) : Boolean(data.profile?.photo);
    $('#removePhotoBtn').classList.toggle('hidden', !hasCustomPhoto);
  } else {
    titleEl.textContent = 'Sign In / Login';
    subEl.textContent = 'Use the app offline without an account, or sign in with Google, Mobile Number, or Email to sync across Android and Web.';
    $('#signedOutView').classList.remove('hidden');
    $('#signedInView').classList.add('hidden');
    setAuthTab(activeAuthTab);
  }
}

function openAuthModal(messageOk) {
  pendingPhoto = null;
  updateAuthModalUI();
  if (messageOk) showAuthOk(messageOk);
  else showAuthError('');
  $('#authModal').classList.remove('hidden');
}

function closeAuthModal() {
  pendingPhoto = null;
  $('#authModal').classList.add('hidden');
}

function checkFirebaseReady() {
  if (!isFirebaseConfigured) {
    showAuthError('Add your Firebase config keys in index.html first to enable cloud login. You can continue offline in Guest Mode.');
    return false;
  }
  if (!auth) {
    showAuthError('Firebase failed to initialize: ' + (firebaseInitError || 'check browser console (F12) for details.'));
    return false;
  }
  return true;
}

function resizeImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please choose a valid image file.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 200;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        // Center-crop square
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        if (dataUrl.length > 65000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        }
        if (dataUrl.length > 65000) {
          const small = document.createElement('canvas');
          small.width = 144;
          small.height = 144;
          const sctx = small.getContext('2d');
          sctx.fillStyle = '#ffffff';
          sctx.fillRect(0, 0, 144, 144);
          sctx.drawImage(img, sx, sy, side, side, 0, 0, 144, 144);
          dataUrl = small.toDataURL('image/jpeg', 0.55);
        }
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(new Error('Could not process that image.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image file.'));
    };
    img.src = url;
  });
}

$('#authBtn').addEventListener('click', () => openAuthModal());
$('#closeAuthModal').addEventListener('click', closeAuthModal);
$('#closeAuthModal2').addEventListener('click', closeAuthModal);
$('#authModal').addEventListener('click', (e) => {
  if (e.target.id === 'authModal') closeAuthModal();
});

document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
  btn.addEventListener('click', () => setAuthTab(btn.dataset.authTab));
});

document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const inp = btn.parentElement.querySelector('input');
    const showing = inp.type === 'text';
    inp.type = showing ? 'password' : 'text';
    btn.textContent = showing ? 'Show' : 'Hide';
  });
});

$('#googleSignInBtn').addEventListener('click', async () => {
  if (!checkFirebaseReady()) return;
  showAuthError('');
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    closeAuthModal();
  } catch (err) {
    showAuthError(friendlyAuthError(err, false));
  }
});

$('#facebookSignInBtn').addEventListener('click', async () => {
  if (!checkFirebaseReady()) return;
  showAuthError('');
  try {
    const provider = new FacebookAuthProvider();
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    provider.setCustomParameters({ display: isMobile ? 'touch' : 'page' });
    if (isMobile) {
      await signInWithRedirect(auth, provider);
      return;
    }
    await signInWithPopup(auth, provider);
    closeAuthModal();
  } catch (err) {
    showAuthError(friendlyAuthError(err, false));
  }
});

$('#mobileAuthForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!checkFirebaseReady()) return;
  showAuthError('');
  const fd = new FormData(e.target);
  const countryCode = fd.get('countryCode');
  const rawMobile = fd.get('mobile');
  const password = fd.get('password');
  const normalized = normalizeMobile(rawMobile, countryCode);
  if (!normalized) {
    showAuthError('Enter a valid mobile number (10 to 15 digits).');
    return;
  }
  const syntheticEmail = `m_${normalized}@${MOBILE_DOMAIN}`;

  try {
    if (authMode === 'signup') {
      const sp = readSignupProfileFields();
      if (!sp) return;
      justCreatedAccount = true;
      await createUserWithEmailAndPassword(auth, syntheticEmail, password);
      data.profile = sanitizeProfile({ ...data.profile, ...sp, mobile: normalized });
      save();
      e.target.reset();
    } else {
      justCreatedAccount = false;
      await signInWithEmailAndPassword(auth, syntheticEmail, password);
      e.target.reset();
      closeAuthModal();
    }
  } catch (err) {
    justCreatedAccount = false;
    showAuthError(friendlyAuthError(err, true));
  }
});

$('#emailAuthForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!checkFirebaseReady()) return;
  showAuthError('');
  const fd = new FormData(e.target);
  const email = fd.get('email').trim();
  const password = fd.get('password');

  try {
    if (authMode === 'signup') {
      const sp = readSignupProfileFields();
      if (!sp) return;
      justCreatedAccount = true;
      await createUserWithEmailAndPassword(auth, email, password);
      data.profile = sanitizeProfile({ ...data.profile, ...sp });
      save();
      e.target.reset();
    } else {
      justCreatedAccount = false;
      await signInWithEmailAndPassword(auth, email, password);
      e.target.reset();
      closeAuthModal();
    }
  } catch (err) {
    justCreatedAccount = false;
    showAuthError(friendlyAuthError(err, false));
  }
});

$('#pickPhotoBtn').addEventListener('click', () => $('#profilePhotoInput').click());

$('#profilePhotoInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const dataUrl = await resizeImageToDataUrl(file);
    pendingPhoto = dataUrl;
    fillAvatarEl($('#profileAvatarPreview'), currentUser, pendingPhoto);
    $('#removePhotoBtn').classList.remove('hidden');
    showAuthOk('Photo ready — tap Save Profile to keep it.');
  } catch (err) {
    showAuthError(err.message || 'Could not load that image.');
  }
});

$('#removePhotoBtn').addEventListener('click', () => {
  pendingPhoto = '';
  fillAvatarEl($('#profileAvatarPreview'), currentUser, pendingPhoto);
  $('#removePhotoBtn').classList.add('hidden');
  showAuthOk('Photo removed — tap Save Profile to confirm.');
});

$('#profileForm input[name="dob"]').addEventListener('change', updateProfileAgeHint);

let toastTimer = null;
function showToast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.remove('show'); }, 2600);
}

$('#profileForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const prev = sanitizeProfile(data.profile);
  const nextPhoto = pendingPhoto !== null ? pendingPhoto : prev.photo;
  data.profile = sanitizeProfile({
    ...prev,
    title: String(fd.get('title') || '').trim(),
    name: String(fd.get('name') || '').trim(),
    age: String(fd.get('age') || '').trim(),
    dob: String(fd.get('dob') || '').trim(),
    gender: String(fd.get('gender') || '').trim(),
    photo: nextPhoto
  });
  pendingPhoto = null;
  save();
  updateStatusUI();
  render();
  closeAuthModal();
  showToast(navigator.onLine ? 'Profile saved & synced!' : 'Profile saved offline · will sync');
});

$('#signOutBtn').addEventListener('click', async () => {
  flushCloudSync();
  if (auth) await signOut(auth);
  closeAuthModal();
});

$('#deleteAccountBtn').addEventListener('click', async () => {
  if (!currentUser || !auth) return;
  if (!navigator.onLine) {
    showAuthError('Connect to the internet first to permanently delete your account and cloud data.');
    return;
  }
  const ok = confirm('Permanently delete your MYRO account and ALL cloud-synced data? This cannot be undone. (Export a backup first if needed.)');
  if (!ok) return;

  const userObj = currentUser;
  const uid = userObj.uid;
  const lastSignInMs = userObj.metadata?.lastSignInTime ? Date.parse(userObj.metadata.lastSignInTime) : 0;
  // Require a recent sign-in (~4 min) before deleting cloud data so deleteUser does not hit auth/requires-recent-login after data removal
  if (lastSignInMs && (Date.now() - lastSignInMs > 4 * 60 * 1000)) {
    showAuthError('For security, please sign out, sign back in, and tap Delete Account again within a few minutes.');
    return;
  }

  const btn = $('#deleteAccountBtn');
  btn.disabled = true;
  btn.textContent = 'Deleting...';
  try {
    if (cloudSyncTimer) {
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer = null;
      pendingCloudSyncUid = '';
    }
    if (unsubscribeCloud) {
      unsubscribeCloud();
      unsubscribeCloud = null;
    }
    if (db) {
      await deleteDoc(doc(db, 'users', uid, 'appData', 'manager'));
    }
    await deleteUser(userObj);
    localStorage.removeItem(KEY);
    localStorage.removeItem(LEGACY_KEY);
    localStorage.removeItem(LAST_UID_KEY);
    data = defaults();
    currentUser = null;
    lastHeaderBtnKey = '';
    closeAuthModal();
    render();
    showToast('Account & data deleted.');
  } catch (err) {
    if (err?.code === 'auth/requires-recent-login') {
      showAuthError('For security, please sign out, sign back in, and try Delete Account again.');
    } else {
      showAuthError(err?.message || 'Could not delete account. Please try again or email support.');
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Delete Account';
  }
});

// =========================================================================
// 6. UI RENDERING (ALL ORIGINAL FEATURES PRESERVED)
// =========================================================================
const pageIcons = {
  'Home': '🏠',
  'Savings': '🐷',
  'To-do': '✅',
  'Notes': '📝',
  'Daily Wages': '💵',
  'Reminders': '<img src="./reminder-icon.png" class="rem-logo-sm" alt="">',
  'Monthly Tables': '📅',
  'Custom Tables': '📊',
  'Reports': '📈',
  'General': '⚙️',
  'Security & Privacy': '🔒',
  'Help & Support': '❓',
  'About': 'ℹ️'
};

function nav() {
  persistPageRoute(page);
  const renderTabBtn = (p) => `<button class="tab ${page === p ? 'active' : ''}" data-page="${p}"><span class="tab-ic">${pageIcons[p] || '•'}</span><span>${p}</span></button>`;
  $('#tabs').innerHTML =
    `<div class="drawer-section-label">MAIN</div>` +
    MAIN_PAGES.map(renderTabBtn).join('') +
    `<div class="drawer-section-label" style="margin-top:10px">SETTINGS</div>` +
    SETTINGS_PAGES.map(renderTabBtn).join('');

  const titleEl = document.getElementById('headerTitle');
  const subEl = document.getElementById('headerSub');
  if (titleEl && subEl) {
    if (page === 'Home') {
      titleEl.textContent = 'MYRO';
      subEl.textContent = 'Make Your Money Grow';
    } else {
      titleEl.innerHTML = `${pageIcons[page] || ''} <span>${esc(page)}</span>`;
      subEl.textContent = 'MYRO';
    }
  }
  if (typeof renderNotificationsPanel === 'function') renderNotificationsPanel();
}

const pageRenderers = {
  'Home': renderHome,
  'Savings': renderSavings,
  'To-do': renderTodo,
  'Notes': renderNotes,
  'Daily Wages': renderWages,
  'Reminders': renderReminders,
  'Monthly Tables': renderMonthlyTables,
  'Custom Tables': renderCustomTables,
  'Reports': renderReports,
  'General': renderGeneral,
  'Security & Privacy': renderSecurityPrivacy,
  'Help & Support': renderHelpSupport,
  'About': renderAbout,
};

function render() {
  nav();
  updateStatusUI();
  const a = $('#app');
  const section = (title, body) => `<div class="panel"><h2>${title}</h2>${body}</div>`;
  const renderPage = pageRenderers[page] || renderHome;
  a.innerHTML = renderPage({
    data,
    currentUser,
    getAccountMeta,
    esc,
    money,
    section,
    renderTableCardBody,
  });
}

function syncSavingsDOM() {
  const totalEl = $('#savingsTotalVal');
  const countEl = $('#savingsCountVal');
  const clearBtn = $('#clearSavingsBtn');
  const gridEl = $('#savingsGrid');
  if (!gridEl) return false;
  const total = data.savings.reduce((s, n) => s + Number(n), 0);
  if (totalEl) totalEl.textContent = money(total);
  if (countEl) countEl.textContent = `${data.savings.length}/365`;
  if (clearBtn) {
    clearBtn.disabled = data.savings.length === 0;
    clearBtn.style.opacity = data.savings.length ? '' : '.5';
    clearBtn.style.cursor = data.savings.length ? '' : 'not-allowed';
  }
  const doneSet = new Set(data.savings);
  gridEl.querySelectorAll('[data-save]').forEach((btn) => {
    const done = doneSet.has(+btn.dataset.save);
    btn.classList.toggle('done', done);
    btn.setAttribute('aria-pressed', done ? 'true' : 'false');
  });
  return true;
}

function getTableCollection(kind) {
  return kind === 'monthly' ? data.monthlyTables : data.tables;
}

function findTable(kind, id) {
  return getTableCollection(kind).find((x) => x.id == id);
}

function renderTableCardBody(t, kind) {
  const isMonthly = kind === 'monthly';
  const formAttr = isMonthly ? `data-monthly-row="${t.id}"` : `data-row-form="${t.id}"`;
  const delTableAttr = isMonthly ? `data-del-monthly="${t.id}"` : `data-del-table="${t.id}"`;
  const delRowAttr = isMonthly ? 'data-del-monthly-row' : 'data-del-row';
  const titleText = isMonthly ? `${esc(t.name)} · ${esc(t.month)}` : esc(t.name);

  const formCard = `<div class="panel">
    <div class="table-card-head">
      <div>
        <h2 style="margin:0">${titleText}</h2>
        <p class="muted" style="margin:4px 0 0;font-size:12px">Columns: ${t.columns.map(esc).join(' · ')}</p>
      </div>
      <div class="row-actions">
        <button type="button" class="edit-btn" data-edit-table="${kind}:${t.id}">Edit Table</button>
        <button type="button" class="danger" ${delTableAttr}>Delete</button>
      </div>
    </div>
    <form ${formAttr} style="margin-top:12px">
      <div class="fields">${t.columns.map((c, i) => `<div><label>${esc(c)}</label><input name="c${i}" placeholder="${esc(c)}"></div>`).join('')}</div>
      <div class="actions"><button class="primary">Add record</button></div>
    </form>
  </div>`;

  const tableRows = t.rows.length
    ? t.rows.map((r, i) => `<tr>${t.columns.map((c, j) => `<td>${esc(r[j] || '')}</td>`).join('')}<td class="action-cell"><div class="row-actions"><button type="button" class="edit-btn" data-edit-row="${kind}:${t.id}:${i}">Edit</button><button type="button" class="danger" ${delRowAttr}="${t.id}:${i}">Delete</button></div></td></tr>`).join('')
    : `<tr><td colspan="${t.columns.length + 1}" class="muted" style="text-align:center;padding:16px">No records yet. Add your first row above.</td></tr>`;

  const recordsCard = `<div class="panel">
    <div class="table-card-head">
      <h3 style="margin:0">${titleText} · Records (${t.rows.length})</h3>
    </div>

    <div class="tablewrap">
      <table>
        <tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join('')}<th class="action-col">Action</th></tr>
        ${tableRows}
      </table>
    </div>
  </div>`;

  return formCard + recordsCard;
}

function showTableEditError(msg) {
  const el = $('#tableEditError');
  if (!msg) { el.classList.add('hidden'); el.textContent = ''; }
  else { el.textContent = msg; el.classList.remove('hidden'); }
}

function showRowEditError(msg) {
  const el = $('#rowEditError');
  if (!msg) { el.classList.add('hidden'); el.textContent = ''; }
  else { el.textContent = msg; el.classList.remove('hidden'); }
}

function renderEditColsList() {
  const listEl = $('#editColsList');
  if (!listEl || !tableEditDraft) return;
  const cols = tableEditDraft.cols;
  listEl.innerHTML = cols.map((col, idx) => `
    <div class="col-row">
      <input type="text" maxlength="60" data-col-idx="${idx}" value="${esc(col.label)}" placeholder="Column ${idx + 1} name" aria-label="Column ${idx + 1} name">
      <button type="button" class="ghost icon-btn" data-col-up="${idx}" title="Move up" aria-label="Move column up" ${idx === 0 ? 'disabled' : ''}>↑</button>
      <button type="button" class="ghost icon-btn" data-col-down="${idx}" title="Move down" aria-label="Move column down" ${idx === cols.length - 1 ? 'disabled' : ''}>↓</button>
      <button type="button" class="danger icon-btn" data-col-del="${idx}" title="Remove column" aria-label="Remove column" ${cols.length <= 1 ? 'disabled' : ''}>✕</button>
    </div>
  `).join('');
}

function openTableEditModal(kind, id) {
  const t = findTable(kind, id);
  if (!t) return;
  tableEditDraft = {
    kind,
    id: t.id,
    cols: t.columns.map((label, origIndex) => ({ origIndex, label: String(label ?? '') }))
  };
  showTableEditError('');
  $('#tableEditTitle').textContent = kind === 'monthly' ? 'Edit Monthly Table' : 'Edit Custom Table';
  const form = $('#tableEditForm');
  form.elements.name.value = t.name || '';
  const monthWrap = $('#tableEditMonthWrap');
  if (kind === 'monthly') {
    monthWrap.classList.remove('hidden');
    form.elements.month.required = true;
    form.elements.month.value = t.month || new Date().toISOString().slice(0, 7);
  } else {
    monthWrap.classList.add('hidden');
    form.elements.month.required = false;
    form.elements.month.value = '';
  }
  const nRows = t.rows.length;
  $('#tableEditHint').textContent = nRows
    ? `${nRows} existing ${nRows === 1 ? 'row' : 'rows'} will keep matching values when you rename or reorder columns.`
    : 'No rows yet. Rename, add, remove, or reorder columns as needed.';
  renderEditColsList();
  $('#tableEditModal').classList.remove('hidden');
  form.elements.name.focus();
}

function closeTableEditModal() {
  tableEditDraft = null;
  $('#tableEditModal').classList.add('hidden');
}

function openRowEditModal(kind, id, rowIndex) {
  const t = findTable(kind, id);
  if (!t || !t.rows[rowIndex]) return;
  rowEditState = { kind, id: t.id, rowIndex };
  showRowEditError('');
  const row = t.rows[rowIndex];
  $('#rowEditTitle').textContent = 'Edit Row';
  const subParts = [t.name];
  if (kind === 'monthly' && t.month) subParts.push(t.month);
  subParts.push(`Row ${rowIndex + 1} of ${t.rows.length}`);
  $('#rowEditSub').textContent = subParts.join(' · ');
  $('#rowEditFields').innerHTML = t.columns.map((c, i) => `
    <div>
      <label>${esc(c)}</label>
      <input type="text" name="rc${i}" value="${esc(row[i] ?? '')}" placeholder="${esc(c)}">
    </div>
  `).join('');
  $('#rowEditModal').classList.remove('hidden');
  const firstInp = $('#rowEditFields input');
  if (firstInp) firstInp.focus();
}

function closeRowEditModal() {
  rowEditState = null;
  $('#rowEditModal').classList.add('hidden');
}

function showWageEditError(msg) {
  const el = $('#wageEditError');
  if (!msg) { el.classList.add('hidden'); el.textContent = ''; }
  else { el.textContent = msg; el.classList.remove('hidden'); }
}

function setSelectWithFallback(selectEl, val) {
  const v = String(val ?? '');
  if (!Array.from(selectEl.options).some((opt) => opt.value === v || opt.textContent === v) && v) {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = v;
    selectEl.appendChild(opt);
  }
  selectEl.value = v;
}

function openWageEditModal(id) {
  const w = data.wages.find((x) => x.id == id);
  if (!w) return;
  wageEditId = w.id;
  showWageEditError('');
  const form = $('#wageEditForm');
  form.elements.date.value = w.date || new Date().toISOString().slice(0, 10);
  setSelectWithFallback(form.elements.session, w.session || 'Morning');
  setSelectWithFallback(form.elements.category, w.category || 'Spends');
  form.elements.work.value = w.work || '';
  form.elements.amount.value = w.amount ?? '';
  setSelectWithFallback(form.elements.status, w.status || 'Received');
  $('#wageEditSub').textContent = `${w.date || 'No date'} · ${w.session || 'Session'}`;
  $('#wageEditModal').classList.remove('hidden');
  form.elements.category.focus();
}

function closeWageEditModal() {
  wageEditId = null;
  $('#wageEditModal').classList.add('hidden');
}

window.__onNativeSaveResult = (ok, msg) => {
  showToast(msg || (ok ? 'File saved to Downloads' : 'Could not save file'));
};

function download(name, content, type) {
  if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
    window.AndroidBridge.saveFile(name, content, type);
    return;
  }
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildReportHtml(title, headers, rows, forExcel = false) {
  const dateStr = new Date().toLocaleString();
  const ths = headers.map((h) => `<th style="background:#dcefd5;color:#1b4332;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;font-weight:700">${esc(h)}</th>`).join('');
  const trs = rows.length
    ? rows.map((r) => `<tr>${r.map((cell) => `<td style="border:1px solid #cbd5e1;padding:7px 10px;text-align:left">${esc(cell ?? '')}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${headers.length}" style="border:1px solid #cbd5e1;padding:12px;text-align:center;color:#64748b">No records</td></tr>`;

  if (forExcel) {
    return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"></head><body><h3>${esc(title)}</h3><table border="1"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></body></html>`;
  }

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:20px;color:#0f172a}h1{margin:0 0 4px;font-size:20px;color:#002970}.meta{font-size:12px;color:#64748b;margin-bottom:16px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #cbd5e1;padding:8px 10px;text-align:left}th{background:#dcefd5;color:#1b4332}@media print{body{padding:0}}</style></head><body><h1>${esc(title)}</h1><div class="meta">MYRO · Exported ${esc(dateStr)}</div><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></body></html>`;
}

function exportExcel(filename, title, headers, rows) {
  const safe = filename.replace(/[^a-zA-Z0-9_-]+/g, '_') + '.xls';
  const html = buildReportHtml(title, headers, rows, true);
  download(safe, '\uFEFF' + html, 'application/vnd.ms-excel;charset=utf-8');
  if (!window.AndroidBridge) showToast('Excel file downloaded');
}

function exportPDF(title, headers, rows) {
  const html = buildReportHtml(title, headers, rows, false);
  if (window.AndroidBridge && typeof window.AndroidBridge.printHtml === 'function') {
    window.AndroidBridge.printHtml(title, html);
    return;
  }
  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  } else {
    showToast('Allow popups to export PDF');
  }
}

function exportCategoryData(cat, format) {
  let title = 'MYRO';
  let file = 'export';
  let headers = [];
  let rows = [];

  if (cat === 'wages') {
    title = 'Daily Wages & Spends';
    file = 'daily_wages_records';
    headers = ['Date', 'Session', 'Category', 'Details', 'Amount (₹)', 'Status'];
    rows = data.wages.map((w) => [w.date || '', w.session || '', w.category || 'Spends', w.work || '', w.amount ?? '', w.status || '']);
  } else if (cat === 'savings') {
    const sorted = [...data.savings].sort((a, b) => a - b);
    const total = sorted.reduce((s, n) => s + Number(n), 0);
    title = `365-Days Savings Challenge (Total: ₹${total})`;
    file = 'savings_records';
    headers = ['Day / Number', 'Amount Saved (₹)', 'Status'];
    rows = sorted.map((n) => [n, n, 'Completed']);
    rows.push(['TOTAL', total, `${sorted.length}/365 completed`]);
  } else if (cat === 'todo') {
    title = 'To-do Tasks';
    file = 'todo_tasks';
    headers = ['Task', 'Due Date', 'Priority', 'Status'];
    rows = data.tasks.map((t) => [t.title || '', t.date || 'No due date', t.priority || '', t.done ? 'Completed' : 'Pending']);
  } else if (cat === 'notes') {
    title = 'Saved Notes';
    file = 'notes_records';
    headers = ['Title', 'Category', 'Note'];
    rows = data.notes.map((n) => [n.title || '', n.category || '', n.body || '']);
  } else if (cat === 'reminders') {
    title = 'Saved Reminders';
    file = 'reminders_records';
    headers = ['Reminder', 'Date', 'Time', 'Repeat'];
    rows = data.reminders.map((r) => [r.title || '', r.date || '', r.time || '', r.repeat || '']);
  } else if (cat === 'reports') {
    const saved = data.savings.reduce((s, n) => s + Number(n), 0);
    const wage = data.wages.reduce((s, w) => s + Number(w.amount), 0);
    const pending = data.tasks.filter((t) => !t.done).length;
    title = 'MYRO - Summary Report';
    file = 'summary_report';
    headers = ['Category', 'Summary', 'Details'];
    rows = [
      ['Savings', `₹${saved}`, `${data.savings.length}/365 numbers completed`],
      ['Daily Wages & Spends', `₹${wage}`, `${data.wages.length} records`],
      ['To-do Tasks', `${pending} pending`, `${data.tasks.length} total tasks`],
      ['Notes', `${data.notes.length} notes`, 'Saved notes'],
      ['Reminders', `${data.reminders.length} reminders`, 'Saved reminders'],
      ['Monthly Tables', `${data.monthlyTables.length} tables`, 'Monthly records'],
      ['Custom Tables', `${data.tables.length} tables`, 'Custom records'],
    ];
  }

  if (format === 'excel') exportExcel(file, title, headers, rows);
  else exportPDF(title, headers, rows);
}

function backup() {
  download('myro-backup.json', JSON.stringify(data, null, 2), 'application/json');
}

function csv(rows) {
  return rows.map((row) => row.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
}

$('#closeTableEditModal').addEventListener('click', closeTableEditModal);
$('#tableEditModal').addEventListener('click', (e) => {
  if (e.target.id === 'tableEditModal') closeTableEditModal();
});
$('#closeRowEditModal').addEventListener('click', closeRowEditModal);
$('#rowEditModal').addEventListener('click', (e) => {
  if (e.target.id === 'rowEditModal') closeRowEditModal();
});
$('#closeWageEditModal').addEventListener('click', closeWageEditModal);
$('#wageEditModal').addEventListener('click', (e) => {
  if (e.target.id === 'wageEditModal') closeWageEditModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#wageEditModal').classList.contains('hidden')) closeWageEditModal();
  else if (!$('#rowEditModal').classList.contains('hidden')) closeRowEditModal();
  else if (!$('#tableEditModal').classList.contains('hidden')) closeTableEditModal();
});

$('#addEditColBtn').addEventListener('click', () => {
  if (!tableEditDraft) return;
  tableEditDraft.cols.push({ origIndex: null, label: '' });
  renderEditColsList();
  const inputs = $('#editColsList').querySelectorAll('input[data-col-idx]');
  const last = inputs[inputs.length - 1];
  if (last) last.focus();
});

$('#editColsList').addEventListener('input', (e) => {
  if (!tableEditDraft || !e.target.matches('[data-col-idx]')) return;
  const idx = +e.target.dataset.colIdx;
  if (tableEditDraft.cols[idx]) tableEditDraft.cols[idx].label = e.target.value;
});

$('#editColsList').addEventListener('click', (e) => {
  if (!tableEditDraft) return;
  const cols = tableEditDraft.cols;
  const up = e.target.closest('[data-col-up]');
  if (up) {
    const i = +up.dataset.colUp;
    if (i > 0) {
      [cols[i - 1], cols[i]] = [cols[i], cols[i - 1]];
      renderEditColsList();
    }
    return;
  }
  const dn = e.target.closest('[data-col-down]');
  if (dn) {
    const i = +dn.dataset.colDown;
    if (i < cols.length - 1) {
      [cols[i], cols[i + 1]] = [cols[i + 1], cols[i]];
      renderEditColsList();
    }
    return;
  }
  const rm = e.target.closest('[data-col-del]');
  if (rm) {
    const i = +rm.dataset.colDel;
    if (cols.length <= 1) return;
    cols.splice(i, 1);
    renderEditColsList();
  }
});

$('#tableEditForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!tableEditDraft) return;
  const t = findTable(tableEditDraft.kind, tableEditDraft.id);
  if (!t) {
    showTableEditError('This table no longer exists.');
    return;
  }
  const name = String(e.target.elements.name.value || '').trim();
  if (!name) {
    showTableEditError('Please enter a table name.');
    return;
  }
  let month = '';
  if (tableEditDraft.kind === 'monthly') {
    month = String(e.target.elements.month.value || '').trim();
    if (!month) {
      showTableEditError('Please select a month.');
      return;
    }
  }
  const cleanCols = tableEditDraft.cols.map((c) => ({
    origIndex: c.origIndex,
    label: String(c.label || '').trim()
  }));
  if (!cleanCols.length) {
    showTableEditError('Add at least one column.');
    return;
  }
  if (cleanCols.some((c) => !c.label)) {
    showTableEditError('Please enter a name for every column (or remove blank columns).');
    return;
  }
  // Confirm if removing an existing column that contains saved cell values
  const keptOrig = new Set(cleanCols.filter((c) => c.origIndex !== null).map((c) => c.origIndex));
  const droppedWithData = t.columns.filter((colName, origIdx) =>
    !keptOrig.has(origIdx) && t.rows.some((r) => String(r[origIdx] ?? '').trim() !== '')
  );
  if (droppedWithData.length) {
    const ok = confirm(`Removing column${droppedWithData.length > 1 ? 's' : ''} (${droppedWithData.join(', ')}) will permanently remove saved values in ${droppedWithData.length > 1 ? 'those columns' : 'that column'}. Continue?`);
    if (!ok) return;
  }
  t.name = name;
  if (tableEditDraft.kind === 'monthly') t.month = month;
  t.columns = cleanCols.map((c) => c.label);
  t.rows = t.rows.map((r) => cleanCols.map((c) => (c.origIndex !== null ? String(r[c.origIndex] ?? '') : '')));
  save();
  render();
  closeTableEditModal();
  showToast(navigator.onLine ? 'Table updated & synced!' : 'Table updated offline · will sync');
});

$('#rowEditForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!rowEditState) return;
  const t = findTable(rowEditState.kind, rowEditState.id);
  if (!t || !t.rows[rowEditState.rowIndex]) {
    showRowEditError('This row no longer exists.');
    return;
  }
  const fd = new FormData(e.target);
  t.rows[rowEditState.rowIndex] = t.columns.map((_, i) => String(fd.get('rc' + i) ?? ''));
  save();
  render();
  closeRowEditModal();
  showToast(navigator.onLine ? 'Row updated & synced!' : 'Row updated offline · will sync');
});

$('#wageEditForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (wageEditId === null) return;
  const idx = data.wages.findIndex((x) => x.id == wageEditId);
  if (idx === -1) {
    showWageEditError('This wage record no longer exists.');
    return;
  }
  const fd = new FormData(e.target);
  const amt = String(fd.get('amount') ?? '').trim();
  if (amt === '' || isNaN(Number(amt)) || Number(amt) < 0) {
    showWageEditError('Please enter a valid amount (0 or more).');
    return;
  }
  data.wages[idx] = {
    ...data.wages[idx],
    date: String(fd.get('date') || '').trim(),
    session: String(fd.get('session') || '').trim(),
    category: String(fd.get('category') || 'Spends').trim(),
    work: String(fd.get('work') || '').trim(),
    amount: amt,
    status: String(fd.get('status') || '').trim()
  };
  save();
  render();
  closeWageEditModal();
  showToast(navigator.onLine ? 'Wage record updated & synced!' : 'Wage record updated offline · will sync');
});

// =========================================================================
// 7. EVENT DELEGATION
// =========================================================================
document.addEventListener('click', (e) => {
  if (e.target.id === 'inlineSignIn') { openAuthModal(); return; }
  let p = e.target.closest('[data-page]')?.dataset.page;
  if (p) { setDrawerOpen(false); flushCloudSync(); page = p; render(); window.scrollTo(0, 0); return; }
  p = e.target.closest('[data-go]')?.dataset.go;
  if (p) { setDrawerOpen(false); flushCloudSync(); page = p; render(); window.scrollTo(0, 0); return; }

  const expCat = e.target.closest('[data-export-cat]')?.dataset.exportCat;
  if (expCat) {
    const [cat, fmt] = expCat.split(':');
    exportCategoryData(cat, fmt);
    return;
  }
  const expTbl = e.target.closest('[data-export-tbl]')?.dataset.exportTbl;
  if (expTbl) {
    const [kind, tid, fmt] = expTbl.split(':');
    const t = findTable(kind, tid);
    if (t) {
      const title = kind === 'monthly' ? `${t.name} (${t.month})` : t.name;
      const fname = kind === 'monthly' ? `${t.name}_${t.month}` : t.name;
      if (fmt === 'excel') exportExcel(fname, title, t.columns, t.rows);
      else exportPDF(title, t.columns, t.rows);
    }
    return;
  }

  const openShareAttr = e.target.closest('[data-open-share]')?.dataset.openShare;
  if (openShareAttr) {
    openShareModal(openShareAttr);
    return;
  }

  if (e.target.id === 'shareSelectedCatsBtn' || e.target.id === 'exportSelectedCatsBtn') {
    const cbs = Array.from(document.querySelectorAll('.report-cat-cb:checked')).map((el) => el.value);
    if (!cbs.length) { showToast('Select at least one category'); return; }
    const fmt = document.getElementById('reportMultiFormat')?.value || 'pdf';
    const isShare = e.target.id === 'shareSelectedCatsBtn';
    handleMultiCategoryAction(cbs, fmt, isShare);
    return;
  }

  if (e.target.id === 'clearSavingsBtn') {
    if (!data.savings.length) return;
    openClearSavingsModal();
    return;
  }

  const saveBtn = e.target.closest('[data-save]');
  if (saveBtn) {
    const n = +saveBtn.dataset.save;
    const isRemoving = data.savings.includes(n);
    const applyToggle = () => {
      data.savings = isRemoving ? data.savings.filter((x) => x !== n) : [...data.savings, n];
      if (!syncSavingsDOM()) render();
      save({ debounceCloud: 300 });
      if (!isRemoving) {
        scheduleDailySavingsNotification(true);
        if (data.savings.length === 365) {
          cancelReminderAlert('daily_savings_challenge');
          showMoneyAchieverModal();
        } else {
          showSavingsSticker(n);
        }
      } else if (data.savings.length === 0) {
        cancelReminderAlert('daily_savings_challenge');
      }
    };
    if (isSavingsLockEnabled()) {
      const title = isRemoving ? `Uncheck ₹${n}` : `Mark ₹${n} Saved`;
      const sub = isRemoving
        ? 'Verify fingerprint or PIN to uncheck this savings number'
        : 'Verify fingerprint or PIN to mark this savings number';
      verifySavingsUnlock(title, sub, applyToggle);
      return;
    }
    applyToggle();
    return;
  }
  let id = e.target.closest('[data-del-task]')?.dataset.delTask; if (id) { cancelReminderAlert('todo_' + id); data.tasks = data.tasks.filter((x) => x.id != id); save(); render(); return; }
  id = e.target.closest('[data-del-note]')?.dataset.delNote; if (id) { data.notes = data.notes.filter((x) => x.id != id); save(); render(); return; }
  id = e.target.closest('[data-edit-wage]')?.dataset.editWage;
  if (id) { openWageEditModal(id); return; }
  id = e.target.closest('[data-del-wage]')?.dataset.delWage; if (id) { data.wages = data.wages.filter((x) => x.id != id); save(); render(); return; }
  id = e.target.closest('[data-del-rem]')?.dataset.delRem; if (id) { cancelReminderAlert(id); data.reminders = data.reminders.filter((x) => x.id != id); save(); render(); return; }
  const editTbl = e.target.closest('[data-edit-table]')?.dataset.editTable;
  if (editTbl) {
    const [kind, tid] = editTbl.split(':');
    openTableEditModal(kind, tid);
    return;
  }
  const editRow = e.target.closest('[data-edit-row]')?.dataset.editRow;
  if (editRow) {
    const [kind, tid, rIdx] = editRow.split(':');
    openRowEditModal(kind, tid, +rIdx);
    return;
  }
  id = e.target.closest('[data-del-table]')?.dataset.delTable;
  if (id) {
    const t = data.tables.find((x) => x.id == id);
    if (t && t.rows.length && !confirm(`Delete table "${t.name}" and all ${t.rows.length} rows?`)) return;
    data.tables = data.tables.filter((x) => x.id != id); save(); render(); return;
  }
  const rr = e.target.closest('[data-del-row]')?.dataset.delRow;
  if (rr) { const [tid, i] = rr.split(':'); const t = data.tables.find((x) => x.id == tid); t.rows.splice(+i, 1); save(); render(); return; }
  id = e.target.closest('[data-export-table]')?.dataset.exportTable;
  if (id) { const t = data.tables.find((x) => x.id == id); download(t.name.replace(/\W+/g, '_') + '.csv', csv([t.columns, ...t.rows]), 'text/csv'); return; }
  if (e.target.id === 'backup') { backup(); return; }
  if (e.target.id === 'restoreBtn') { $('#restoreFile').click(); return; }
  id = e.target.closest('[data-del-monthly]')?.dataset.delMonthly;
  if (id) {
    const t = data.monthlyTables.find((x) => x.id == id);
    if (t && t.rows.length && !confirm(`Delete table "${t.name}" and all ${t.rows.length} rows?`)) return;
    data.monthlyTables = data.monthlyTables.filter((x) => x.id != id); save(); render(); return;
  }
  const mr = e.target.closest('[data-del-monthly-row]')?.dataset.delMonthlyRow;
  if (mr) { const [tid, i] = mr.split(':'); const t = data.monthlyTables.find((x) => x.id == tid); t.rows.splice(+i, 1); save(); render(); return; }
  id = e.target.closest('[data-export-monthly]')?.dataset.exportMonthly;
  if (id) { const t = data.monthlyTables.find((x) => x.id == id); download(t.name.replace(/\W+/g, '_') + '_' + t.month + '.csv', csv([t.columns, ...t.rows]), 'text/csv'); return; }
});

document.addEventListener('change', (e) => {
  if (e.target.matches('[data-task]')) {
    const t = data.tasks.find((x) => x.id == e.target.dataset.task);
    if (t) {
      t.done = e.target.checked;
      if (t.done) cancelReminderAlert('todo_' + t.id);
      else scheduleTaskNotification(t);
    }
    save(); render();
  }
  if (e.target.id === 'restoreFile' && e.target.files[0]) {
    const f = e.target.files[0];
    const r = new FileReader();
    r.onload = () => {
      try {
        const obj = JSON.parse(r.result);
        if (!obj || !Array.isArray(obj.savings)) throw Error();
        data = {
          ...defaults(),
          savings: obj.savings || [],
          tasks: obj.tasks || [],
          notes: obj.notes || [],
          wages: obj.wages || [],
          reminders: obj.reminders || [],
          tables: unwrapTables(obj.tables),
          monthlyTables: unwrapTables(obj.monthlyTables),
          profile: obj.profile ? sanitizeProfile(obj.profile) : sanitizeProfile(data.profile)
        };
        save(); render();
        alert('Backup restored.');
      } catch (err) {
        alert('That backup file is not valid.');
      }
    };
    r.readAsText(f);
  }
});

document.addEventListener('submit', (e) => {
  if (['emailAuthForm', 'mobileAuthForm', 'profileForm', 'tableEditForm', 'rowEditForm', 'wageEditForm', 'savingsUnlockForm', 'customPinSetupForm', 'suggestionForm'].includes(e.target.id)) return;
  e.preventDefault();
  const f = e.target;
  const d = Object.fromEntries(new FormData(f).entries());
  if (f.id === 'taskForm') {
    const tObj = { id: Date.now(), ...d, done: false };
    data.tasks.unshift(tObj);
    scheduleTaskNotification(tObj);
  }
  if (f.id === 'noteForm') data.notes.unshift({ id: Date.now(), ...d });
  if (f.id === 'wageForm') data.wages.unshift({ id: Date.now(), ...d });
  if (f.id === 'remForm') {
    const beforeMin = parseInt(d.beforeMinutes || '0', 10) || 0;
    const remObj = { id: Date.now(), title: d.title, date: d.date, time: d.time, beforeMinutes: beforeMin, repeat: d.repeat || 'Does not repeat' };
    data.reminders.unshift(remObj);
    scheduleReminderAlert(remObj);
  }
  if (f.id === 'tableForm') {
    const cols = d.columns.split(',').map((x) => x.trim()).filter(Boolean);
    if (!cols.length) return;
    data.tables.unshift({ id: Date.now(), name: d.name, columns: cols, rows: [] });
  }
  if (f.id === 'monthlyTableForm') {
    const cols = d.columns.split(',').map((x) => x.trim()).filter(Boolean);
    if (!cols.length) return;
    data.monthlyTables.unshift({ id: Date.now(), name: d.name, month: d.month, columns: cols, rows: [] });
  }
  if (f.dataset.rowForm) {
    const t = data.tables.find((x) => x.id == f.dataset.rowForm);
    t.rows.push(t.columns.map((c, i) => d['c' + i] || ''));
  }
  if (f.dataset.monthlyRow) {
    const t = data.monthlyTables.find((x) => x.id == f.dataset.monthlyRow);
    t.rows.push(t.columns.map((c, i) => d['c' + i] || ''));
  }
  save(); render();
});

render();

// =========================================================================
// 8. SLIDE-OUT DRAWER, ANDROID BACK BUTTON & SAVINGS BIOMETRIC/PASSWORD LOCK
// =========================================================================
const navDrawer = document.getElementById('navDrawer');
const drawerBackdrop = document.getElementById('drawerBackdrop');

function setDrawerOpen(open) {
  if (!navDrawer || !drawerBackdrop) return;
  navDrawer.classList.toggle('open', open);
  navDrawer.setAttribute('aria-hidden', open ? 'false' : 'true');
  drawerBackdrop.classList.toggle('hidden', !open);
}

document.getElementById('menuBtn')?.addEventListener('click', () => setDrawerOpen(true));
document.getElementById('closeDrawerBtn')?.addEventListener('click', () => setDrawerOpen(false));
drawerBackdrop?.addEventListener('click', () => setDrawerOpen(false));
document.getElementById('authBtn')?.addEventListener('click', () => setDrawerOpen(false));

// Android hardware back button:
// 1. Close drawer if open
// 2. Close any open modal
// 3. Return to Home from any other category
// 4. Double-press back on Home within 2s to exit app
let lastBackPressTs = 0;
window.__handleAndroidBack = () => {
  if (navDrawer && navDrawer.classList.contains('open')) {
    setDrawerOpen(false);
    return;
  }
  const achModal = document.getElementById('achieverModal');
  if (achModal && !achModal.classList.contains('hidden')) {
    closeMoneyAchieverModal();
    return;
  }
  const clearSavModal = document.getElementById('clearSavingsModal');
  if (clearSavModal && !clearSavModal.classList.contains('hidden')) {
    closeClearSavingsModal();
    return;
  }
  const shModal = document.getElementById('shareModal');
  if (shModal && !shModal.classList.contains('hidden')) {
    closeShareModal();
    return;
  }
  const savingsUnlockModal = document.getElementById('savingsUnlockModal');
  if (savingsUnlockModal && !savingsUnlockModal.classList.contains('hidden')) {
    closeSavingsUnlockModal();
    return;
  }
  if (!$('#wageEditModal').classList.contains('hidden')) { closeWageEditModal(); return; }
  if (!$('#rowEditModal').classList.contains('hidden')) { closeRowEditModal(); return; }
  if (!$('#tableEditModal').classList.contains('hidden')) { closeTableEditModal(); return; }
  if (!$('#authModal').classList.contains('hidden')) { closeAuthModal(); return; }

  if (page !== 'Home') {
    flushCloudSync();
    page = 'Home';
    render();
    window.scrollTo(0, 0);
    return;
  }

  const now = Date.now();
  if (now - lastBackPressTs < 2000) {
    window.AndroidBridge?.exitApp();
  } else {
    lastBackPressTs = now;
    showToast('Press back again to exit');
  }
};

// Biometric / Password unlock for Savings uncheck (when logged in)
let pendingUnlockAction = null;

function showSavingsUnlockError(msg) {
  const el = document.getElementById('savingsUnlockError');
  if (!el) return;
  if (!msg) { el.classList.add('hidden'); el.textContent = ''; }
  else { el.textContent = msg; el.classList.remove('hidden'); }
}

function openSavingsUnlockModal(title, subtitle) {
  const modal = document.getElementById('savingsUnlockModal');
  if (!modal) return;
  const isCustomLock = localStorage.getItem('myro_lock_type') === 'custom';
  const hasPasswordProvider = !isCustomLock && currentUser?.providerData?.some((p) => p.providerId === 'password');
  const savedPin = localStorage.getItem('mdm_savings_pin_' + (currentUser?.uid || 'guest')) || localStorage.getItem('mdm_savings_pin_guest');
  document.getElementById('savingsUnlockTitle').textContent = title || 'Verify to Unlock';
  if (hasPasswordProvider) {
    document.getElementById('savingsUnlockSub').textContent = subtitle || 'Enter your account password to continue.';
    document.getElementById('savingsUnlockLabel').textContent = 'Account Password';
  } else if (savedPin) {
    document.getElementById('savingsUnlockSub').textContent = subtitle || 'Enter your Custom PIN to continue.';
    document.getElementById('savingsUnlockLabel').textContent = 'Custom PIN';
  } else {
    document.getElementById('savingsUnlockSub').textContent = 'No device fingerprint found. Set a 4+ digit PIN to continue.';
    document.getElementById('savingsUnlockLabel').textContent = 'Create PIN (4+ digits)';
  }
  showSavingsUnlockError('');
  const form = document.getElementById('savingsUnlockForm');
  if (form) form.reset();
  modal.classList.remove('hidden');
  form?.elements?.secret?.focus();
}

function closeSavingsUnlockModal() {
  pendingUnlockAction = null;
  document.getElementById('savingsUnlockModal')?.classList.add('hidden');
}

document.getElementById('closeSavingsUnlockModal')?.addEventListener('click', closeSavingsUnlockModal);
document.getElementById('savingsUnlockModal')?.addEventListener('click', (e) => {
  if (e.target.id === 'savingsUnlockModal') closeSavingsUnlockModal();
});

document.getElementById('savingsUnlockForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const secret = String(new FormData(e.target).get('secret') || '').trim();
  if (!secret) { showSavingsUnlockError('Please enter your password or PIN.'); return; }
  const isCustomLock = localStorage.getItem('myro_lock_type') === 'custom';
  const hasPasswordProvider = !isCustomLock && currentUser?.providerData?.some((p) => p.providerId === 'password');
  if (hasPasswordProvider && currentUser?.email) {
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, secret);
      await reauthenticateWithCredential(currentUser, cred);
      const action = pendingUnlockAction;
      closeSavingsUnlockModal();
      if (action) action();
    } catch (err) {
      showSavingsUnlockError('Incorrect password. Please try again.');
    }
  } else {
    const pinKey = 'mdm_savings_pin_' + (currentUser?.uid || 'guest');
    const savedPin = localStorage.getItem(pinKey) || localStorage.getItem('mdm_savings_pin_guest');
    if (!savedPin) {
      if (secret.length < 4) { showSavingsUnlockError('PIN must be at least 4 characters.'); return; }
      localStorage.setItem(pinKey, secret);
      showToast('Savings PIN set');
      const action = pendingUnlockAction;
      closeSavingsUnlockModal();
      if (action) action();
    } else if (secret === savedPin) {
      const action = pendingUnlockAction;
      closeSavingsUnlockModal();
      if (action) action();
    } else {
      showSavingsUnlockError('Incorrect Savings PIN. Please try again.');
    }
  }
});

window.__onBiometricResult = (ok, msg) => {
  const action = pendingUnlockAction;
  if (ok) {
    pendingUnlockAction = null;
    if (action) action();
  } else if (msg === 'NO_BIOMETRIC') {
    openSavingsUnlockModal('Verify to Uncheck', 'Enter your password or PIN to continue.');
  } else {
    pendingUnlockAction = null;
    showToast('Verification cancelled');
  }
};

function verifySavingsUnlock(title, subtitle, onSuccess, forceMethod = null) {
  pendingUnlockAction = onSuccess;
  const method = forceMethod || localStorage.getItem('myro_lock_type') || 'phone';
  if (method === 'custom') {
    openSavingsUnlockModal(title, subtitle || 'Enter your Custom PIN to continue.');
    return;
  }
  if (window.AndroidBridge && typeof window.AndroidBridge.authenticateBiometric === 'function') {
    window.AndroidBridge.authenticateBiometric(title, subtitle);
  } else {
    openSavingsUnlockModal(title, subtitle);
  }
}


// =========================================================================
// 9. SAD EMOJI CLEAR MODAL, SAVINGS STICKER & UNIVERSAL SHARE (IMG/PDF/WORD/EXCEL/TEXT)
// =========================================================================
function openClearSavingsModal() {
  document.getElementById('clearSavingsModal')?.classList.remove('hidden');
}

function closeClearSavingsModal() {
  document.getElementById('clearSavingsModal')?.classList.add('hidden');
}

document.getElementById('cancelClearSavingsBtn')?.addEventListener('click', closeClearSavingsModal);
document.getElementById('clearSavingsModal')?.addEventListener('click', (e) => {
  if (e.target.id === 'clearSavingsModal') closeClearSavingsModal();
});
document.getElementById('confirmClearSavingsBtn')?.addEventListener('click', () => {
  closeClearSavingsModal();
  const doClear = () => {
    data.savings = [];
    cancelReminderAlert('daily_savings_challenge');
    if (!syncSavingsDOM()) render();
    save();
    showToast('Savings challenge cleared');
  };
  if (isSavingsLockEnabled()) {
    verifySavingsUnlock('Clear All Savings', 'Verify fingerprint or PIN to clear savings', doClear);
  } else {
    doClear();
  }
});

// Savings celebration sticker popup when ticking a number
let stickerTimer = null;
const stickerImg = document.getElementById('savingsStickerImg');
const stickerFallback = document.getElementById('savingsStickerFallback');
if (stickerImg && stickerFallback) {
  stickerImg.addEventListener('error', () => {
    stickerImg.classList.add('hidden');
    stickerFallback.classList.remove('hidden');
  });
  stickerImg.addEventListener('load', () => {
    stickerImg.classList.remove('hidden');
    stickerFallback.classList.add('hidden');
  });
}

function showSavingsSticker(amount) {
  const pop = document.getElementById('savingsStickerPop');
  const msg = document.getElementById('savingsStickerMsg');
  if (!pop) return;
  if (msg) msg.textContent = `Saved ₹${amount}! 🎉`;
  pop.classList.remove('hidden');
  if (stickerTimer) clearTimeout(stickerTimer);
  stickerTimer = setTimeout(() => {
    pop.classList.add('hidden');
  }, 2200);
}

document.getElementById('savingsStickerPop')?.addEventListener('click', () => {
  document.getElementById('savingsStickerPop')?.classList.add('hidden');
  if (stickerTimer) clearTimeout(stickerTimer);
});

// Build structured payload for any category, single note, or combined multi-categories
function buildCategoryPayload(cat) {
  if (cat === 'wages') {
    return {
      title: 'Daily Wages & Spends',
      file: 'daily_wages_records',
      headers: ['Date', 'Session', 'Category', 'Details', 'Amount (₹)', 'Status'],
      rows: data.wages.map((w) => [w.date || '', w.session || '', w.category || 'Spends', w.work || '-', w.amount ?? '', w.status || '']),
    };
  }
  if (cat === 'savings') {
    const sorted = [...data.savings].sort((a, b) => a - b);
    const total = sorted.reduce((s, n) => s + Number(n), 0);
    const rows = sorted.map((n) => [n, `₹${n}`, 'Completed']);
    rows.push(['TOTAL', `₹${total}`, `${sorted.length}/365 completed`]);
    return {
      title: `365-Days Savings Challenge (Total: ₹${total})`,
      file: 'savings_records',
      headers: ['Number', 'Amount', 'Status'],
      rows,
    };
  }
  if (cat === 'todo') {
    return {
      title: 'To-do Tasks',
      file: 'todo_tasks',
      headers: ['Task', 'Due Date', 'Priority', 'Status'],
      rows: data.tasks.map((t) => [t.title || '', t.date || 'No due date', t.priority || '', t.done ? 'Completed' : 'Pending']),
    };
  }
  if (cat === 'notes') {
    return {
      title: 'Saved Notes',
      file: 'notes_records',
      headers: ['Title', 'Category', 'Note'],
      rows: data.notes.map((n) => [n.title || '', n.category || '', n.body || '']),
    };
  }
  if (cat === 'reminders') {
    return {
      title: 'Saved Reminders',
      file: 'reminders_records',
      headers: ['Reminder', 'Date', 'Time', 'Repeat'],
      rows: data.reminders.map((r) => [r.title || '', r.date || '', r.time || '', r.repeat || '']),
    };
  }
  if (cat === 'monthly') {
    const rows = [];
    data.monthlyTables.forEach((t) => {
      if (!t.rows.length) {
        rows.push([t.name, t.month, '(No rows)']);
      } else {
        t.rows.forEach((r) => {
          rows.push([t.name, t.month, t.columns.map((c, i) => `${c}: ${r[i] ?? ''}`).join(' | ')]);
        });
      }
    });
    return {
      title: 'Monthly Tables',
      file: 'monthly_tables',
      headers: ['Table', 'Month', 'Record Details'],
      rows,
    };
  }
  if (cat === 'custom') {
    const rows = [];
    data.tables.forEach((t) => {
      if (!t.rows.length) {
        rows.push([t.name, '(No rows)']);
      } else {
        t.rows.forEach((r) => {
          rows.push([t.name, t.columns.map((c, i) => `${c}: ${r[i] ?? ''}`).join(' | ')]);
        });
      }
    });
    return {
      title: 'Custom Tables',
      file: 'custom_tables',
      headers: ['Table', 'Record Details'],
      rows,
    };
  }
  // Default: summary report
  const saved = data.savings.reduce((s, n) => s + Number(n), 0);
  const wage = data.wages.reduce((s, w) => s + Number(w.amount), 0);
  const pending = data.tasks.filter((t) => !t.done).length;
  return {
    title: 'MYRO - Summary Report',
    file: 'summary_report',
    headers: ['Category', 'Summary', 'Details'],
    rows: [
      ['Savings', `₹${saved}`, `${data.savings.length}/365 numbers completed`],
      ['Daily Wages & Spends', `₹${wage}`, `${data.wages.length} records`],
      ['To-do Tasks', `${pending} pending`, `${data.tasks.length} total tasks`],
      ['Notes', `${data.notes.length} notes`, 'Saved notes'],
      ['Reminders', `${data.reminders.length} reminders`, 'Saved reminders'],
      ['Monthly Tables', `${data.monthlyTables.length} tables`, 'Monthly records'],
      ['Custom Tables', `${data.tables.length} tables`, 'Custom records'],
    ],
  };
}

function buildPayloadFromTarget(target) {
  const [kind, val] = target.split(':');
  if (kind === 'note') {
    const n = data.notes.find((x) => String(x.id) === String(val));
    if (!n) return null;
    return {
      title: `Note: ${n.title || 'Untitled'}`,
      file: `note_${(n.title || 'untitled').replace(/[^a-zA-Z0-9_-]+/g, '_')}`,
      headers: ['Title', 'Category', 'Note'],
      rows: [[n.title || '', n.category || '', n.body || '']],
    };
  }
  return buildCategoryPayload(val);
}

function payloadToPlainText(payload) {
  const lines = [payload.title, '='.repeat(Math.min(40, payload.title.length)), ''];
  if (!payload.rows.length) {
    lines.push('No records yet.');
  } else {
    payload.rows.forEach((r, idx) => {
      lines.push(`${idx + 1}. ` + payload.headers.map((h, i) => `${h}: ${r[i] ?? ''}`).join(' | '));
    });
  }
  return lines.join('\n');
}

function payloadToWordHtml(payload) {
  const ths = payload.headers.map((h) => `<th style="background:#dcefd5;color:#1b4332;border:1px solid #cbd5e1;padding:8px;text-align:left">${esc(h)}</th>`).join('');
  const trs = payload.rows.length
    ? payload.rows.map((r) => `<tr>${r.map((c) => `<td style="border:1px solid #cbd5e1;padding:7px;vertical-align:top">${esc(c ?? '')}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${payload.headers.length}" style="border:1px solid #cbd5e1;padding:10px;text-align:center">No records</td></tr>`;
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(payload.title)}</title></head><body style="font-family:Calibri,Arial,sans-serif"><h2 style="color:#002970">${esc(payload.title)}</h2><p style="color:#64748b;font-size:12px">MYRO · ${esc(new Date().toLocaleString())}</p><table style="border-collapse:collapse;width:100%"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></body></html>`;
}

function renderPayloadToPngBase64(payload) {
  const width = 900;
  const pad = 40;
  const maxW = width - pad * 2;
  const tmpCanvas = document.createElement('canvas');
  const tctx = tmpCanvas.getContext('2d');
  tctx.font = '18px system-ui, -apple-system, sans-serif';

  const wrapLines = (text, maxWidth) => {
    const out = [];
    String(text || '').split('\n').forEach((para) => {
      const words = para.split(' ');
      let cur = '';
      words.forEach((w) => {
        const test = cur ? cur + ' ' + w : w;
        if (tctx.measureText(test).width > maxWidth && cur) {
          out.push(cur);
          cur = w;
        } else {
          cur = test;
        }
      });
      out.push(cur);
    });
    return out;
  };

  const bodyLines = [];
  if (!payload.rows.length) {
    bodyLines.push('No records yet.');
  } else {
    payload.rows.forEach((r, idx) => {
      const entry = `${idx + 1}. ` + payload.headers.map((h, i) => `${h}: ${r[i] ?? ''}`).join('  •  ');
      wrapLines(entry, maxW - 24).forEach((l) => bodyLines.push(l));
      bodyLines.push('');
    });
  }

  const lineH = 28;
  const headerH = 110;
  const height = Math.max(360, Math.min(4000, headerH + bodyLines.length * lineH + 70));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#f2f6fc';
  ctx.fillRect(0, 0, width, height);

  // White card
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(20, 20, width - 40, height - 40);

  // Header band
  ctx.fillStyle = '#d8efff';
  ctx.fillRect(20, 20, width - 40, 86);

  ctx.fillStyle = '#002970';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(payload.title.slice(0, 52), pad, 64);

  ctx.fillStyle = '#475569';
  ctx.font = '14px system-ui, -apple-system, sans-serif';
  ctx.fillText(`MYRO  ·  ${new Date().toLocaleString()}`, pad, 90);

  // Body lines
  ctx.fillStyle = '#0f172a';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  let y = headerH + 34;
  for (const line of bodyLines) {
    if (y > height - 40) break;
    ctx.fillText(line, pad + 8, y);
    y += lineH;
  }

  const dataUrl = canvas.toDataURL('image/png');
  return dataUrl.split(',')[1];
}

function executeShareOrExport(payload, format, isShare) {
  if (!payload) return;
  const safeFile = (payload.file || 'miro').replace(/[^a-zA-Z0-9_-]+/g, '_');

  if (format === 'text') {
    const txt = payloadToPlainText(payload);
    if (isShare) {
      if (window.AndroidBridge?.shareText) {
        window.AndroidBridge.shareText(payload.title, txt);
      } else if (navigator.share) {
        navigator.share({ title: payload.title, text: txt }).catch(() => {});
      } else {
        navigator.clipboard?.writeText(txt);
        showToast('Copied text to clipboard');
      }
    } else {
      download(`${safeFile}.txt`, txt, 'text/plain;charset=utf-8');
    }
    return;
  }

  if (format === 'word') {
    const docHtml = '\uFEFF' + payloadToWordHtml(payload);
    if (isShare && window.AndroidBridge?.shareFile) {
      window.AndroidBridge.shareFile(`${safeFile}.doc`, docHtml, 'application/msword', false, payload.title);
    } else {
      download(`${safeFile}.doc`, docHtml, 'application/msword;charset=utf-8');
      if (!window.AndroidBridge) showToast('Word file downloaded');
    }
    return;
  }

  if (format === 'excel') {
    const xlsHtml = '\uFEFF' + buildReportHtml(payload.title, payload.headers, payload.rows, true);
    if (isShare && window.AndroidBridge?.shareFile) {
      window.AndroidBridge.shareFile(`${safeFile}.xls`, xlsHtml, 'application/vnd.ms-excel', false, payload.title);
    } else {
      download(`${safeFile}.xls`, xlsHtml, 'application/vnd.ms-excel;charset=utf-8');
      if (!window.AndroidBridge) showToast('Excel file downloaded');
    }
    return;
  }

  if (format === 'image') {
    const b64 = renderPayloadToPngBase64(payload);
    if (isShare && window.AndroidBridge?.shareFile) {
      window.AndroidBridge.shareFile(`${safeFile}.png`, b64, 'image/png', true, payload.title);
    } else if (!isShare && window.AndroidBridge?.saveFileBase64) {
      window.AndroidBridge.saveFileBase64(`${safeFile}.png`, b64, 'image/png');
    } else {
      const a = document.createElement('a');
      a.href = 'data:image/png;base64,' + b64;
      a.download = `${safeFile}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('Image downloaded');
    }
    return;
  }

  if (format === 'pdf') {
    if (isShare && window.AndroidBridge?.sharePdfFromText) {
      window.AndroidBridge.sharePdfFromText(`${safeFile}.pdf`, payload.title, payloadToPlainText(payload), payload.title);
    } else {
      exportPDF(payload.title, payload.headers, payload.rows);
    }
  }
}

function handleMultiCategoryAction(cats, format, isShare) {
  if (cats.length === 1) {
    const payload = buildCategoryPayload(cats[0]);
    executeShareOrExport(payload, format, isShare);
    return;
  }
  const combinedRows = [];
  cats.forEach((c) => {
    const p = buildCategoryPayload(c);
    if (!p.rows.length) {
      combinedRows.push([p.title, '(No records)']);
    } else {
      p.rows.forEach((r) => {
        combinedRows.push([p.title, p.headers.map((h, i) => `${h}: ${r[i] ?? ''}`).join(' | ')]);
      });
    }
  });
  const combined = {
    title: `MYRO (${cats.length} Categories)`,
    file: `myro_${cats.join('_')}`,
    headers: ['Category', 'Details'],
    rows: combinedRows,
  };
  executeShareOrExport(combined, format, isShare);
}

let activeSharePayload = null;

function openShareModal(target) {
  const payload = buildPayloadFromTarget(target);
  if (!payload) { showToast('Nothing to share'); return; }
  activeSharePayload = payload;
  document.getElementById('shareModalTitle').textContent = `Share · ${payload.title}`;
  document.getElementById('shareModalSub').textContent = 'Choose format to share via WhatsApp, Gmail, Drive, or other apps:';
  document.getElementById('shareModal')?.classList.remove('hidden');
}

function closeShareModal() {
  activeSharePayload = null;
  document.getElementById('shareModal')?.classList.add('hidden');
}

document.getElementById('closeShareModal')?.addEventListener('click', closeShareModal);
document.getElementById('shareModal')?.addEventListener('click', (e) => {
  if (e.target.id === 'shareModal') closeShareModal();
  const fmtBtn = e.target.closest('[data-share-fmt]');
  if (fmtBtn && activeSharePayload) {
    const payload = activeSharePayload;
    const fmt = fmtBtn.dataset.shareFmt;
    closeShareModal();
    executeShareOrExport(payload, fmt, true);
  }
});


// 365-Days Money Achiever Grand Celebration Modal
function showMoneyAchieverModal() {
  const pop = document.getElementById('savingsStickerPop');
  if (pop) pop.classList.add('hidden');
  document.getElementById('achieverModal')?.classList.remove('hidden');
}

function closeMoneyAchieverModal() {
  document.getElementById('achieverModal')?.classList.add('hidden');
}

document.getElementById('closeAchieverModal')?.addEventListener('click', closeMoneyAchieverModal);
document.getElementById('achieverModal')?.addEventListener('click', (e) => {
  if (e.target.id === 'achieverModal') closeMoneyAchieverModal();
});


// =========================================================================
// 10. CREATE ACCOUNT FIELDS (MR/MS, NAME, AGE, GENDER), COPY ID & NOTIFICATIONS PANEL
// =========================================================================
let authMode = 'signin';
function setAuthMode(mode) {
  authMode = mode === 'signup' ? 'signup' : 'signin';
  document.querySelectorAll('.auth-mode-tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.authMode === authMode);
  });
  document.getElementById('signupProfileFields')?.classList.toggle('hidden', authMode !== 'signup');
  const label = authMode === 'signup' ? 'Create Account' : 'Sign In';
  const mBtn = document.getElementById('mobileAuthSubmitBtn');
  const eBtn = document.getElementById('emailAuthSubmitBtn');
  if (mBtn) mBtn.textContent = label;
  if (eBtn) eBtn.textContent = label;
}
document.querySelectorAll('.auth-mode-tab').forEach((b) => {
  b.addEventListener('click', () => setAuthMode(b.dataset.authMode));
});

document.querySelectorAll('.title-opt').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.title-opt').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    const hid = document.getElementById('signupTitle');
    if (hid) hid.value = b.dataset.signupTitle || 'Mr.';
  });
});

function readSignupProfileFields() {
  const box = document.getElementById('signupProfileFields');
  if (box && box.classList.contains('hidden')) {
    setAuthMode('signup');
    showAuthError('Please enter your Title (Mr./Ms.), Full Name, Date of Birth, and Gender to create your account.');
    document.getElementById('signupName')?.focus();
    return null;
  }
  const title = (document.getElementById('signupTitle')?.value || 'Mr.').trim();
  const name = (document.getElementById('signupName')?.value || '').trim();
  const dob = (document.getElementById('signupDob')?.value || '').trim();
  const gender = (document.getElementById('signupGender')?.value || '').trim();
  if (!name) {
    showAuthError('Please enter your Full Name.');
    document.getElementById('signupName')?.focus();
    return null;
  }
  if (!dob) {
    showAuthError('Please select your Date of Birth.');
    document.getElementById('signupDob')?.focus();
    return null;
  }
  if (!gender) {
    showAuthError('Please select your Gender.');
    document.getElementById('signupGender')?.focus();
    return null;
  }
  return { title, name, dob, gender };
}

document.getElementById('copyAccountIdBtn')?.addEventListener('click', () => {
  const txt = document.getElementById('userEmailLabel')?.textContent?.trim();
  if (!txt) return;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(txt).then(() => showToast('Account ID copied')).catch(() => showToast('Copied'));
  } else {
    showToast(txt);
  }
});

// Notifications Panel
function getAppNotifications() {
  const items = [];
  const today = new Date().toISOString().slice(0, 10);

  // Reminders: only show in notification panel when early alert time or final time has arrived
  const nowMs = Date.now();
  (data.reminders || []).forEach((r) => {
    const ts = computeReminderTimestamp(r);
    if (!ts) return;
    const beforeMin = Number(r.beforeMinutes) || 0;
    const earlyTs = beforeMin > 0 ? ts - beforeMin * 60 * 1000 : ts;
    if (nowMs >= ts) {
      items.push({
        id: 'rem_final_' + r.id,
        icon: '🔔',
        title: r.title || 'Reminder',
        sub: `Due now · ${r.date || ''} ${r.time || ''}`.trim(),
        go: 'Reminders',
      });
    } else if (beforeMin > 0 && nowMs >= earlyTs) {
      const minsLeft = Math.max(1, Math.ceil((ts - nowMs) / 60000));
      items.push({
        id: 'rem_early_' + r.id,
        icon: '⏰',
        title: `${r.title || 'Reminder'} (in ${minsLeft} min)`,
        sub: `Scheduled for ${r.time || ''}`,
        go: 'Reminders',
      });
    }
  });

  // Pending tasks
  const pendingTasks = (data.tasks || []).filter((t) => !t.done);
  if (pendingTasks.length) {
    items.push({
      id: 'tasks_pending_' + pendingTasks.length,
      icon: '✅',
      title: `${pendingTasks.length} pending ${pendingTasks.length === 1 ? 'task' : 'tasks'} in To-do`,
      sub: pendingTasks[0]?.title || 'Tap to view tasks',
      go: 'To-do',
    });
  }

  // Savings challenge nudge
  if ((data.savings || []).length < 365) {
    items.push({
      id: 'sav_nudge_' + today + '_' + (data.savings || []).length,
      icon: '🐷',
      title: `365-Days Challenge: ${data.savings.length}/365 completed`,
      sub: 'Tap to mark today\'s savings number',
      go: 'Savings',
    });
  }

  return items;
}

function getReadNotifSet() {
  try { return new Set(JSON.parse(localStorage.getItem('mdm_read_notifs') || '[]')); }
  catch (e) { return new Set(); }
}

function renderNotificationsPanel() {
  const badge = document.getElementById('notifBadge');
  const listEl = document.getElementById('notifList');
  const markBtn = document.getElementById('markNotifReadBtn');
  if (!badge || !listEl) return;

  const items = getAppNotifications();
  const readSet = getReadNotifSet();
  const visibleItems = items.filter((it) => !readSet.has(it.id));

  if (visibleItems.length > 0) {
    badge.textContent = visibleItems.length > 9 ? '9+' : String(visibleItems.length);
    badge.classList.remove('hidden');
    if (markBtn) markBtn.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
    if (markBtn) markBtn.classList.add('hidden');
  }

  if (!visibleItems.length) {
    listEl.innerHTML = '<div class="notif-empty">No notifications — you\'re all caught up! 🎉</div>';
    return;
  }

  listEl.innerHTML = visibleItems.map((it) => `
    <button type="button" class="notif-item" data-notif-id="${esc(it.id)}" data-go="${esc(it.go)}">
      <span class="notif-ic">${it.icon}</span>
      <span class="notif-body">
        <span class="notif-title">${esc(it.title)}</span>
        <span class="notif-sub">${esc(it.sub)}</span>
      </span>
    </button>
  `).join('');
}

const notifBtn = document.getElementById('notifBtn');
const notifPanel = document.getElementById('notifPanel');

notifBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  renderNotificationsPanel();
  notifPanel?.classList.toggle('hidden');
});

document.getElementById('markNotifReadBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const allIds = getAppNotifications().map((it) => it.id);
  try { localStorage.setItem('mdm_read_notifs', JSON.stringify(allIds)); } catch (err) {}
  renderNotificationsPanel();
  showToast('All notifications marked read');
});

document.addEventListener('click', (e) => {
  const nItem = e.target.closest('.notif-item');
  if (nItem) {
    const nid = nItem.dataset.notifId;
    if (nid) {
      const s = getReadNotifSet();
      s.add(nid);
      try { localStorage.setItem('mdm_read_notifs', JSON.stringify([...s])); } catch (err) {}
    }
    notifPanel?.classList.add('hidden');
    return;
  }
  if (notifPanel && !notifPanel.classList.contains('hidden') && !e.target.closest('.notif-wrap')) {
    notifPanel.classList.add('hidden');
  }
});

renderNotificationsPanel();


// Settings page actions
document.addEventListener('change', (e) => {
  if (e.target.id === 'defaultTabSelect') {
    try { localStorage.setItem('mdm_default_tab', e.target.value); } catch (err) {}
    showToast('Default opening screen saved');
  }
});

document.addEventListener('click', (e) => {
  if (e.target.id === 'resetNotifBtn') {
    try { localStorage.removeItem('mdm_read_notifs'); } catch (err) {}
    renderNotificationsPanel();
    showToast('Notifications restored');
  }
  if (e.target.id === 'openProfileFromSecBtn') {
    openAuthModal();
  }
  if (e.target.id === 'resetSavingsPinBtn') {
    if (confirm('Reset your Savings PIN? You will be asked to set a new PIN next time.')) {
      try { localStorage.removeItem('mdm_savings_pin_' + (currentUser?.uid || 'guest')); } catch (err) {}
      render();
      showToast('Savings PIN reset');
    }
  }
});


// =========================================================================
// 11. APP THEME (LIGHT / DARK / SYSTEM) & APP LOCK / BIOMETRICS TOGGLES
// =========================================================================
function isSavingsLockEnabled() {
  const raw = localStorage.getItem('myro_savings_lock');
  if (raw === null) return Boolean(currentUser);
  return raw === 'true';
}

function applyAppTheme(mode) {
  const chosen = ['light', 'dark', 'system'].includes(mode) ? mode : 'light';
  try { localStorage.setItem('myro_theme', chosen); } catch (e) {}
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = chosen === 'system' ? (prefersDark ? 'dark' : 'light') : chosen;
  document.documentElement.setAttribute('data-theme', resolved);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', resolved === 'dark' ? '#0f172a' : '#d8efff');
}

applyAppTheme(localStorage.getItem('myro_theme') || 'light');

if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if ((localStorage.getItem('myro_theme') || 'light') === 'system') {
      applyAppTheme('system');
    }
  });
}

document.addEventListener('click', (e) => {
  const themeBtn = e.target.closest('[data-set-theme]');
  if (themeBtn) {
    applyAppTheme(themeBtn.dataset.setTheme);
    document.querySelectorAll('.theme-opt').forEach((b) => b.classList.toggle('active', b === themeBtn));
    showToast(`Theme set to ${themeBtn.dataset.setTheme}`);
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'appLockToggle') {
    const nextVal = e.target.checked;
    if (nextVal) {
      e.target.checked = false;
      openAppLockSetupModal();
    } else {
      e.target.checked = true;
      verifySavingsUnlock('Disable App Lock', 'Verify fingerprint or PIN to disable App Lock', () => {
        try { localStorage.setItem('myro_app_lock', 'false'); } catch (err) {}
        render();
        showToast('App Lock disabled');
      });
    }
  }
  if (e.target.id === 'savingsLockToggle') {
    const nextVal = e.target.checked;
    try { localStorage.setItem('myro_savings_lock', nextVal ? 'true' : 'false'); } catch (err) {}
    showToast(nextVal ? 'Fingerprint / PIN lock enabled for Savings' : 'Fingerprint / PIN lock disabled for Savings');
  }
});

// Trigger App Lock screen on startup if enabled
function triggerAppUnlockPrompt() {
  const screen = document.getElementById('appLockScreen');
  if (!screen) return;
  verifySavingsUnlock('Unlock MYRO', 'Verify fingerprint or PIN to open MYRO', () => {
    screen.classList.add('hidden');
  });
}

document.getElementById('unlockAppBtn')?.addEventListener('click', triggerAppUnlockPrompt);

if (localStorage.getItem('myro_app_lock') === 'true') {
  document.getElementById('appLockScreen')?.classList.remove('hidden');
  setTimeout(triggerAppUnlockPrompt, 300);
}


// =========================================================================
// 12. CUSTOM REPEAT, APP LOCK METHOD SETUP & SUGGESTION BOX EMAIL
// =========================================================================
const MYRO_CONTACT_EMAIL = 'v.mobistore@gmail.com'; // <-- Replace with your Gmail ID to receive suggestions



// App Lock Setup Modal (Phone Lock vs Custom PIN)
function openAppLockSetupModal() {
  const modal = document.getElementById('appLockSetupModal');
  if (!modal) return;
  document.getElementById('appLockChoiceView')?.classList.remove('hidden');
  document.getElementById('customPinSetupForm')?.classList.add('hidden');
  const errEl = document.getElementById('appLockSetupError');
  if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }
  modal.classList.remove('hidden');
}

function closeAppLockSetupModal() {
  document.getElementById('appLockSetupModal')?.classList.add('hidden');
}

document.getElementById('closeAppLockSetupModal')?.addEventListener('click', closeAppLockSetupModal);
document.getElementById('appLockSetupModal')?.addEventListener('click', (e) => {
  if (e.target.id === 'appLockSetupModal') closeAppLockSetupModal();
});

document.addEventListener('click', (e) => {
  if (e.target.id === 'changeLockMethodBtn') {
    openAppLockSetupModal();
  }
});

document.getElementById('choosePhoneLockBtn')?.addEventListener('click', () => {
  closeAppLockSetupModal();
  verifySavingsUnlock('Enable Phone Lock', 'Verify your phone fingerprint, PIN, or password', () => {
    try {
      localStorage.setItem('myro_lock_type', 'phone');
      localStorage.setItem('myro_app_lock', 'true');
    } catch (err) {}
    render();
    showToast('App Lock enabled (Phone Lock)');
  }, 'phone');
});

document.getElementById('chooseCustomPinBtn')?.addEventListener('click', () => {
  document.getElementById('appLockChoiceView')?.classList.add('hidden');
  const form = document.getElementById('customPinSetupForm');
  if (form) {
    form.reset();
    form.classList.remove('hidden');
    form.elements.pin1?.focus();
  }
});

document.getElementById('backToLockChoiceBtn')?.addEventListener('click', () => {
  document.getElementById('customPinSetupForm')?.classList.add('hidden');
  document.getElementById('appLockChoiceView')?.classList.remove('hidden');
});

document.getElementById('customPinSetupForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const p1 = String(fd.get('pin1') || '').trim();
  const p2 = String(fd.get('pin2') || '').trim();
  const errEl = document.getElementById('appLockSetupError');
  if (p1.length < 4 || p1.length > 6 || !/^\d+$/.test(p1)) {
    if (errEl) { errEl.textContent = 'PIN must be 4 to 6 digits.'; errEl.classList.remove('hidden'); }
    return;
  }
  if (p1 !== p2) {
    if (errEl) { errEl.textContent = 'PINs do not match. Try again.'; errEl.classList.remove('hidden'); }
    return;
  }
  const pinKey = 'mdm_savings_pin_' + (currentUser?.uid || 'guest');
  try {
    localStorage.setItem(pinKey, p1);
    localStorage.setItem('myro_lock_type', 'custom');
    localStorage.setItem('myro_app_lock', 'true');
  } catch (err) {}
  closeAppLockSetupModal();
  render();
  showToast('Custom PIN saved & App Lock enabled');
});

// Populate contact email display & handle Suggestion Box submit (Enter or Send button)
const origRenderFn = render;
render = function() {
  origRenderFn();
  const emailSpan = document.getElementById('contactEmailDisplay');
  if (emailSpan) emailSpan.textContent = MYRO_CONTACT_EMAIL;
};

document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'suggestionForm') return;
  e.preventDefault();
  const inp = document.getElementById('suggestionInput');
  const btn = document.getElementById('sendSuggestionBtn');
  const msg = String(inp?.value || '').trim();
  if (!msg) return;

  if (!MYRO_CONTACT_EMAIL || MYRO_CONTACT_EMAIL.includes('YOUR_EMAIL')) {
    showToast('Set your email ID in app.js (MYRO_CONTACT_EMAIL) first');
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
  try {
    const res = await fetch('https://formsubmit.co/ajax/' + encodeURIComponent(MYRO_CONTACT_EMAIL), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        _subject: 'MYRO App Suggestion',
        message: msg,
        user: currentUser?.email || 'Guest'
      })
    });
    if (res.ok) {
      if (inp) inp.value = '';
      showToast('Suggestion sent! Thank you.');
    } else {
      throw new Error('Failed');
    }
  } catch (err) {
    window.location.href = `mailto:${encodeURIComponent(MYRO_CONTACT_EMAIL)}?subject=${encodeURIComponent('MYRO App Suggestion')}&body=${encodeURIComponent(msg)}`;
    showToast('Opening email app...');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Send Suggestion'; }
  }
});


// =========================================================================
// 13. FORGOT PIN RESET FLOW & NATIVE ANDROID / WEB REMINDER ALERTS
// =========================================================================
document.getElementById('forgotPinBtn')?.addEventListener('click', () => {
  const openResetPinForm = () => {
    closeSavingsUnlockModal();
    openAppLockSetupModal();
    document.getElementById('appLockChoiceView')?.classList.add('hidden');
    const form = document.getElementById('customPinSetupForm');
    if (form) {
      form.reset();
      form.classList.remove('hidden');
      form.elements.pin1?.focus();
    }
    showToast('Create a new 4–6 digit PIN');
  };

  if (window.AndroidBridge && typeof window.AndroidBridge.authenticateBiometric === 'function') {
    closeSavingsUnlockModal();
    verifySavingsUnlock('Reset Custom PIN', 'Verify with phone fingerprint or screen lock to reset your PIN', openResetPinForm, 'phone');
  } else {
    if (confirm('Forgot your PIN? Tap OK to reset and set a new 4–6 digit PIN.')) {
      const pinKey = 'mdm_savings_pin_' + (currentUser?.uid || 'guest');
      try {
        localStorage.removeItem(pinKey);
        localStorage.removeItem('mdm_savings_pin_guest');
      } catch (err) {}
      openResetPinForm();
    }
  }
});

// Native Android & Web Reminder Alert Scheduling
function computeReminderTimestamp(rem) {
  if (!rem || !rem.date) return null;
  const timeStr = rem.time || '09:00';
  const dt = new Date(`${rem.date}T${timeStr}:00`);
  if (isNaN(dt.getTime())) return null;
  return dt.getTime();
}

function scheduleReminderAlert(rem) {
  const ts = computeReminderTimestamp(rem);
  if (!ts) return;
  const beforeMin = Number(rem.beforeMinutes) || 0;
  if (window.AndroidBridge && typeof window.AndroidBridge.scheduleReminder === 'function') {
    window.AndroidBridge.scheduleReminder(
      String(rem.id),
      String(rem.title || 'MYRO Reminder'),
      ts,
      String(rem.repeat || 'Does not repeat'),
      beforeMin
    );
    showToast(beforeMin > 0 ? `Alerts set: ${beforeMin} min before & exact time 🔔` : 'Exact reminder alert set 🔔');
  } else if ('Notification' in window) {
    if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    const now = Date.now();
    if (beforeMin > 0) {
      const earlyDelay = (ts - beforeMin * 60000) - now;
      if (earlyDelay > 0 && earlyDelay < 2147483647) {
        setTimeout(() => {
          renderNotificationsPanel();
          if (Notification.permission === 'granted') {
            new Notification(`Upcoming Reminder (${beforeMin} min)`, { body: `${rem.title} in ${beforeMin} minutes`, icon: './icon-192.png' });
          } else {
            showToast(`⏰ ${rem.title} in ${beforeMin} min`);
          }
        }, earlyDelay);
      }
    }
    const finalDelay = ts - now;
    if (finalDelay > 0 && finalDelay < 2147483647) {
      setTimeout(() => {
        renderNotificationsPanel();
        if (Notification.permission === 'granted') {
          new Notification('MYRO Reminder', { body: rem.title || 'Reminder', icon: './icon-192.png' });
        } else {
          showToast('🔔 Reminder: ' + (rem.title || ''));
        }
      }, finalDelay);
    }
  }
}

function cancelReminderAlert(id) {
  if (window.AndroidBridge && typeof window.AndroidBridge.cancelReminder === 'function') {
    window.AndroidBridge.cancelReminder(String(id));
  }
}

// Re-schedule any future reminders on app launch & refresh notification panel every 30s
(function syncFutureReminders() {
  const now = Date.now();
  (data.reminders || []).forEach((r) => {
    const ts = computeReminderTimestamp(r);
    if (ts && ts > now) {
      const beforeMin = Number(r.beforeMinutes) || 0;
      if (window.AndroidBridge && typeof window.AndroidBridge.scheduleReminder === 'function') {
        window.AndroidBridge.scheduleReminder(
          String(r.id),
          String(r.title || 'MYRO Reminder'),
          ts,
          String(r.repeat || 'Does not repeat'),
          beforeMin
        );
      }
    }
  });
  setInterval(() => {
    if (typeof renderNotificationsPanel === 'function') renderNotificationsPanel();
  }, 30000);
})();


// =========================================================================
// 14. ALL-CATEGORY PHONE NOTIFICATIONS (SAVINGS TOMORROW-ONWARDS, TO-DO, WAGES)
// =========================================================================
function getTomorrowAtTimeMillis(timeStr) {
  const [hh, mm] = String(timeStr || '09:00').split(':').map((x) => parseInt(x, 10) || 0);
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hh, mm, 0, 0);
  return d.getTime();
}

function scheduleDailySavingsNotification(showMsg = false) {
  if (localStorage.getItem('myro_notif_savings') === 'false') {
    cancelReminderAlert('daily_savings_challenge');
    return;
  }
  if (!data.savings || data.savings.length === 0 || data.savings.length >= 365) {
    cancelReminderAlert('daily_savings_challenge');
    return;
  }
  const timeStr = localStorage.getItem('myro_savings_notif_time') || '09:00';
  const tomorrowMs = getTomorrowAtTimeMillis(timeStr);
  const title = `365-Days Savings Reminder (${data.savings.length}/365 done) — Tap to mark today's number!`;
  if (window.AndroidBridge && typeof window.AndroidBridge.scheduleReminder === 'function') {
    window.AndroidBridge.scheduleReminder('daily_savings_challenge', title, tomorrowMs, 'Daily', 0);
    if (showMsg && !localStorage.getItem('myro_sav_notif_announced')) {
      try { localStorage.setItem('myro_sav_notif_announced', '1'); } catch (e) {}
      showToast(`Daily savings reminder set from tomorrow at ${timeStr} 🔔`);
    }
  }
}

function scheduleTaskNotification(task) {
  if (localStorage.getItem('myro_notif_todo') === 'false') return;
  if (!task || task.done || !task.date) return;
  const timeStr = task.time || '09:00';
  const dt = new Date(`${task.date}T${timeStr}:00`);
  if (isNaN(dt.getTime()) || dt.getTime() <= Date.now()) return;
  if (window.AndroidBridge && typeof window.AndroidBridge.scheduleReminder === 'function') {
    window.AndroidBridge.scheduleReminder('todo_' + task.id, `To-do Due: ${task.title}`, dt.getTime(), 'Does not repeat', 0);
  }
}

function scheduleDailyWagesNotification() {
  if (localStorage.getItem('myro_notif_wages') !== 'true') {
    cancelReminderAlert('daily_wages_nudge');
    return;
  }
  const tomorrowEvening = getTomorrowAtTimeMillis('20:00');
  if (window.AndroidBridge && typeof window.AndroidBridge.scheduleReminder === 'function') {
    window.AndroidBridge.scheduleReminder('daily_wages_nudge', 'Log your daily spends & wages in MYRO 💵', tomorrowEvening, 'Daily', 0);
  }
}

document.addEventListener('change', (e) => {
  if (e.target.id === 'notifSavingsToggle') {
    try { localStorage.setItem('myro_notif_savings', e.target.checked ? 'true' : 'false'); } catch (err) {}
    if (e.target.checked) scheduleDailySavingsNotification(false);
    else cancelReminderAlert('daily_savings_challenge');
    showToast(e.target.checked ? 'Daily Savings notifications enabled 🔔' : 'Daily Savings notifications disabled');
  }
  if (e.target.id === 'notifTodoToggle') {
    try { localStorage.setItem('myro_notif_todo', e.target.checked ? 'true' : 'false'); } catch (err) {}
    if (e.target.checked) (data.tasks || []).forEach(scheduleTaskNotification);
    else (data.tasks || []).forEach((t) => cancelReminderAlert('todo_' + t.id));
    showToast(e.target.checked ? 'To-do due alerts enabled 🔔' : 'To-do due alerts disabled');
  }
  if (e.target.id === 'notifWagesToggle') {
    try { localStorage.setItem('myro_notif_wages', e.target.checked ? 'true' : 'false'); } catch (err) {}
    scheduleDailyWagesNotification();
    showToast(e.target.checked ? 'Daily Spends reminder enabled (8:00 PM) 🔔' : 'Daily Spends reminder disabled');
  }
  if (e.target.id === 'savingsNotifTimeInput') {
    try { localStorage.setItem('myro_savings_notif_time', e.target.value || '09:00'); } catch (err) {}
    scheduleDailySavingsNotification(false);
    showToast(`Daily Savings reminder time set to ${e.target.value || '09:00'} 🔔`);
  }
});

document.addEventListener('click', (e) => {
  if (e.target.id === 'allowAllNotifBtn') {
    if (window.AndroidBridge && typeof window.AndroidBridge.requestNotificationPermission === 'function') {
      window.AndroidBridge.requestNotificationPermission();
    } else if ('Notification' in window) {
      Notification.requestPermission().then((perm) => {
        showToast(perm === 'granted' ? 'Notifications enabled 🔔' : 'Notification permission not granted');
      });
    } else {
      showToast('Notifications enabled');
    }
    scheduleDailySavingsNotification(false);
    (data.tasks || []).forEach(scheduleTaskNotification);
    scheduleDailyWagesNotification();
  }
});

// Sync all category notifications on launch
(function syncCategoryNotificationsOnLaunch() {
  if (data.savings && data.savings.length > 0 && data.savings.length < 365) {
    scheduleDailySavingsNotification(false);
  }
  (data.tasks || []).forEach(scheduleTaskNotification);
  scheduleDailyWagesNotification();
})();
