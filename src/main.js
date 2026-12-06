import './styles.css';
import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';

const root = document.querySelector('#app');
const configured = ['apiKey', 'authDomain', 'projectId', 'appId'].every((key) =>
  typeof firebaseConfig[key] === 'string' && firebaseConfig[key].trim().length > 0,
);
let auth;
let db;
let records = [];
let recordUnsubscribe;
let authUnsubscribe;
let toastTimer;
let authMode = 'login';
let accessError = '';
let inactivityTimer;
let inactivityKey = '';
let lastActivityAt = 0;
let lastActivitySaveAt = 0;
let authMessage = '';
const INACTIVITY_LIMIT_MS = 30 * 60 * 1000;
const ACTIVITY_EVENTS = ['click', 'keydown', 'mousemove', 'pointerdown', 'scroll', 'touchstart'];

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function showToast(message) {
  document.querySelector('.toast')?.remove();
  const element = document.createElement('div');
  element.className = 'toast';
  element.setAttribute('role', 'status');
  element.textContent = message;
  document.body.append(element);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => element.remove(), 4200);
}

function configScreen() {
  root.innerHTML = `
    <header class="topbar"><div class="brand"><div class="brand-mark">SIM</div><div class="brand-name">SIM <span>/ REGISTRO</span></div></div><div class="topbar-note"><span class="status-dot" style="background:#e0a458"></span> CONFIGURACIÓN PENDIENTE</div></header>
    <main>
      <section class="panel setup-card">
        <div class="eyebrow">Tu inventario, sincronizado</div>
        <h1>Conecta tu proyecto de Firebase</h1>
        <p class="lead">La página está lista como prototipo, pero todavía no tiene un proyecto de base de datos conectado. Los registros no se guardarán hasta completar estos pasos.</p>
        <div class="notice" style="margin-top:22px"><strong>Necesitarás:</strong> un proyecto de Firebase en el plan Spark, una app web de Firebase y el objeto de configuración del SDK web. Esa configuración identifica tu proyecto; no compartas una clave de cuenta de servicio.</div>
        <ol>
          <li>En <a href="https://console.firebase.google.com/" target="_blank" rel="noreferrer">Firebase Console</a>, crea un proyecto y añade una aplicación web.</li>
          <li>En <strong>Authentication → Sign-in method</strong>, activa <strong>Correo electrónico/contraseña</strong>.</li>
          <li>En <strong>Firestore Database</strong>, crea la base de datos. Las reglas seguras están en <code>firestore.rules</code> dentro del proyecto.</li>
          <li>En <strong>Configuración del proyecto → Tus apps</strong>, copia el objeto de configuración del SDK web. Luego compárteme esos campos públicos para conectar la página.</li>
          <li>Tras registrar las cuentas que usarán el inventario, agrega sus UID autorizados a las reglas de Firestore. Así nadie más, aunque cree una cuenta, verá los números.</li>
        </ol>
        <div class="notice"><strong>Importante:</strong> No pongas un PIN o PUK en el inventario. La primera versión solo guarda ID, número, estado y ubicación física.</div>
        <div class="setup-links"><a class="button button-primary" href="https://console.firebase.google.com/" target="_blank" rel="noreferrer">Abrir Firebase Console</a><a class="button button-quiet" href="https://firebase.google.com/docs/web/setup" target="_blank" rel="noreferrer">Guía de configuración web</a></div>
      </section>
      <footer><span>SIM / REGISTRO · Inventario privado</span><span>Los datos todavía no están conectados</span></footer>
    </main>`;
}

