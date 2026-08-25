/* =========================================================
   ValQ Studio — Photo to PDF
   utils.js — small shared helper functions
   ========================================================= */

const ValQUtils = (function () {

  const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
  const MAX_IMAGES = 1000;

  /** Generate a short, sufficiently unique id for a given image instance. */
  function generateId() {
    return 'img_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
  }

  /** Check a File object against accepted image types by MIME and extension. */
  function isAcceptedImageFile(file) {
    if (!file) return false;
    const nameLower = (file.name || '').toLowerCase();
    const extOk = ACCEPTED_EXTENSIONS.some((ext) => nameLower.endsWith(ext));
    const typeOk = ACCEPTED_TYPES.includes((file.type || '').toLowerCase());
    // Some browsers report an empty MIME type for certain files (e.g. some WEBP);
    // fall back to extension check in that case.
    return typeOk || extOk;
  }

  /** Human readable file size, e.g. "1.4 MB". */
  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let value = bytes;
    while (value >= 1024 && i < units.length - 1) {
      value /= 1024;
      i++;
    }
    return `${value.toFixed(value < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
  }

  /** Clamp a number between min and max. */
  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  /** Debounce helper for UI events like resize/range inputs. */
  function debounce(fn, wait) {
    let t = null;
    return function debounced(...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  /** Show a short-lived toast notification. type: 'success' | 'error' | 'warning' | 'info' */
  function showToast(message, type = 'info', duration = 3200) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast${type !== 'info' ? ' toast-' + type : ''}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.transition = 'opacity 200ms ease';
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 220);
    }, duration);
  }

  /** Show an inline error message under the upload dropzone. */
  function showError(message) {
    const box = document.getElementById('errorBox');
    if (!box) return;
    box.textContent = message;
    box.hidden = false;
  }

  function clearError() {
    const box = document.getElementById('errorBox');
    if (!box) return;
    box.hidden = true;
    box.textContent = '';
  }

  /** Simple promise-based confirm modal (replaces window.confirm for nicer UX). */
  function confirmDialog(title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel') {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="modal-box" role="dialog" aria-modal="true">
          <h3>${title}</h3>
          <p>${message}</p>
          <div class="modal-actions">
            <button class="btn btn-ghost" data-action="cancel">${cancelLabel}</button>
            <button class="btn btn-primary" data-action="confirm">${confirmLabel}</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);

      function cleanup(result) {
        overlay.remove();
        resolve(result);
      }

      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) cleanup(false);
      });
      overlay.querySelector('[data-action="cancel"]').addEventListener('click', () => cleanup(false));
      overlay.querySelector('[data-action="confirm"]').addEventListener('click', () => cleanup(true));
    });
  }

  return {
    MAX_IMAGES,
    generateId,
    isAcceptedImageFile,
    formatBytes,
    clamp,
    debounce,
    showToast,
    showError,
    clearError,
    confirmDialog,
  };
})();
