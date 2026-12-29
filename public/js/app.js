import { renderHome } from './pages/home.index.js';
import { renderSavings } from './pages/savings.index.js';
import { renderTodo } from './pages/todo.index.js';
import { renderNotes } from './pages/notes.index.js';
import { renderWages } from './pages/wages.index.js';
import { renderReminders } from './pages/reminders.index.js';
import { renderMonthlyTables } from './pages/monthly-tables.index.js';
import { renderCustomTables } from './pages/custom-tables.index.js';
import { renderReports } from './pages/reports.index.js';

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
  deleteUser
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
    name: typeof src.name === 'string' ? src.name : '',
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
let page = 'Home';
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
  const authBtn = $('#authBtn');
  const online = navigator.onLine;

  if (currentUser) {
    const labelName = (data.profile?.name || '').trim().split(/\s+/)[0];
    const avatarUrl = getEffectiveAvatarUrl(currentUser, null);
    const btnKey = `${currentUser.uid}|${labelName}|${avatarUrl.length}:${avatarUrl.slice(0, 32)}:${avatarUrl.slice(-16)}`;
    if (btnKey !== lastHeaderBtnKey) {
      lastHeaderBtnKey = btnKey;
      authBtn.classList.add('with-avatar');
      const av = document.createElement('span');
      av.className = 'hdr-avatar';
      fillAvatarEl(av, currentUser, null);
      const lbl = document.createElement('span');
      lbl.textContent = labelName ? labelName.slice(0, 14) : 'Account';
      authBtn.innerHTML = '';
      authBtn.appendChild(av);
      authBtn.appendChild(lbl);
    }

    if (online) {
      badge.className = 'badge';
      badge.textContent = 'CLOUD SYNC ON';
    } else {
      badge.className = 'badge offline';
      badge.textContent = 'OFFLINE · WILL SYNC';
    }
  } else {
    if (lastHeaderBtnKey !== '__GUEST__') {
      lastHeaderBtnKey = '__GUEST__';
      authBtn.classList.remove('with-avatar');
      authBtn.textContent = 'Sign In / Login';
    }
    badge.className = online ? 'badge guest' : 'badge offline';
    badge.textContent = online ? 'GUEST · DEVICE ONLY' : 'OFFLINE · GUEST MODE';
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

    const pf = $('#profileForm');
    if (pf) {
      pf.elements.name.value = data.profile?.name || '';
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

let mobileSubmitMode = 'signin';
document.querySelectorAll('#mobileAuthForm button[data-mobile-mode]').forEach((btn) => {
  btn.addEventListener('click', () => { mobileSubmitMode = btn.dataset.mobileMode; });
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
    if (mobileSubmitMode === 'signup') {
      justCreatedAccount = true;
      await createUserWithEmailAndPassword(auth, syntheticEmail, password);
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

let emailSubmitMode = 'signin';
document.querySelectorAll('#emailAuthForm button[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => { emailSubmitMode = btn.dataset.mode; });
});

$('#emailAuthForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!checkFirebaseReady()) return;
  showAuthError('');
  const fd = new FormData(e.target);
  const email = fd.get('email').trim();
  const password = fd.get('password');

  try {
    if (emailSubmitMode === 'signup') {
      justCreatedAccount = true;
      await createUserWithEmailAndPassword(auth, email, password);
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
    name: String(fd.get('name') || '').trim(),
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
  const ok = confirm('Permanently delete your My Daily Manager account and ALL cloud-synced data? This cannot be undone. (Export a backup first if needed.)');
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
const pages = ['Home', 'Savings', 'To-do', 'Notes', 'Daily Wages', 'Reminders', 'Monthly Tables', 'Custom Tables', 'Reports'];

function nav() {
  $('#tabs').innerHTML = pages.map((p) => `<button class="tab ${page === p ? 'active' : ''}" data-page="${p}">${p}</button>`).join('');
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
  const exportAttr = isMonthly ? `data-export-monthly="${t.id}"` : `data-export-table="${t.id}"`;
  const delTableAttr = isMonthly ? `data-del-monthly="${t.id}"` : `data-del-table="${t.id}"`;
  const delRowAttr = isMonthly ? 'data-del-monthly-row' : 'data-del-row';
  const colsSummary = `<p class="muted" style="margin:0 0 8px">Columns: ${t.columns.map(esc).join(' · ')}</p>`;
  const formHtml = `<form ${formAttr}><div class="fields">${t.columns.map((c, i) => `<div><label>${esc(c)}</label><input name="c${i}" placeholder="${esc(c)}"></div>`).join('')}</div><div class="actions"><button class="primary">Add row</button><button type="button" class="edit-btn" data-edit-table="${kind}:${t.id}">Edit Table</button><button type="button" class="ghost" ${exportAttr}>Export CSV</button><button type="button" class="danger" ${delTableAttr}>Delete table</button></div></form>`;
  const rowsHtml = t.rows.length
    ? `<div class="tablewrap"><table><tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join('')}<th class="action-col">Action</th></tr>${t.rows.map((r, i) => `<tr>${t.columns.map((c, j) => `<td>${esc(r[j] || '')}</td>`).join('')}<td class="action-cell"><div class="row-actions"><button type="button" class="edit-btn" data-edit-row="${kind}:${t.id}:${i}">Edit</button><button type="button" class="danger" ${delRowAttr}="${t.id}:${i}">Delete</button></div></td></tr>`).join('')}</table></div>`
    : '<p class="muted">No rows yet.</p>';
  return colsSummary + formHtml + rowsHtml;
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
  form.elements.work.value = w.work || '';
  form.elements.amount.value = w.amount ?? '';
  setSelectWithFallback(form.elements.status, w.status || 'Received');
  $('#wageEditSub').textContent = `${w.date || 'No date'} · ${w.session || 'Session'}`;
  $('#wageEditModal').classList.remove('hidden');
  form.elements.work.focus();
}

function closeWageEditModal() {
  wageEditId = null;
  $('#wageEditModal').classList.add('hidden');
}

function download(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function backup() {
  download('my-daily-manager-backup.json', JSON.stringify(data, null, 2), 'application/json');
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
  let p = e.target.closest('[data-page]')?.dataset.page; if (p) { flushCloudSync(); page = p; render(); return; }
  p = e.target.closest('[data-go]')?.dataset.go; if (p) { flushCloudSync(); page = p; render(); return; }
  if (e.target.id === 'clearSavingsBtn') {
    if (!data.savings.length) return;
    if (confirm('Clear all marked savings numbers and restart the 365-Day challenge from the beginning?')) {
      data.savings = [];
      if (!syncSavingsDOM()) render();
      save();
    }
    return;
  }
  const saveBtn = e.target.closest('[data-save]');
  if (saveBtn) {
    const n = +saveBtn.dataset.save;
    const isRemoving = data.savings.includes(n);
    data.savings = isRemoving ? data.savings.filter((x) => x !== n) : [...data.savings, n];
    // Instant DOM update first (zero full-page rebuild, zero scroll jump)
    saveBtn.classList.toggle('done', !isRemoving);
    saveBtn.setAttribute('aria-pressed', !isRemoving ? 'true' : 'false');
    const totalEl = $('#savingsTotalVal');
    const countEl = $('#savingsCountVal');
    const clearBtn = $('#clearSavingsBtn');
    if (totalEl) totalEl.textContent = money(data.savings.reduce((s, x) => s + Number(x), 0));
    if (countEl) countEl.textContent = `${data.savings.length}/365`;
    if (clearBtn) {
      clearBtn.disabled = data.savings.length === 0;
      clearBtn.style.opacity = data.savings.length ? '' : '.5';
      clearBtn.style.cursor = data.savings.length ? '' : 'not-allowed';
    }
    // Persist locally immediately and debounce cloud sync by 300ms for smooth rapid tapping
    save({ debounceCloud: 300 });
    return;
  }
  let id = e.target.closest('[data-del-task]')?.dataset.delTask; if (id) { data.tasks = data.tasks.filter((x) => x.id != id); save(); render(); return; }
  id = e.target.closest('[data-del-note]')?.dataset.delNote; if (id) { data.notes = data.notes.filter((x) => x.id != id); save(); render(); return; }
  id = e.target.closest('[data-edit-wage]')?.dataset.editWage;
  if (id) { openWageEditModal(id); return; }
  id = e.target.closest('[data-del-wage]')?.dataset.delWage; if (id) { data.wages = data.wages.filter((x) => x.id != id); save(); render(); return; }
  id = e.target.closest('[data-del-rem]')?.dataset.delRem; if (id) { data.reminders = data.reminders.filter((x) => x.id != id); save(); render(); return; }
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
    if (t) t.done = e.target.checked;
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
  if (['emailAuthForm', 'mobileAuthForm', 'profileForm', 'tableEditForm', 'rowEditForm', 'wageEditForm'].includes(e.target.id)) return;
  e.preventDefault();
  const f = e.target;
  const d = Object.fromEntries(new FormData(f).entries());
  if (f.id === 'taskForm') data.tasks.unshift({ id: Date.now(), ...d, done: false });
  if (f.id === 'noteForm') data.notes.unshift({ id: Date.now(), ...d });
  if (f.id === 'wageForm') data.wages.unshift({ id: Date.now(), ...d });
  if (f.id === 'remForm') data.reminders.unshift({ id: Date.now(), ...d });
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