function authScreen(error = '', initialEmail = '') {
  const isSignup = authMode === 'signup';
  root.innerHTML = `
    <header class="topbar"><div class="brand"><div class="brand-mark">SIM</div><div class="brand-name">SIM <span>/ REGISTRO</span></div></div><div class="topbar-note"><span class="status-dot"></span> INVENTARIO PRIVADO</div></header>
    <main><div class="auth-wrap"><section class="panel auth-card">
      <div class="eyebrow">Control de inventario · Colombia</div>
      <h1>${isSignup ? 'Crea tu acceso' : 'Inicia sesión'}</h1>
      <p class="lead">Consulta los números y ubicaciones de tus SIM desde tus dispositivos autorizados.</p>
      ${error ? `<div class="notice error auth-notice" role="alert">${escapeHtml(error)}</div>` : ''}
      <form class="form-grid" id="auth-form">
        <div class="field"><label for="email">Correo electrónico</label><input id="email" name="email" type="email" autocomplete="email" required placeholder="tu@correo.com" value="${escapeHtml(initialEmail)}" /></div>
        <div class="field"><label for="password">Contraseña</label><input id="password" name="password" type="password" autocomplete="${isSignup ? 'new-password' : 'current-password'}" minlength="6" required placeholder="Mínimo 6 caracteres" /></div>
        <button class="button button-primary" type="submit">${isSignup ? 'Crear cuenta' : 'Entrar al inventario'}</button>
      </form>
      ${isSignup ? '<button class="button button-quiet auth-existing-button" id="switch-auth" type="button">Ya tengo cuenta · Iniciar sesión</button>' : '<p class="form-foot"><button class="link-button" id="reset-password" type="button">Recuperar acceso / olvidé mi contraseña</button></p><p class="form-foot">¿Es tu primera vez? <button class="link-button" id="switch-auth" type="button">Crea una cuenta</button></p>'}
      <p class="form-foot">Las cuentas nuevas deben ser autorizadas por el propietario en las reglas de Firebase.</p>
    </section></div><footer><span>SIM / REGISTRO · Inventario privado</span><span>Conexión cifrada de Firebase</span></footer></main>`;
  document.querySelector('#auth-form').addEventListener('submit', handleAuthSubmit);
  document.querySelector('#switch-auth').addEventListener('click', () => {
    const email = document.querySelector('#email').value.trim();
    authMode = isSignup ? 'login' : 'signup';
    authScreen('', email);
  });
  document.querySelector('#reset-password')?.addEventListener('click', handlePasswordReset);
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const email = String(form.get('email') || '').trim();
  const password = String(form.get('password') || '');
  const submit = event.currentTarget.querySelector('button[type="submit"]');
  submit.disabled = true;
  submit.textContent = 'Un momento…';
  try {
    if (authMode === 'signup') {
      await createUserWithEmailAndPassword(auth, email, password);
      showToast('Cuenta creada. Si no aparece el inventario, el propietario debe autorizar tu UID en las reglas.');
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (error) {
    if (error.code === 'auth/email-already-in-use') {
      authMode = 'login';
      authScreen('Esta cuenta ya existe en Firebase. No necesitas registrarte otra vez: inicia sesión con este correo o usa “Recuperar acceso” si olvidaste la contraseña.', email);
      return;
    }
    const message = ({
      'auth/invalid-credential': 'Correo o contraseña incorrectos.',
      'auth/invalid-email': 'Escribe un correo válido.',
      'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
      'auth/too-many-requests': 'Se hicieron muchos intentos. Espera un momento y vuelve a probar.',
      'auth/network-request-failed': 'No se pudo conectar. Revisa tu conexión a internet.',
      'auth/operation-not-allowed': 'El acceso con correo/contraseña aún no está activado en Firebase Authentication.',
    })[error.code] || 'No fue posible acceder. Revisa la configuración de Firebase y vuelve a intentar.';
    authScreen(message, email);
  }
}

async function handlePasswordReset() {
  const email = document.querySelector('#email').value.trim();
  if (!email) { showToast('Escribe primero tu correo y luego toca “Olvidé mi contraseña”.'); return; }
  try {
    await sendPasswordResetEmail(auth, email);
    showToast('Si existe una cuenta para ese correo, Firebase enviará el enlace de restablecimiento.');
  } catch (error) {
    showToast(error.code === 'auth/invalid-email' ? 'Escribe un correo válido.' : 'No se pudo enviar el enlace. Revisa la configuración de Firebase.');
  }
}

function readLastActivity(key) {
  try { return Number(localStorage.getItem(key)) || 0; }
  catch { return 0; }
}

function stopInactivityMonitor(clearSaved = true) {
  window.clearTimeout(inactivityTimer);
  ACTIVITY_EVENTS.forEach((name) => document.removeEventListener(name, recordActivity));
  window.removeEventListener('storage', handleActivityStorage);
  window.removeEventListener('pagehide', persistActivityOnHide);
  document.removeEventListener('visibilitychange', persistActivityOnHide);
  if (clearSaved && inactivityKey) {
    try { localStorage.removeItem(inactivityKey); } catch { /* localStorage puede no estar disponible */ }
  }
  inactivityKey = '';
  lastActivityAt = 0;
  lastActivitySaveAt = 0;
}

function armInactivityTimer() {
  window.clearTimeout(inactivityTimer);
  const remaining = INACTIVITY_LIMIT_MS - (Date.now() - lastActivityAt);
  if (remaining <= 0) {
    void expireInactivitySession();
    return;
  }
  inactivityTimer = window.setTimeout(expireInactivitySession, remaining);
}

function recordActivity() {
  if (!auth?.currentUser || !inactivityKey) return;
  const now = Date.now();
  lastActivityAt = now;
  if (now - lastActivitySaveAt >= 60_000) {
    try { localStorage.setItem(inactivityKey, String(now)); } catch { /* el timeout sigue activo en esta pestaña */ }
    lastActivitySaveAt = now;
  }
  armInactivityTimer();
}

function persistActivityOnHide() {
  if (!auth?.currentUser || !inactivityKey || !lastActivityAt) return;
  try { localStorage.setItem(inactivityKey, String(lastActivityAt)); } catch { /* el timeout de la pestaña sigue activo */ }
  lastActivitySaveAt = lastActivityAt;
}

function handleActivityStorage(event) {
  if (event.key !== inactivityKey) return;
  const sharedTime = Number(event.newValue) || 0;
  if (sharedTime > lastActivityAt) {
    lastActivityAt = sharedTime;
    armInactivityTimer();
  }
}

async function expireInactivitySession() {
  if (!auth?.currentUser || !inactivityKey) return;
  const sharedTime = readLastActivity(inactivityKey);
  if (sharedTime > lastActivityAt) lastActivityAt = sharedTime;
  if (Date.now() - lastActivityAt < INACTIVITY_LIMIT_MS) {
    armInactivityTimer();
    return;
  }
  const expiredKey = inactivityKey;
  authMessage = 'La sesión se cerró por seguridad después de 30 minutos sin actividad.';
  stopInactivityMonitor(false);
  try {
    await signOut(auth);
    try { localStorage.removeItem(expiredKey); } catch { /* la sesión de Firebase ya se cerró */ }
  } catch {
    authMessage = '';
    startInactivityMonitor(auth.currentUser);
    showToast('No se pudo cerrar la sesión. Comprueba tu conexión.');
  }
}

function startInactivityMonitor(user) {
  stopInactivityMonitor(false);
  inactivityKey = `simregistro:lastActivity:${user.uid}`;
  const now = Date.now();
  const savedTime = readLastActivity(inactivityKey);
  if (savedTime && now - savedTime >= INACTIVITY_LIMIT_MS) {
    authMessage = 'La sesión se cerró por seguridad después de 30 minutos sin actividad.';
    void signOut(auth).catch(() => showToast('No se pudo cerrar la sesión. Comprueba tu conexión.'));
    return false;
  }
  lastActivityAt = savedTime && savedTime <= now ? savedTime : now;
  lastActivitySaveAt = savedTime || 0;
  if (!savedTime) {
    try { localStorage.setItem(inactivityKey, String(now)); } catch { /* el timeout funciona mientras esta pestaña esté abierta */ }
    lastActivitySaveAt = now;
  }
  ACTIVITY_EVENTS.forEach((name) => document.addEventListener(name, recordActivity, { passive: true }));
  window.addEventListener('storage', handleActivityStorage);
  window.addEventListener('pagehide', persistActivityOnHide);
  document.addEventListener('visibilitychange', persistActivityOnHide);
  armInactivityTimer();
  return true;
}

function dashboard() {
  const availableCount = records.filter((record) => (record.availability || 'available') === 'available').length;
  const busyCount = records.filter((record) => (record.availability || 'available') === 'busy').length;
  root.innerHTML = `
    <header class="topbar"><div class="brand"><div class="brand-mark">SIM</div><div class="brand-name">SIM <span>/ REGISTRO</span></div></div><div class="topbar-note"><span class="status-dot"></span> INVENTARIO PRIVADO · EN LÍNEA</div></header>
    <main>
      <section class="page-heading"><div><div class="eyebrow">Archivo nocturno · Tarjetas SIM</div><h1>Tu inventario, bajo control.</h1><p class="lead">Cada número en su lugar. Busca por ID, compara la etiqueta física y encuentra la SIM que necesitas.</p></div><div class="heading-actions"><button class="button button-quiet" id="export-csv" type="button">Exportar CSV</button><button class="button button-primary" id="add-record" type="button">＋ Registrar SIM</button></div></section>
      <section class="metrics" aria-label="Resumen del inventario">
        <div class="metric"><span class="metric-label">Total de SIM</span><strong class="metric-value">${records.length}</strong></div>
        <div class="metric"><span class="metric-label">Disponibles</span><strong class="metric-value available-value">${availableCount}</strong></div>
        <div class="metric"><span class="metric-label">Ocupadas</span><strong class="metric-value busy-value">${busyCount}</strong></div>
      </section>
      ${accessError ? `<div class="notice error uid-help" role="alert"><strong>La cuenta inició sesión, pero no tiene permiso para ver el inventario.</strong><br/>Copia este UID y pide al propietario que lo agregue a la lista permitida de <code>firestore.rules</code>: <code>${escapeHtml(auth.currentUser.uid)}</code><br/><button class="button button-small" style="margin-top:10px" id="copy-uid" type="button">Copiar UID</button></div>` : ''}
      <section class="toolbar"><label class="searchbox"><span class="search-icon" aria-hidden="true">⌕</span><input id="search" type="search" placeholder="Buscar por ID, número o ubicación…" autocomplete="off" aria-label="Buscar por ID, número o ubicación" /></label><select class="filter-select" id="filter-availability" aria-label="Filtrar por disponibilidad"><option value="all">Todas las SIM</option><option value="available">Solo disponibles</option><option value="busy">Solo ocupadas</option></select></section>
      <section class="list-wrap"><div class="list-head"><span>ID</span><span>Número</span><span>Disponibilidad</span><span>Ubicación física</span><span>Ubicación virtual</span><span></span></div><div id="record-list" aria-live="polite"></div></section>
      <div class="user-strip"><span class="user-address">Sesión: ${escapeHtml(auth.currentUser.email || 'cuenta autorizada')} · cierre tras 30 min inactivo</span><button class="link-button" id="copy-session-uid" type="button">Copiar UID</button><button class="link-button" id="logout" type="button">Cerrar sesión</button></div>
      <footer><span>SIM / REGISTRO · Inventario privado</span><span>No se guardan PIN ni PUK</span></footer>
    </main>
    <dialog class="dialog" id="record-dialog"><div class="dialog-inner"><div class="dialog-head"><div><div class="eyebrow" id="dialog-eyebrow">Nueva etiqueta</div><h2 id="dialog-title">Registrar una SIM</h2></div><button class="close-button" id="close-dialog" type="button" aria-label="Cerrar">×</button></div><form id="record-form"><div class="form-grid"><div class="field"><label for="phone">Número telefónico</label><input id="phone" name="phone" type="tel" maxlength="32" required placeholder="+57 310 333 0000" /></div><div class="field"><label for="availability">Disponibilidad</label><select id="availability" name="availability"><option value="available">Disponible</option><option value="busy">Ocupada</option></select></div><div class="field"><label for="status">Estado de la línea</label><select id="status" name="status"><option value="active">Activa</option><option value="inactive">Inactiva</option></select></div><div class="field"><label for="location">Ubicación física <span style="color:#8f9ba8;font-weight:400">· opcional</span></label><input id="location" name="location" maxlength="120" placeholder="Caja azul · cajón 2" /></div><div class="field"><label for="virtual-location">Ubicación virtual <span style="color:#8f9ba8;font-weight:400">· opcional</span></label><input id="virtual-location" name="virtualLocation" maxlength="120" placeholder="WhatsApp · Telegram · cuenta de trabajo" /><small class="field-help">Anota solo el servicio o uso asociado; no guardes contraseñas, OTP, PIN ni PUK.</small></div></div><div class="notice" id="next-id-note" style="margin-top:16px">El ID se asigna automáticamente y no se reutiliza.</div><div class="dialog-actions"><button class="button button-quiet" id="cancel-dialog" type="button">Cancelar</button><button class="button button-primary" id="save-record" type="submit">Guardar SIM</button></div></form></div></dialog>`;

  document.querySelector('#add-record').addEventListener('click', () => openRecordDialog());
  document.querySelector('#close-dialog').addEventListener('click', closeRecordDialog);
  document.querySelector('#cancel-dialog').addEventListener('click', closeRecordDialog);
  document.querySelector('#record-dialog').addEventListener('click', (event) => { if (event.target === event.currentTarget) closeRecordDialog(); });
  document.querySelector('#record-form').addEventListener('submit', saveRecord);
  document.querySelector('#search').addEventListener('input', renderRecordList);
  document.querySelector('#filter-availability').addEventListener('change', renderRecordList);
  document.querySelector('#logout').addEventListener('click', () => signOut(auth));
  document.querySelector('#export-csv').addEventListener('click', exportCsv);
  document.querySelector('#copy-uid')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(auth.currentUser.uid); showToast('UID copiado.'); }
    catch { showToast(`UID: ${auth.currentUser.uid}`); }
  });
  document.querySelector('#copy-session-uid').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(auth.currentUser.uid); showToast('UID de la cuenta copiado.'); }
    catch { showToast(`UID de la cuenta: ${auth.currentUser.uid}`); }
  });
  renderRecordList();
}

