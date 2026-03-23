/**
 * ui.js – UI rendering and interaction
 */

const UI = (() => {
  let clipboardTimer = null;
  let revealTimers   = {};

  // ── Screens ───────────────────────────────────────────────────────────────

  function showLockScreen(isFirstTime = false) {
    document.getElementById('lock-screen').classList.remove('hidden');
    document.getElementById('dashboard-screen').classList.add('hidden');

    const title    = document.getElementById('lock-title');
    const subtitle = document.getElementById('lock-subtitle');
    const btn      = document.getElementById('unlock-btn');
    const conf     = document.getElementById('confirm-password-group');

    if (isFirstTime) {
      title.textContent    = '🔐 Create Your Vault';
      subtitle.textContent = 'Set a strong master password to protect your credentials.';
      btn.textContent      = 'Create Vault';
      conf.classList.remove('hidden');
    } else {
      title.textContent    = '🔐 Password Vault';
      subtitle.textContent = 'Enter your master password to unlock the vault.';
      btn.textContent      = 'Unlock';
      conf.classList.add('hidden');
    }

    setTimeout(() => document.getElementById('master-password').focus(), 100);
  }

  function showDashboard() {
    document.getElementById('lock-screen').classList.add('hidden');
    document.getElementById('dashboard-screen').classList.remove('hidden');
    updateStats();
    renderEntries();
  }

  // ── Stats ─────────────────────────────────────────────────────────────────

  function updateStats() {
    try {
      const stats = vault.getStats();
      document.getElementById('stat-total').textContent    = stats.total;
      document.getElementById('stat-weak').textContent     = stats.weakPasswords;
      const cats = Object.keys(stats.categories).length;
      document.getElementById('stat-cats').textContent     = cats;
    } catch { /* locked */ }
  }

  // ── Entry Cards ───────────────────────────────────────────────────────────

  function getCategoryIcon(category) {
    const icons = {
      'Work':       '💼', 'Social':   '💬', 'Banking':  '🏦',
      'Email':      '📧', 'Shopping': '🛒', 'Gaming':   '🎮',
      'Developer':  '💻', 'Health':   '🏥',
    };
    return icons[category] || '🔑';
  }

  function getStrengthBadge(password) {
    if (!password) return '';
    const s = CryptoEngine.evaluateStrength(password);
    return `<span class="strength-badge" style="background:${s.color}22;color:${s.color};border-color:${s.color}40">${s.label}</span>`;
  }

  function renderEntries(filter = '') {
    const container = document.getElementById('entries-container');
    const empty     = document.getElementById('empty-state');
    let entries;
    try { entries = vault.getEntries(filter); } catch { return; }

    container.innerHTML = '';

    if (!entries.length) {
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    entries.forEach(entry => {
      const card = document.createElement('div');
      card.className   = 'entry-card';
      card.dataset.id  = entry.id;
      const initials   = (entry.site || '?')[0].toUpperCase();
      const strength   = getStrengthBadge(entry.password);
      const icon       = getCategoryIcon(entry.category);
      const updated    = entry.updatedAt ? new Date(entry.updatedAt).toLocaleDateString() : '';

      card.innerHTML = `
        <div class="entry-header">
          <div class="entry-avatar">${initials}</div>
          <div class="entry-meta">
            <div class="entry-title">${escHtml(entry.site || 'Untitled')}</div>
            <div class="entry-sub">${icon} ${escHtml(entry.category || 'General')} · ${escHtml(entry.username || '')}</div>
          </div>
          <div class="entry-actions">
            <button class="icon-btn edit-btn"   title="Edit"   onclick="App.editEntry('${entry.id}')">✏️</button>
            <button class="icon-btn delete-btn" title="Delete" onclick="App.confirmDelete('${entry.id}')">🗑️</button>
          </div>
        </div>
        <div class="entry-body">
          <div class="field-row">
            <span class="field-label">Password</span>
            <div class="field-value-wrap">
              <span class="field-value password-mask" id="pw-${entry.id}">••••••••••••</span>
              <button class="icon-btn reveal-btn" id="reveal-${entry.id}" title="Reveal" onclick="UI.toggleReveal('${entry.id}', '${escAttr(entry.password)}')">👁️</button>
              <button class="icon-btn copy-btn"   title="Copy password" onclick="UI.copyToClipboard('${escAttr(entry.password)}', this)">📋</button>
            </div>
          </div>
          ${entry.url ? `<div class="field-row"><span class="field-label">URL</span><a class="field-link" href="${escAttr(entry.url)}" target="_blank" rel="noopener">${escHtml(entry.url)}</a></div>` : ''}
          ${entry.notes ? `<div class="field-row"><span class="field-label">Notes</span><span class="field-value">${escHtml(entry.notes)}</span></div>` : ''}
          <div class="entry-footer">
            ${strength}
            <span class="entry-date">Updated: ${updated}</span>
          </div>
        </div>`;
      container.appendChild(card);
    });
  }

  // ── Protected Reveal ──────────────────────────────────────────────────────

  function toggleReveal(id, password) {
    const span = document.getElementById(`pw-${id}`);
    const btn  = document.getElementById(`reveal-${id}`);
    const isHidden = span.classList.contains('password-mask');

    if (isHidden) {
      span.textContent = password;
      span.classList.remove('password-mask');
      span.classList.add('password-visible');
      btn.textContent = '🙈';
      // Auto-hide after 15 seconds
      clearTimeout(revealTimers[id]);
      revealTimers[id] = setTimeout(() => toggleReveal(id, password), 15000);
    } else {
      span.textContent = '••••••••••••';
      span.classList.add('password-mask');
      span.classList.remove('password-visible');
      btn.textContent = '👁️';
      clearTimeout(revealTimers[id]);
      delete revealTimers[id];
    }
  }

  // ── Clipboard ─────────────────────────────────────────────────────────────

  async function copyToClipboard(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      const orig = btn.textContent;
      btn.textContent = '✅';
      showToast('Copied! Clipboard clears in 30s.', 'success');

      clearTimeout(clipboardTimer);
      clipboardTimer = setTimeout(async () => {
        try { await navigator.clipboard.writeText(''); } catch {}
        showToast('Clipboard cleared.', 'info');
      }, 30000);

      setTimeout(() => { btn.textContent = orig; }, 2000);
    } catch {
      showToast('Copy failed — try manually.', 'error');
    }
  }

  // ── Toasts ────────────────────────────────────────────────────────────────

  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('visible'));
    setTimeout(() => {
      toast.classList.remove('visible');
      setTimeout(() => toast.remove(), 400);
    }, 3500);
  }

  // ── Modal ─────────────────────────────────────────────────────────────────

  function showModal(entry = null) {
    const modal   = document.getElementById('entry-modal');
    const form    = document.getElementById('entry-form');
    const title   = document.getElementById('modal-title');

    form.reset();
    document.getElementById('entry-id').value = '';
    document.getElementById('pw-strength-bar').style.width  = '0%';
    document.getElementById('pw-strength-bar').style.background = '#334155';
    document.getElementById('pw-strength-label').textContent = '';

    if (entry) {
      title.textContent = 'Edit Credential';
      document.getElementById('entry-id').value       = entry.id;
      document.getElementById('entry-site').value     = entry.site     || '';
      document.getElementById('entry-username').value = entry.username || '';
      document.getElementById('entry-password').value = entry.password || '';
      document.getElementById('entry-url').value      = entry.url      || '';
      document.getElementById('entry-category').value = entry.category || 'Work';
      document.getElementById('entry-notes').value    = entry.notes    || '';
      updateStrengthUI(entry.password || '');
    } else {
      title.textContent = 'Add Credential';
    }

    modal.style.display = 'flex';
    requestAnimationFrame(() => modal.classList.add('visible'));
    setTimeout(() => document.getElementById('entry-site').focus(), 100);
  }

  function hideModal() {
    const modal = document.getElementById('entry-modal');
    modal.classList.remove('visible');
    setTimeout(() => { modal.style.display = 'none'; }, 260);
  }

  function updateStrengthUI(password) {
    const s    = CryptoEngine.evaluateStrength(password);
    const pct  = (s.score / 4) * 100;
    const bar  = document.getElementById('pw-strength-bar');
    const lbl  = document.getElementById('pw-strength-label');
    bar.style.width      = `${pct}%`;
    bar.style.background = s.color;
    lbl.textContent      = password ? s.label : '';
    lbl.style.color      = s.color;
  }

  // ── Confirm Dialog ────────────────────────────────────────────────────────

  function showConfirm(message, onConfirm) {
    const overlay = document.getElementById('confirm-overlay');
    document.getElementById('confirm-message').textContent = message;
    overlay.style.display = 'flex';
    requestAnimationFrame(() => overlay.classList.add('visible'));

    const yes = document.getElementById('confirm-yes');
    const no  = document.getElementById('confirm-no');
    const cleanup = () => {
      overlay.classList.remove('visible');
      setTimeout(() => { overlay.style.display = 'none'; }, 260);
      yes.replaceWith(yes.cloneNode(true));
      no.replaceWith(no.cloneNode(true));
    };
    document.getElementById('confirm-yes').addEventListener('click', () => { cleanup(); onConfirm(); }, { once: true });
    document.getElementById('confirm-no').addEventListener('click',  cleanup, { once: true });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  function escHtml(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function escAttr(str) {
    return String(str).replace(/'/g,'&#39;').replace(/"/g,'&quot;');
  }

  return {
    showLockScreen, showDashboard, renderEntries, updateStats,
    toggleReveal, copyToClipboard, showToast,
    showModal, hideModal, updateStrengthUI,
    showConfirm,
  };
})();
