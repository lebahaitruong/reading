let container = null;

export function showToast(message, type = 'info', duration = 3200) {
  if (!container) {
    container = document.getElementById('toast-container');
  }
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type === 'ok' ? 'is-ok' : type === 'warn' ? 'is-warn' : type === 'error' ? 'is-error' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, duration);
}