function renderRecordList() {
  const container = document.querySelector('#record-list');
  if (!container) return;
  if (accessError) {
    container.innerHTML = `<div class="empty"><div class="empty-mark">UID</div><h2>Falta autorizar esta cuenta</h2><p>El propietario debe agregar el UID anterior a las reglas de Firestore. Después, vuelve a cargar la página.</p></div>`;
    return;
  }
  const term = document.querySelector('#search').value.trim().toLowerCase();
  const availability = document.querySelector('#filter-availability').value;
  const filtered = records.filter((record) => {
    const matchesTerm = !term || record.id.toLowerCase().includes(term) || record.phone.toLowerCase().includes(term) || (record.location || '').toLowerCase().includes(term) || (record.virtualLocation || '').toLowerCase().includes(term);
    return matchesTerm && (availability === 'all' || (record.availability || 'available') === availability);
  });
  if (!records.length) {
    container.innerHTML = `<div class="empty"><div class="empty-mark">001</div><h2>Tu inventario empieza aquí</h2><p>Registra una SIM para obtener su ID permanente. Pon el mismo ID en la etiqueta física y vuelve aquí cuando necesites localizar el número.</p></div>`;
    return;
  }
  if (!filtered.length) {
    container.innerHTML = `<div class="empty"><div class="empty-mark">⌕</div><h2>No hay coincidencias</h2><p>Prueba otra búsqueda o cambia el filtro de estado.</p></div>`;
    return;
  }
  container.innerHTML = filtered.map((record) => `
    <article class="record-row">
      <span class="record-id">${escapeHtml(record.id)}</span>
      <span class="record-phone">${escapeHtml(record.phone)}</span>
      <span class="record-state"><span class="pill ${((record.availability || 'available') === 'available') ? 'available' : 'busy'}">${((record.availability || 'available') === 'available') ? 'Disponible' : 'Ocupada'}</span><span class="line-status">Línea ${record.status === 'inactive' ? 'inactiva' : 'activa'}</span></span>
      <span class="record-location">${escapeHtml(record.location || 'Sin ubicación')}</span>
      <span class="record-virtual-location">${escapeHtml(record.virtualLocation || 'Sin ubicación virtual')}</span>
      <span class="row-action"><button class="button button-small" data-edit="${escapeHtml(record.id)}" type="button">Editar</button></span>
    </article>`).join('');
  container.querySelectorAll('[data-edit]').forEach((button) => button.addEventListener('click', () => {
    const record = records.find((item) => item.id === button.dataset.edit);
    if (record) openRecordDialog(record);
  }));
}

