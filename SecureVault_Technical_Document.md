# SecureVault — Technical Design & Functional Documentation

**Project:** SecureVault Password Manager  
**Version:** 1.0  
**Date:** March 2026  
**Author:** Software Engineering Assignment 1  
**Classification:** Internal Technical Reference

---

## Table of Contents

1. [Problem Statement](#1-problem-statement)
2. [Solution Overview](#2-solution-overview)
3. [Architecture](#3-architecture)
4. [Security Model](#4-security-model)
5. [Module Reference](#5-module-reference)
   - 5.1 [crypto.js — Cryptographic Engine](#51-cryptojs--cryptographic-engine)
   - 5.2 [vault.js — Vault Data Manager](#52-vaultjs--vault-data-manager)
   - 5.3 [ui.js — UI Rendering Layer](#53-uijs--ui-rendering-layer)
   - 5.4 [app.js — Application Controller](#54-appjs--application-controller)
6. [Data Flow](#6-data-flow)
7. [UI/UX Design System](#7-uiux-design-system)
8. [Feature Reference](#8-feature-reference)
9. [File Structure](#9-file-structure)

---

## 1. Problem Statement

Organisations routinely manage dozens of unique credentials across systems, portals, and internal tools. Without a dedicated password manager, employees resort to:

- Storing passwords in plain-text files or spreadsheets
- Reusing simple, weak passwords across multiple services
- Writing passwords on physical notes or whiteboards

Enterprise solutions such as **BitLocker** (Microsoft disk encryption) or **CyberArk** (enterprise privileged-access management) require active licensing, IT-administered infrastructure, and organisational buy-in—none of which is available in lean or personal/SME contexts.

### Root Cause (Framework Analysis)
Using the **PDCA (Plan-Do-Check-Act)** cycle:

| Phase | Finding |
|-------|---------|
| **Plan** | No budget allocated for a licensed credential store |
| **Do** | Employees improvise with insecure alternatives |
| **Check** | Audit reveals credential exposure risk |
| **Act** | A zero-cost, self-contained encrypted vault is required |

---

## 2. Solution Overview

**SecureVault** is a fully client-side, browser-based password vault that:

- Requires **no server**, **no subscription**, and **no external service**
- Encrypts all credentials with **AES-256-GCM** using the browser's built-in Web Crypto API
- Unlocks only via a **master password** (protected view)
- Stores encrypted data in **localStorage** — readable only with the correct key
- Works by double-clicking [index.html](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/index.html) in any modern browser

```
┌──────────────┐     Master Password     ┌───────────────────┐
│  Lock Screen │ ───────────────────────▶│  PBKDF2 Key Deriv.│
└──────────────┘                         └────────┬──────────┘
                                                  │ AES-256-GCM Key
                                         ┌────────▼──────────┐
                                         │   Vault (Encrypted │
                                         │   JSON in localStorage)│
                                         └────────┬──────────┘
                                                  │ Decrypted
                                         ┌────────▼──────────┐
                                         │    Dashboard UI    │
                                         │  (Protected View)  │
                                         └───────────────────┘
```

---

## 3. Architecture

SecureVault follows a **layered, modular architecture** with four JavaScript modules and a single HTML entry point. There is no build step, no bundler, and no server-side component.

```mermaid
graph TD
    A["index.html\n(Entry Point)"] --> B["app.js\n(Controller)"]
    B --> C["ui.js\n(Rendering)"]
    B --> D["vault.js\n(Data Manager)"]
    D --> E["crypto.js\n(Crypto Engine)"]
    D --> F["localStorage\n(Encrypted Store)"]
    C --> G["DOM\n(Lock Screen / Dashboard / Modals)"]
```

### Layer Responsibilities

| Layer | File | Responsibility |
|-------|------|----------------|
| **Entry** | [index.html](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/index.html) | HTML structure, semantic layout, script loading order |
| **Controller** | [js/app.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/app.js) | Bootstrapping, event wiring, inactivity timer |
| **UI** | [js/ui.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/ui.js) | Screen switching, card rendering, protected reveal, toasts |
| **Data** | [js/vault.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/vault.js) | CRUD operations, localStorage persistence, backup I/O |
| **Crypto** | [js/crypto.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/crypto.js) | PBKDF2 key derivation, AES-256-GCM encryption/decryption |
| **Style** | [styles/main.css](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/styles/main.css) | Design tokens, dark theme, animations, responsive layout |

---

## 4. Security Model

### 4.1 Cryptographic Stack

| Component | Algorithm | Parameters |
|-----------|-----------|-----------|
| Key Derivation | PBKDF2 | SHA-256, **310,000 iterations**, 16-byte random salt |
| Symmetric Encryption | AES-GCM | **256-bit key**, 12-byte random IV |
| Random Generation | `crypto.getRandomValues()` | CSPRNG — cryptographically secure |

> [!IMPORTANT]
> AES-GCM provides both **confidentiality** (data cannot be read) and **integrity** (any tampering is detected). If a single bit of the ciphertext is modified, decryption fails entirely.

### 4.2 Threat Mitigation Table

| Threat Vector | Mitigation |
|---------------|-----------|
| File stolen from disk | Vault is ciphertext — unreadable without master password |
| Shoulder surfing | Passwords hidden as `••••••••` by default; reveal is explicit |
| Clipboard sniffing | Clipboard auto-clears after **30 seconds** |
| Unattended session | Auto-lock after **5 minutes** of inactivity |
| Brute-force attack | PBKDF2 with 310 K iterations adds ~250 ms cost per attempt |
| Memory scraping | Master password and key are discarded from memory on [lock()](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/vault.js#55-62) |
| MITM / network | No network requests are ever made — fully offline |

### 4.3 What Is Stored in localStorage

```json
{
  "salt":       "base64-encoded 16-byte random salt",
  "iv":         "base64-encoded 12-byte random IV",
  "ciphertext": "base64-encoded AES-256-GCM ciphertext of JSON entry array"
}
```

The plaintext (entry data) is **never** written to disk in any form.

---

## 5. Module Reference

### 5.1 [crypto.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/crypto.js) — Cryptographic Engine

Exposes the `CryptoEngine` singleton with all cryptographic primitives. Uses **only** `window.crypto.subtle` — no third-party libraries.

#### Key Derivation — [deriveKey(masterPassword, salt)](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/crypto.js#22-48)

Converts the master password into an AES-256-GCM `CryptoKey` using PBKDF2.

```javascript
async function deriveKey(masterPassword, salt) {
  const enc = new TextEncoder();

  // Import the raw password as key material
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(masterPassword),
    { name: 'PBKDF2' },
    false,            // non-extractable
    ['deriveKey']
  );

  // Stretch via PBKDF2 → AES-256-GCM key
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt instanceof Uint8Array ? salt : b64ToBuf(salt),
      iterations: 310_000,   // OWASP 2023 minimum
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,            // non-extractable — key stays in crypto subsystem
    ['encrypt', 'decrypt']
  );
}
```

#### Vault Encryption — [encryptVault(masterPassword, plaintext)](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/crypto.js#49-71)

Generates fresh random salt and IV on every save, then encrypts the JSON string.

```javascript
async function encryptVault(masterPassword, plaintext) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv   = crypto.getRandomValues(new Uint8Array(12));
  const key  = await deriveKey(masterPassword, salt);

  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext)
  );

  return {
    salt:       bufToB64(salt),
    iv:         bufToB64(iv),
    ciphertext: bufToB64(encrypted),
  };
}
```

#### Vault Decryption — [decryptVault(masterPassword, salt, iv, ciphertext)](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/crypto.js#72-87)

Throws a `DOMException` automatically if the master password is wrong (GCM authentication tag mismatch).

```javascript
async function decryptVault(masterPassword, salt, iv, ciphertext) {
  const key = await deriveKey(masterPassword, salt);

  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBuf(iv) },
    key,
    b64ToBuf(ciphertext)
  );

  return new TextDecoder().decode(decrypted);
  // ↑ Throws DOMException if wrong password — caught by vault.js
}
```

#### Password Generator — [generatePassword(length, options)](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/crypto.js#88-118)

Generates a CSPRNG password guaranteed to contain characters from every selected character class.

```javascript
function generatePassword(length = 16, { upper, lower, numbers, symbols } = {}) {
  let charset = '';
  const sets  = [];
  if (upper)   { charset += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; sets.push(/* ... */); }
  if (lower)   { charset += 'abcdefghijklmnopqrstuvwxyz'; sets.push(/* ... */); }
  if (numbers) { charset += '0123456789';                  sets.push(/* ... */); }
  if (symbols) { charset += '!@#$%^&*()_+-=[]{}|;:,.<>?'; sets.push(/* ... */); }

  const arr    = new Uint8Array(length);
  crypto.getRandomValues(arr);          // CSPRNG source

  // Seed with one char from each class (guarantee coverage)
  let result = sets.map(s => s[arr[0] % s.length]);

  // Fill remainder
  while (result.length < length) {
    result.push(charset[arr[result.length % arr.length] % charset.length]);
  }

  // Fisher-Yates shuffle with CSPRNG
  const shuffleArr = new Uint8Array(result.length);
  crypto.getRandomValues(shuffleArr);
  for (let i = result.length - 1; i > 0; i--) {
    const j = shuffleArr[i] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result.join('');
}
```

#### Password Strength Evaluator — [evaluateStrength(password)](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/crypto.js#119-137)

Returns a `{ score, label, color }` object used to render the strength meter in the UI.

```javascript
function evaluateStrength(password) {
  let score = 0;
  if (password.length >= 8)  score++;  // Minimum length
  if (password.length >= 14) score++;  // Good length
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++; // Mixed case
  if (/\d/.test(password))   score++;  // Contains digit
  if (/[^A-Za-z0-9]/.test(password))  score++;  // Contains symbol

  const levels = [
    { label: 'Very Weak', color: '#ef4444' },
    { label: 'Weak',      color: '#f97316' },
    { label: 'Fair',      color: '#eab308' },
    { label: 'Strong',    color: '#22c55e' },
    { label: 'Very Strong', color: '#06b6d4' },
  ];
  return { score, ...levels[Math.min(score, 4)] };
}
```

---

### 5.2 [vault.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/vault.js) — Vault Data Manager

Exports the [VaultManager](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/vault.js#6-178) class (instantiated as the `vault` singleton). Manages all CRUD operations and encrypted persistence.

#### State Model

```javascript
class VaultManager {
  constructor() {
    this._masterPw   = null;   // Cleared on lock()
    this._entries    = [];     // In-memory plaintext entries (locked = empty)
    this._salt       = null;   // Preserved between saves
    this._isUnlocked = false;
  }
}
```

#### Initialization — `vault.initialize(masterPassword)`

Handles both first-time vault creation and subsequent unlocking.

```javascript
async initialize(masterPassword) {
  const stored = localStorage.getItem('vault_data');

  if (!stored) {
    // First-time: create an empty encrypted vault
    this._entries    = [];
    this._masterPw   = masterPassword;
    this._isUnlocked = true;
    await this.save();
    return;
  }

  // Existing vault: attempt decryption
  const payload = JSON.parse(stored);
  try {
    const plain   = await CryptoEngine.decryptVault(
      masterPassword, payload.salt, payload.iv, payload.ciphertext
    );
    this._entries    = JSON.parse(plain);
    this._masterPw   = masterPassword;
    this._isUnlocked = true;
  } catch {
    throw new Error('WRONG_PASSWORD');  // Caught by app.js → shown to user
  }
}
```

#### Saving — `vault.save()`

Re-encrypts the entire in-memory entry array and writes to localStorage. A fresh IV is used on every save.

```javascript
async save() {
  const plain   = JSON.stringify(this._entries);
  const payload = await CryptoEngine.encryptVault(this._masterPw, plain);
  localStorage.setItem('vault_data', JSON.stringify(payload));
  localStorage.setItem('vault_meta', JSON.stringify({
    count:   this._entries.length,
    updated: new Date().toISOString(),
  }));
}
```

#### Locking — `vault.lock()`

Wipes all sensitive data from JavaScript memory.

```javascript
lock() {
  this._masterPw   = null;    // Key material gone
  this._entries    = [];      // Plaintext entries gone
  this._salt       = null;
  this._isUnlocked = false;
}
```

#### Adding an Entry — `vault.addEntry(entry)`

```javascript
async addEntry(entry) {
  const newEntry = {
    id:        crypto.randomUUID(),   // Unique identifier
    ...entry,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  this._entries.push(newEntry);
  await this.save();                  // Persist immediately
  return newEntry;
}
```

#### Searching — `vault.getEntries(filter)`

Performs case-insensitive substring matching across site, username, category, and notes.

```javascript
getEntries(filter = '') {
  if (!filter) return [...this._entries];
  const q = filter.toLowerCase();
  return this._entries.filter(e =>
    (e.site     || '').toLowerCase().includes(q) ||
    (e.username || '').toLowerCase().includes(q) ||
    (e.category || '').toLowerCase().includes(q) ||
    (e.notes    || '').toLowerCase().includes(q)
  );
}
```

#### Backup Export — `vault.exportBackup()`

Downloads the raw encrypted localStorage payload as a `.vault` JSON file. No plaintext is ever written.

```javascript
async exportBackup() {
  const raw     = localStorage.getItem('vault_data');
  const payload = {
    version:  1,
    exported: new Date().toISOString(),
    vault:    JSON.parse(raw)          // ← still encrypted ciphertext
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)],
                        { type: 'application/json' });
  const a    = Object.assign(document.createElement('a'), {
    href:     URL.createObjectURL(blob),
    download: `vault-backup-${new Date().toISOString().slice(0,10)}.vault`,
  });
  a.click();
  URL.revokeObjectURL(a.href);
}
```

---

### 5.3 [ui.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/ui.js) — UI Rendering Layer

Handles all DOM manipulation, card rendering, protected view toggling, clipboard, toasts, and modal control.

#### Screen Switching

```javascript
function showLockScreen(isFirstTime = false) {
  document.getElementById('lock-screen').classList.remove('hidden');
  document.getElementById('dashboard-screen').classList.add('hidden');

  if (isFirstTime) {
    document.getElementById('lock-title').textContent = '🔐 Create Your Vault';
    document.getElementById('unlock-btn').textContent = 'Create Vault';
    document.getElementById('confirm-password-group').classList.remove('hidden');
  }
  // ...
}

function showDashboard() {
  document.getElementById('lock-screen').classList.add('hidden');
  document.getElementById('dashboard-screen').classList.remove('hidden');
  updateStats();
  renderEntries();
}
```

#### Entry Card Rendering

Each entry card is built from a template literal and appended to the grid container. The password is rendered as `••••••••••••` by default.

```javascript
function renderEntries(filter = '') {
  const entries = vault.getEntries(filter);
  const container = document.getElementById('entries-container');
  container.innerHTML = '';

  entries.forEach(entry => {
    const card = document.createElement('div');
    card.className  = 'entry-card';
    card.innerHTML  = `
      <div class="entry-header">
        <div class="entry-avatar">${entry.site[0].toUpperCase()}</div>
        <div class="entry-meta">
          <div class="entry-title">${escHtml(entry.site)}</div>
          <div class="entry-sub">${escHtml(entry.username)}</div>
        </div>
        <div class="entry-actions">
          <button onclick="App.editEntry('${entry.id}')">✏️</button>
          <button onclick="App.confirmDelete('${entry.id}')">🗑️</button>
        </div>
      </div>
      <div class="entry-body">
        <div class="field-row">
          <span class="field-label">Password</span>
          <span class="password-mask" id="pw-${entry.id}">••••••••••••</span>
          <button onclick="UI.toggleReveal('${entry.id}', '...')">👁️</button>
          <button onclick="UI.copyToClipboard('...', this)">📋</button>
        </div>
      </div>`;
    container.appendChild(card);
  });
}
```

#### Protected Reveal — `UI.toggleReveal(id, password)`

Password visibility toggles on demand. An auto-hide timer ensures it re-masks after **15 seconds**.

```javascript
function toggleReveal(id, password) {
  const span    = document.getElementById(`pw-${id}`);
  const isHidden = span.classList.contains('password-mask');

  if (isHidden) {
    span.textContent = password;               // Show plaintext
    span.classList.replace('password-mask', 'password-visible');

    // Auto-hide after 15 s
    revealTimers[id] = setTimeout(() => toggleReveal(id, password), 15000);
  } else {
    span.textContent = '••••••••••••';         // Re-mask
    span.classList.replace('password-visible', 'password-mask');
    clearTimeout(revealTimers[id]);
  }
}
```

#### Clipboard Auto-Clear — `UI.copyToClipboard(text, btn)`

Copies the password and schedules a wipe of the clipboard after 30 seconds.

```javascript
async function copyToClipboard(text, btn) {
  await navigator.clipboard.writeText(text);
  showToast('Copied! Clipboard clears in 30s.', 'success');

  clearTimeout(clipboardTimer);
  clipboardTimer = setTimeout(async () => {
    await navigator.clipboard.writeText('');   // Wipe clipboard
    showToast('Clipboard cleared.', 'info');
  }, 30_000);
}
```

#### Modal Control

Modals use `style.display` + CSS opacity transition for smooth appearance without pointer-event interference.

```javascript
function showModal(entry = null) {
  const modal = document.getElementById('entry-modal');
  modal.style.display = 'flex';
  requestAnimationFrame(() => modal.classList.add('visible')); // Fade in
}

function hideModal() {
  const modal = document.getElementById('entry-modal');
  modal.classList.remove('visible');              // Fade out
  setTimeout(() => { modal.style.display = 'none'; }, 260);
}
```

---

### 5.4 [app.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/app.js) — Application Controller

Bootstraps the application, wires all event listeners, and manages the inactivity auto-lock.

#### Bootstrap

```javascript
function init() {
  const isFirstTime = !VaultManager.hasExistingVault();
  UI.showLockScreen(isFirstTime);
  wireEvents();
}
document.addEventListener('DOMContentLoaded', App.init);
```

#### Unlock Flow — [handleUnlock()](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/app.js#93-135)

Validates input, calls `vault.initialize()`, and transitions to the dashboard on success.

```javascript
async function handleUnlock() {
  const pw      = document.getElementById('master-password').value;
  const confirm = document.getElementById('confirm-password').value;

  if (isFirstTime && pw.length < 8) {
    showError('Master password must be at least 8 characters.'); return;
  }
  if (isFirstTime && pw !== confirm) {
    showError('Passwords do not match.'); return;
  }

  try {
    await vault.initialize(pw);    // Derives key, decrypts vault
    UI.showDashboard();
    resetInactivityTimer();
  } catch (err) {
    if (err.message === 'WRONG_PASSWORD')
      showError('❌ Wrong master password. Try again.');
  }
}
```

#### Inactivity Auto-Lock

Activity events reset a 5-minute countdown. On expiry, the vault is locked and the lock screen shown.

```javascript
function resetInactivityTimer() {
  clearTimeout(inactivityTimer);
  inactivityTimer = setTimeout(() => {
    vault.lock();
    UI.showLockScreen(false);
    UI.showToast('Vault locked due to inactivity.', 'info');
  }, 5 * 60 * 1000);  // 5 minutes
}

// Track user activity
['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach(evt =>
  document.addEventListener(evt, resetInactivityTimer, { passive: true })
);
```

#### Save Entry — [handleSaveEntry(e)](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/app.js#144-177)

Reads form values, validates, delegates to `vault.addEntry` or `vault.updateEntry`, then refreshes the UI.

```javascript
async function handleSaveEntry(e) {
  if (e && e.preventDefault) e.preventDefault();   // Block any form submit
  if (e && e.stopPropagation) e.stopPropagation();

  const entry = {
    site:     document.getElementById('entry-site').value.trim(),
    username: document.getElementById('entry-username').value.trim(),
    password: document.getElementById('entry-password').value,
    url:      document.getElementById('entry-url').value.trim(),
    category: document.getElementById('entry-category').value,
    notes:    document.getElementById('entry-notes').value.trim(),
  };

  try {
    const id = document.getElementById('entry-id').value;
    if (id) await vault.updateEntry(id, entry);
    else    await vault.addEntry(entry);

    UI.hideModal();
    UI.renderEntries();
    UI.updateStats();
    UI.showToast('Credential saved.', 'success');
  } catch (err) {
    console.error('Save error:', err);
    UI.showToast('Error: ' + err.message, 'error');
  }
}
```

---

## 6. Data Flow

### 6.1 First-Time Setup

```
User enters Master PW + Confirm PW
        │
        ▼
app.js: handleUnlock()
  - Validates length ≥ 8 and passwords match
        │
        ▼
vault.js: initialize(masterPW)
  - Calls CryptoEngine.encryptVault(masterPW, "[]")
        │
        ▼
crypto.js: encryptVault()
  - Generates random SALT (16 bytes) + IV (12 bytes)
  - Derives AES-256 key via PBKDF2 (310K iterations)
  - Encrypts "[]" with AES-GCM
        │
        ▼
localStorage: vault_data = { salt, iv, ciphertext }
        │
        ▼
UI: Dashboard shown (empty)
```

### 6.2 Adding a Credential

```
User fills Add Credential modal → clicks Save
        │
        ▼
app.js: handleSaveEntry()
  - Reads form values, validates site + password
        │
        ▼
vault.js: addEntry(entry)
  - Generates UUID for entry
  - Pushes to in-memory this._entries[]
  - Calls save()
        │
        ▼
vault.js: save()
  - JSON.stringify(this._entries)
  - Calls CryptoEngine.encryptVault(masterPW, json)
  - New random IV generated each time
  - Writes encrypted payload to localStorage
        │
        ▼
ui.js: renderEntries()
  - Re-renders all cards from in-memory entries
  - New card appears with password masked as ••••••••
```

### 6.3 Unlock with Existing Vault

```
User enters Master PW → clicks Unlock
        │
        ▼
vault.js: initialize(masterPW)
  - Reads vault_data from localStorage
  - Calls CryptoEngine.decryptVault(masterPW, salt, iv, ciphertext)
        │
     ┌──┴──────────────────┐
     │ Wrong PW?           │ Correct PW?
     ▼                     ▼
  DOMException         JSON.parse(plaintext)
  → Error 'WRONG_PW'   → this._entries = [...]
     │                     │
     ▼                     ▼
  lock-error shown      Dashboard rendered
```

---

## 7. UI/UX Design System

### 7.1 Design Tokens ([styles/main.css](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/styles/main.css))

```css
:root {
  /* Backgrounds */
  --bg-base:        #0a0f1e;   /* Deep navy page background */
  --bg-surface:     #111827;   /* Card and panel surfaces */
  --bg-card:        #1a2235;   /* Entry card background */

  /* Accents */
  --accent-primary: #6366f1;   /* Indigo — primary actions */
  --accent-cyan:    #06b6d4;   /* Cyan — links, highlights */
  --accent-green:   #22c55e;   /* Success / revealed password */
  --accent-red:     #ef4444;   /* Danger / delete / error */

  /* Typography */
  --text-primary:   #f1f5f9;
  --text-secondary: #94a3b8;
  --text-muted:     #475569;
}
```

### 7.2 Typography

| Usage | Font | Weight |
|-------|------|--------|
| Interface text | Inter (Google Fonts) | 400, 500, 600, 700, 800 |
| Password display | JetBrains Mono | 400, 600 |

### 7.3 Component Styles

**Entry Card** — glassmorphism-style card with hover lift:
```css
.entry-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 14px;
  transition: all 0.22s cubic-bezier(0.4, 0, 0.2, 1);
}
.entry-card:hover {
  border-color: var(--accent-primary);
  transform: translateY(-2px);
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.45);
}
```

**Strength Meter** — animated fill bar:
```css
#pw-strength-bar {
  height: 4px;
  width: 0%;
  border-radius: 4px;
  transition: width 0.4s ease, background 0.4s ease;
}
```

**Background Orbs** — ambient glow effect:
```css
body::before {
  content: '';
  position: fixed;
  width: 480px; height: 480px;
  background: #6366f1;
  border-radius: 50%;
  filter: blur(90px);
  opacity: 0.15;
  top: -120px; left: -100px;
}
```

### 7.4 Animations

| Animation | Description | Trigger |
|-----------|-------------|---------|
| `slideUp` | Lock card enters from below | Page load |
| `fadeIn`  | Entry cards appear gently | Render |
| `pulse`   | Vault icon glow breathes | Continuous |

---

## 8. Feature Reference

| Feature | Description | Implementation |
|---------|-------------|----------------|
| **Master Password** | Encrypts/decrypts the vault | `crypto.js: deriveKey()` |
| **AES-256-GCM Encryption** | Industry-standard authenticated encryption | `crypto.js: encryptVault()` |
| **Protected View** | Passwords masked by default; click to reveal | `ui.js: toggleReveal()` |
| **Auto-Hide (15s)** | Revealed password re-masks automatically | `revealTimers` in [ui.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/ui.js) |
| **Auto-Lock (5 min)** | Vault locks after inactivity | `app.js: inactivityTimer` |
| **Password Generator** | CSPRNG-based, configurable length & character sets | `crypto.js: generatePassword()` |
| **Strength Meter** | Real-time scoring (5 levels) with colour indicator | `crypto.js: evaluateStrength()` |
| **Clipboard Auto-Clear** | Copies password; clears clipboard after 30 s | `ui.js: copyToClipboard()` |
| **Live Search** | Filters entries as you type | `vault.js: getEntries(filter)` |
| **CRUD Operations** | Add, edit, delete credentials | `vault.js: addEntry/updateEntry/deleteEntry` |
| **Encrypted Backup** | Export vault as `.vault` file (still encrypted) | `vault.js: exportBackup()` |
| **Backup Import** | Merge a `.vault` backup into current vault | `vault.js: importBackup()` |
| **Category System** | 8 categories with emoji icons | `ui.js: getCategoryIcon()` |
| **Stats Dashboard** | Total credentials, weak passwords, category count | `vault.js: getStats()` |
| **Vault Reset** | Wipe all data with confirmation dialog | `VaultManager.wipeVault()` |
| **No Server Required** | Fully offline, works from `file://` | Architecture |
| **No Dependencies** | Zero npm packages, zero external JS libraries | Pure Web APIs |

---

## 9. File Structure

```
ASSIGNMENT1/
├── index.html              ← Single-page application entry point
├── styles/
│   └── main.css            ← Complete design system (tokens, components, animations)
└── js/
    ├── crypto.js           ← AES-256-GCM engine (loaded first)
    ├── vault.js            ← VaultManager class (depends on crypto.js)
    ├── ui.js               ← UI rendering layer (depends on vault.js)
    └── app.js              ← Application controller (depends on all above)
```

> [!NOTE]
> Script loading order in [index.html](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/index.html) is critical: [crypto.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/crypto.js) → [vault.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/vault.js) → [ui.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/ui.js) → [app.js](file:///c:/Users/USER/Dev/2026/Practice/SE/ASSIGNMENT1/js/app.js). Each module depends on the one before it.

### HTML Script Loading

```html
<!-- Scripts loaded in dependency order — no bundler required -->
<script src="js/crypto.js"></script>   <!-- CryptoEngine singleton -->
<script src="js/vault.js"></script>    <!-- VaultManager + vault instance -->
<script src="js/ui.js"></script>       <!-- UI singleton -->
<script src="js/app.js"></script>      <!-- App — bootstraps on DOMContentLoaded -->
```

---

## How to Run

1. Navigate to `c:\Users\USER\Dev\2026\Practice\SE\ASSIGNMENT1\`
2. Double-click **`index.html`** — opens in your default browser
3. On first launch: set a **master password** (min. 8 characters)
4. Add credentials with **+ Add Credential**
5. Passwords are stored **encrypted on your machine only** — no internet required

> [!IMPORTANT]
> The master password **cannot be recovered** if forgotten. There is no "forgot password" — this is a security feature, not a limitation.

---

*Document prepared for SE Assignment 1 — Workplace Problem Analysis*  
*SecureVault is a zero-dependency, offline-first password vault with AES-256-GCM encryption.*
