/**
 * vault.js – Vault data management
 * Handles CRUD operations, persistence to localStorage, and backup I/O.
 */

class VaultManager {
  constructor() {
    this._key        = null;   // CryptoKey (in-memory only)
    this._masterPw   = null;   // kept only for re-encrypt on save
    this._entries    = [];
    this._salt       = null;
    this._isUnlocked = false;
  }

  get isUnlocked() { return this._isUnlocked; }
  get entryCount()  { return this._entries.length; }

  /** First-time setup OR unlock with existing vault */
  async initialize(masterPassword) {
    const stored = localStorage.getItem('vault_data');

    if (!stored) {
      // Brand-new vault
      this._entries    = [];
      this._masterPw   = masterPassword;
      this._isUnlocked = true;
      await this.save(); // write empty encrypted vault
      return;
    }

    const payload = JSON.parse(stored);
    try {
      const plain      = await CryptoEngine.decryptVault(masterPassword, payload.salt, payload.iv, payload.ciphertext);
      this._entries    = JSON.parse(plain);
      this._salt       = payload.salt;
      this._masterPw   = masterPassword;
      this._isUnlocked = true;
    } catch {
      throw new Error('WRONG_PASSWORD');
    }
  }

  /** Encrypt and persist to localStorage */
  async save() {
    const plain   = JSON.stringify(this._entries);
    const payload = await CryptoEngine.encryptVault(this._masterPw, plain);
    if (!this._salt) this._salt = payload.salt;
    localStorage.setItem('vault_data', JSON.stringify(payload));
    localStorage.setItem('vault_meta', JSON.stringify({
      count:   this._entries.length,
      updated: new Date().toISOString(),
    }));
  }

  /** Lock – clear sensitive data from memory */
  lock() {
    this._masterPw   = null;
    this._entries    = [];
    this._salt       = null;
    this._isUnlocked = false;
  }

  /** Returns true if a vault already exists in storage */
  static hasExistingVault() {
    return !!localStorage.getItem('vault_data');
  }

  /** Reset everything (danger: data loss if wrong password confirmed) */
  static wipeVault() {
    localStorage.removeItem('vault_data');
    localStorage.removeItem('vault_meta');
  }

  // ── CRUD ──────────────────────────────────────────────────────────────────

  _guard() {
    if (!this._isUnlocked) throw new Error('Vault is locked');
  }

  async addEntry(entry) {
    this._guard();
    const newEntry = {
      id:       crypto.randomUUID(),
      ...entry,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this._entries.push(newEntry);
    await this.save();
    return newEntry;
  }

  async updateEntry(id, updates) {
    this._guard();
    const idx = this._entries.findIndex(e => e.id === id);
    if (idx === -1) throw new Error('Entry not found');
    this._entries[idx] = { ...this._entries[idx], ...updates, updatedAt: new Date().toISOString() };
    await this.save();
    return this._entries[idx];
  }

  async deleteEntry(id) {
    this._guard();
    this._entries = this._entries.filter(e => e.id !== id);
    await this.save();
  }

  getEntries(filter = '') {
    this._guard();
    if (!filter) return [...this._entries];
    const q = filter.toLowerCase();
    return this._entries.filter(e =>
      (e.site     || '').toLowerCase().includes(q) ||
      (e.username || '').toLowerCase().includes(q) ||
      (e.category || '').toLowerCase().includes(q) ||
      (e.notes    || '').toLowerCase().includes(q)
    );
  }

  getEntry(id) {
    this._guard();
    return this._entries.find(e => e.id === id);
  }

  // ── Backup I/O ─────────────────────────────────────────────────────────────

  async exportBackup() {
    this._guard();
    const raw     = localStorage.getItem('vault_data');
    const payload = { version: 1, exported: new Date().toISOString(), vault: JSON.parse(raw) };
    const blob    = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url     = URL.createObjectURL(blob);
    const a       = document.createElement('a');
    a.href        = url;
    a.download    = `vault-backup-${new Date().toISOString().slice(0,10)}.vault`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async importBackup(file) {
    const text    = await file.text();
    const payload = JSON.parse(text);
    if (!payload.vault) throw new Error('Invalid backup file');
    // Verify we can decrypt with the current master password
    try {
      const plain   = await CryptoEngine.decryptVault(this._masterPw, payload.vault.salt, payload.vault.iv, payload.vault.ciphertext);
      const entries = JSON.parse(plain);
      // Merge (skip duplicates by id)
      const existing = new Set(this._entries.map(e => e.id));
      let imported = 0;
      for (const entry of entries) {
        if (!existing.has(entry.id)) { this._entries.push(entry); imported++; }
      }
      await this.save();
      return imported;
    } catch {
      throw new Error('Cannot decrypt backup — wrong master password or corrupt file');
    }
  }

  // ── Statistics ─────────────────────────────────────────────────────────────

  getStats() {
    this._guard();
    const categories = {};
    let weak = 0;
    for (const e of this._entries) {
      const cat = e.category || 'Uncategorized';
      categories[cat] = (categories[cat] || 0) + 1;
      if (e.password) {
        const strength = CryptoEngine.evaluateStrength(e.password);
        if (strength.score < 2) weak++;
      }
    }
    return { total: this._entries.length, categories, weakPasswords: weak };
  }
}

// Singleton
const vault = new VaultManager();
