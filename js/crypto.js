/**
 * crypto.js – AES-256-GCM encryption via Web Crypto API
 * No external dependencies; runs entirely in the browser.
 */

const CryptoEngine = (() => {
  const PBKDF2_ITERATIONS = 310_000;
  const KEY_LENGTH = 256;
  const SALT_LENGTH = 16;
  const IV_LENGTH = 12;

  /** Convert ArrayBuffer → Base64 string */
  function bufToB64(buf) {
    return btoa(String.fromCharCode(...new Uint8Array(buf)));
  }

  /** Convert Base64 string → Uint8Array */
  function b64ToBuf(b64) {
    return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  }

  /**
   * Derive an AES-256-GCM CryptoKey from a master password + salt
   * using PBKDF2 (SHA-256, 310 000 iterations).
   */
  async function deriveKey(masterPassword, salt) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(masterPassword),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt instanceof Uint8Array ? salt : b64ToBuf(salt),
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: 'AES-GCM', length: KEY_LENGTH },
      false,
      ['encrypt', 'decrypt']
    );
  }

  /**
   * Encrypt a plaintext string.
   * Returns { salt, iv, ciphertext } all as Base64 strings.
   */
  async function encryptVault(masterPassword, plaintext) {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
    const iv   = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const key  = await deriveKey(masterPassword, salt);

    const enc       = new TextEncoder();
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      enc.encode(plaintext)
    );

    return {
      salt:       bufToB64(salt),
      iv:         bufToB64(iv),
      ciphertext: bufToB64(encrypted),
    };
  }

  /**
   * Decrypt an encrypted vault payload.
   * Throws DOMException if the master password is wrong.
   */
  async function decryptVault(masterPassword, salt, iv, ciphertext) {
    const key = await deriveKey(masterPassword, salt);
    const dec  = new TextDecoder();

    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64ToBuf(iv) },
      key,
      b64ToBuf(ciphertext)
    );
    return dec.decode(decrypted);
  }

  /** Generate a cryptographically random password */
  function generatePassword(length = 16, { upper = true, lower = true, numbers = true, symbols = true } = {}) {
    let charset = '';
    const sets = [];
    if (upper)   { charset += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; sets.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ'); }
    if (lower)   { charset += 'abcdefghijklmnopqrstuvwxyz'; sets.push('abcdefghijklmnopqrstuvwxyz'); }
    if (numbers) { charset += '0123456789';                  sets.push('0123456789'); }
    if (symbols) { charset += '!@#$%^&*()_+-=[]{}|;:,.<>?'; sets.push('!@#$%^&*()_+-=[]{}|;:,.<>?'); }

    if (!charset) charset = 'abcdefghijklmnopqrstuvwxyz';

    const arr = new Uint8Array(length);
    crypto.getRandomValues(arr);

    // Guarantee at least one char from each requested set
    let result = sets.map(s => s[arr[Math.floor(Math.random() * arr.length)] % s.length]);
    while (result.length < length) {
      const idx = arr[result.length % arr.length] % charset.length;
      result.push(charset[idx]);
    }

    // Shuffle with Fisher-Yates using crypto random
    const shuffleArr = new Uint8Array(result.length);
    crypto.getRandomValues(shuffleArr);
    for (let i = result.length - 1; i > 0; i--) {
      const j = shuffleArr[i] % (i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result.join('');
  }

  /** Evaluate password strength — returns { score 0-4, label, color } */
  function evaluateStrength(password) {
    let score = 0;
    if (password.length >= 8)  score++;
    if (password.length >= 14) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password))   score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    const levels = [
      { label: 'Very Weak', color: '#ef4444' },
      { label: 'Weak',      color: '#f97316' },
      { label: 'Fair',      color: '#eab308' },
      { label: 'Strong',    color: '#22c55e' },
      { label: 'Very Strong', color: '#06b6d4' },
    ];
    return { score, ...levels[Math.min(score, 4)] };
  }

  return { encryptVault, decryptVault, deriveKey, generatePassword, evaluateStrength };
})();
