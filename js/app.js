/**
 * app.js – Application controller
 * Bootstraps the app, wires all events, manages inactivity auto-lock.
 */

const App = (() => {
  const INACTIVITY_TIMEOUT = 5 * 60 * 1000; // 5 minutes
  let inactivityTimer = null;
  let isFirstTime     = false;

  // ── Bootstrap ─────────────────────────────────────────────────────────────

  function init() {
    isFirstTime = !VaultManager.hasExistingVault();
    UI.showLockScreen(isFirstTime);
    wireEvents();
    document.getElementById('app-version').textContent = new Date().getFullYear();
  }

  // ── Events ────────────────────────────────────────────────────────────────

  function wireEvents() {
    // Unlock / create vault
    document.getElementById('unlock-btn').addEventListener('click', handleUnlock);
    document.getElementById('master-password').addEventListener('keydown', e => {
      if (e.key === 'Enter') handleUnlock();
    });
    document.getElementById('confirm-password').addEventListener('keydown', e => {
      if (e.key === 'Enter') handleUnlock();
    });

    // Toggle password visibility on lock screen
    document.getElementById('toggle-master-vis').addEventListener('click', () => toggleInputVis('master-password', 'toggle-master-vis'));
    document.getElementById('toggle-confirm-vis').addEventListener('click', () => toggleInputVis('confirm-password', 'toggle-confirm-vis'));

    // Dashboard
    document.getElementById('add-entry-btn').addEventListener('click', () => UI.showModal());
    document.getElementById('lock-btn').addEventListener('click', lockVault);
    document.getElementById('search-input').addEventListener('input', e => UI.renderEntries(e.target.value));
    document.getElementById('export-btn').addEventListener('click', handleExport);
    document.getElementById('import-btn').addEventListener('click', () => document.getElementById('import-file-input').click());
    document.getElementById('import-file-input').addEventListener('change', handleImport);

    // Modal – save (both click on button AND form submit as fallback)
    document.getElementById('entry-form').addEventListener('submit', e => { e.preventDefault(); handleSaveEntry(e); });
    document.getElementById('save-entry-btn').addEventListener('click', handleSaveEntry);
    document.getElementById('modal-close').addEventListener('click', UI.hideModal);
    document.getElementById('modal-cancel').addEventListener('click', UI.hideModal);
    document.getElementById('entry-password').addEventListener('input', e => UI.updateStrengthUI(e.target.value));
    document.getElementById('toggle-entry-pw-vis').addEventListener('click', () => toggleInputVis('entry-password', 'toggle-entry-pw-vis'));
    document.getElementById('generate-pw-btn').addEventListener('click', handleGeneratePassword);

    // Password generator options
    ['gen-length','gen-upper','gen-lower','gen-numbers','gen-symbols'].forEach(id => {
      document.getElementById(id).addEventListener('change', handleGeneratePassword);
    });

    // Reset vault
    document.getElementById('reset-vault-btn').addEventListener('click', () => {
      UI.showConfirm('⚠️ This will permanently delete all saved passwords. Are you sure?', () => {
        VaultManager.wipeVault();
        lockVault();
        isFirstTime = true;
        UI.showLockScreen(true);
        UI.showToast('Vault has been reset.', 'info');
      });
    });

    // Close modal on backdrop click
    document.getElementById('entry-modal').addEventListener('click', e => {
      if (e.target === document.getElementById('entry-modal')) UI.hideModal();
    });

    // Activity tracking for auto-lock
    ['mousemove','keydown','click','scroll','touchstart'].forEach(evt =>
      document.addEventListener(evt, resetInactivityTimer, { passive: true })
    );
  }

  // ── Inactivity Auto-lock ──────────────────────────────────────────────────

  function resetInactivityTimer() {
    clearTimeout(inactivityTimer);
    if (!vault.isUnlocked) return;
    inactivityTimer = setTimeout(() => {
      lockVault();
      UI.showToast('Vault locked due to inactivity.', 'info');
    }, INACTIVITY_TIMEOUT);
  }

  // ── Unlock / Lock ─────────────────────────────────────────────────────────

  async function handleUnlock() {
    const btn      = document.getElementById('unlock-btn');
    const pw       = document.getElementById('master-password').value;
    const confirm  = document.getElementById('confirm-password').value;
    const errEl    = document.getElementById('lock-error');

    errEl.textContent = '';

    if (!pw) { errEl.textContent = 'Please enter your master password.'; return; }

    if (isFirstTime) {
      if (pw.length < 8) { errEl.textContent = 'Master password must be at least 8 characters.'; return; }
      if (pw !== confirm) { errEl.textContent = 'Passwords do not match.'; return; }
    }

    btn.disabled    = true;
    btn.textContent = 'Unlocking…';

    try {
      await vault.initialize(pw);
      isFirstTime = false;
      document.getElementById('master-password').value = '';
      document.getElementById('confirm-password').value = '';
      UI.showDashboard();
      resetInactivityTimer();
      if (vault.entryCount === 0) {
        UI.showToast('Welcome! Your vault is empty. Add your first credential.', 'info');
      } else {
        UI.showToast(`Vault unlocked. ${vault.entryCount} credential(s) loaded.`, 'success');
      }
    } catch (err) {
      if (err.message === 'WRONG_PASSWORD') {
        errEl.textContent = '❌ Wrong master password. Try again.';
        document.getElementById('master-password').select();
      } else {
        errEl.textContent = 'Unexpected error: ' + err.message;
      }
    } finally {
      btn.disabled    = false;
      btn.textContent = isFirstTime ? 'Create Vault' : 'Unlock';
    }
  }

  function lockVault() {
    clearTimeout(inactivityTimer);
    vault.lock();
    UI.showLockScreen(false);
  }

  // ── Save Entry ────────────────────────────────────────────────────────────

  async function handleSaveEntry(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (e && e.stopPropagation) e.stopPropagation();

    const id = document.getElementById('entry-id').value;
    const entry = {
      site:     document.getElementById('entry-site').value.trim(),
      username: document.getElementById('entry-username').value.trim(),
      password: document.getElementById('entry-password').value,
      url:      document.getElementById('entry-url').value.trim(),
      category: document.getElementById('entry-category').value,
      notes:    document.getElementById('entry-notes').value.trim(),
    };

    if (!entry.site)     { UI.showToast('Site name is required.', 'error'); return; }
    if (!entry.password) { UI.showToast('Password is required.',  'error'); return; }

    try {
      if (id) {
        await vault.updateEntry(id, entry);
        UI.showToast('Credential updated.', 'success');
      } else {
        await vault.addEntry(entry);
        UI.showToast('Credential saved.', 'success');
      }
      UI.hideModal();
      UI.renderEntries(document.getElementById('search-input').value);
      UI.updateStats();
    } catch (err) {
      console.error('Save error:', err);
      UI.showToast('Error saving: ' + err.message, 'error');
    }
  }

  // ── Edit / Delete ─────────────────────────────────────────────────────────

  function editEntry(id) {
    const entry = vault.getEntry(id);
    if (entry) UI.showModal(entry);
  }

  function confirmDelete(id) {
    const entry = vault.getEntry(id);
    if (!entry) return;
    UI.showConfirm(`Delete "${entry.site}"? This cannot be undone.`, async () => {
      await vault.deleteEntry(id);
      UI.renderEntries(document.getElementById('search-input').value);
      UI.updateStats();
      UI.showToast('Credential deleted.', 'info');
    });
  }

  // ── Generate Password ─────────────────────────────────────────────────────

  function handleGeneratePassword() {
    const len     = parseInt(document.getElementById('gen-length').value) || 16;
    const upper   = document.getElementById('gen-upper').checked;
    const lower   = document.getElementById('gen-lower').checked;
    const numbers = document.getElementById('gen-numbers').checked;
    const symbols = document.getElementById('gen-symbols').checked;
    const pw      = CryptoEngine.generatePassword(len, { upper, lower, numbers, symbols });
    document.getElementById('entry-password').value = pw;
    document.getElementById('gen-length-display').textContent = len;
    UI.updateStrengthUI(pw);
  }

  // ── Export / Import ───────────────────────────────────────────────────────

  async function handleExport() {
    try {
      await vault.exportBackup();
      UI.showToast('Encrypted backup downloaded.', 'success');
    } catch (err) {
      UI.showToast('Export failed: ' + err.message, 'error');
    }
  }

  async function handleImport(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const count = await vault.importBackup(file);
      UI.renderEntries();
      UI.updateStats();
      UI.showToast(`Imported ${count} new credential(s).`, 'success');
    } catch (err) {
      UI.showToast('Import failed: ' + err.message, 'error');
    }
  }

  // ── Helper ────────────────────────────────────────────────────────────────

  function toggleInputVis(inputId, btnId) {
    const input = document.getElementById(inputId);
    const btn   = document.getElementById(btnId);
    if (input.type === 'password') { input.type = 'text';     btn.textContent = '🙈'; }
    else                           { input.type = 'password'; btn.textContent = '👁️'; }
  }

  // ── Public ────────────────────────────────────────────────────────────────

  return { init, editEntry, confirmDelete };
})();

document.addEventListener('DOMContentLoaded', App.init);