function openRecordDialog(record = null) {
  const dialog = document.querySelector('#record-dialog');
  document.querySelector('#dialog-eyebrow').textContent = record ? `ID permanente · ${record.id}` : 'Nueva etiqueta';
  document.querySelector('#dialog-title').textContent = record ? 'Editar SIM' : 'Registrar una SIM';
  document.querySelector('#phone').value = record?.phone || '';
  document.querySelector('#availability').value = record?.availability || 'available';
  document.querySelector('#status').value = record?.status || 'active';
  document.querySelector('#location').value = record?.location || '';
  document.querySelector('#virtual-location').value = record?.virtualLocation || '';
  document.querySelector('#next-id-note').textContent = record ? `El ID ${record.id} no cambiará al guardar.` : 'El ID se asigna automáticamente y no se reutiliza.';
  document.querySelector('#save-record').textContent = record ? 'Guardar cambios' : 'Guardar SIM';
  document.querySelector('#record-form').dataset.editId = record?.id || '';
  dialog.showModal();
  document.querySelector('#phone').focus();
}

function closeRecordDialog() { document.querySelector('#record-dialog')?.close(); }

async function saveRecord(event) {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const phone = String(form.get('phone') || '').trim();
  const availability = String(form.get('availability') || 'available');
  const status = String(form.get('status') || 'active');
  const location = String(form.get('location') || '').trim();
  const virtualLocation = String(form.get('virtualLocation') || '').trim();
  if (!phone) { showToast('Escribe el número de la SIM.'); return; }
  const saveButton = document.querySelector('#save-record');
  saveButton.disabled = true;
  saveButton.textContent = 'Guardando…';
  try {
    const editId = formElement.dataset.editId;
    if (editId) {
      await updateDoc(doc(db, 'sims', editId), { phone, status, availability, location, virtualLocation, updatedAt: serverTimestamp() });
      showToast(`Se actualizó la SIM ${editId}.`);
    } else {
      const sequenceRef = doc(db, 'meta', 'sequence');
      const nextRecord = await runTransaction(db, async (transaction) => {
        const sequenceSnapshot = await transaction.get(sequenceRef);
        const current = sequenceSnapshot.exists() ? Number(sequenceSnapshot.data().value) || 0 : 0;
        const next = current + 1;
        const id = String(next).padStart(3, '0');
        const recordRef = doc(db, 'sims', id);
        transaction.set(sequenceRef, { value: next, updatedAt: serverTimestamp() });
        transaction.set(recordRef, { id, phone, status, availability, location, virtualLocation, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        return id;
      });
      showToast(`SIM guardada con el ID ${nextRecord}. Etiqueta la tarjeta con ese mismo ID.`);
    }
    closeRecordDialog();
  } catch (error) {
    const message = error.code === 'permission-denied'
      ? 'Firebase rechazó el cambio. Si ya ves el inventario, actualiza y publica las reglas actuales de firestore.rules: deben aceptar el campo “availability”. El UID solo se debe agregar si la lectura del inventario también está bloqueada.'
      : 'No se pudo guardar. Comprueba tu conexión y que las reglas de Firestore estén instaladas.';
    showToast(message);
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = formElement.dataset.editId ? 'Guardar cambios' : 'Guardar SIM';
  }
}

function exportCsv() {
  if (!records.length) { showToast('No hay registros para exportar.'); return; }
  const csvValue = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const rows = [['ID', 'Número', 'Disponibilidad', 'Estado de la línea', 'Ubicación física', 'Ubicación virtual'], ...records.map((record) => [record.id, record.phone, (record.availability || 'available') === 'available' ? 'Disponible' : 'Ocupada', record.status === 'inactive' ? 'Inactiva' : 'Activa', record.location, record.virtualLocation])];
  const csv = '\ufeff' + rows.map((row) => row.map(csvValue).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.download = 'inventario-sim.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}

function startRecordSubscription() {
  recordUnsubscribe?.();
  accessError = '';
  records = [];
  dashboard();
  document.querySelector('#record-list').innerHTML = '<div class="loading">Cargando inventario…</div>';
  const recordsQuery = query(collection(db, 'sims'), orderBy('createdAt', 'asc'));
  recordUnsubscribe = onSnapshot(recordsQuery, (snapshot) => {
    records = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    const previousSearch = document.querySelector('#search')?.value || '';
    const previousFilter = document.querySelector('#filter-availability')?.value || 'all';
    dashboard();
    document.querySelector('#search').value = previousSearch;
    document.querySelector('#filter-availability').value = previousFilter;
    renderRecordList();
  }, (error) => {
    if (error.code === 'permission-denied') {
      accessError = 'permission-denied';
      dashboard();
    } else {
      showToast('No se pudo cargar el inventario. Comprueba la conexión y la configuración de Firestore.');
    }
  });
}

if (!configured) {
  configScreen();
} else {
  try {
    const firebaseApp = initializeApp(firebaseConfig);
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);
    root.innerHTML = '<div class="loading">Conectando con Firebase…</div>';
    authUnsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        if (startInactivityMonitor(user)) startRecordSubscription();
      }
      else {
        stopInactivityMonitor(true);
        recordUnsubscribe?.();
        records = [];
        accessError = '';
        authScreen(authMessage);
        authMessage = '';
      }
    }, () => authScreen('No fue posible comprobar tu sesión. Vuelve a cargar la página.'));
  } catch (error) {
    console.error('Error al iniciar Firebase:', error);
    configScreen();
  }
}

window.addEventListener('beforeunload', () => { recordUnsubscribe?.(); authUnsubscribe?.(); });
