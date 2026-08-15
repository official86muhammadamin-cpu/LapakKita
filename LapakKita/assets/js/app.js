/**
 * LapakKita Main Application Interactivity
 * Manages active navigation, search filters, toast notifications, order state,
 * and page-specific interactions.
 */

document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initToastContainer();
  if (typeof LapakkitaAuth !== 'undefined' && typeof LapakkitaAuth.initAuth === 'function') {
    LapakkitaAuth.initAuth();
  }
});

/**
 * Highlights current active tab in bottom navigation bar
 */
function initNavigation() {
  const currentPath = window.location.pathname.split('/').pop() || 'index.html';
  const navLinks = document.querySelectorAll('nav a');

  navLinks.forEach(link => {
    const href = link.getAttribute('href');
    if (href === currentPath || (currentPath === '' && href === 'index.html')) {
      link.classList.remove('text-on-surface-variant', 'text-surface-variant');
      link.classList.add('bg-primary-container', 'text-on-primary-container', 'scale-95');
      const icon = link.querySelector('.material-symbols-outlined');
      if (icon) icon.classList.add('filled');
    }
  });
}

/**
 * Toast Notification system
 */
function initToastContainer() {
  if (!document.getElementById('toast-container')) {
    const container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
}

function showToast(message, type = 'info') {
  initToastContainer();
  const container = document.getElementById('toast-container');

  const toast = document.createElement('div');
  toast.className = 'toast-message';
  
  let iconName = 'info';
  if (type === 'success') iconName = 'check_circle';
  if (type === 'error') iconName = 'error';

  toast.innerHTML = `
    <span class="material-symbols-outlined text-primary-container">${iconName}</span>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => toast.classList.add('show'), 10);

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

/**
 * Format currency to IDR Rupiah
 */
function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(amount);
}

/**
 * Copy text to clipboard helper
 */
function copyToClipboard(text, label = 'Teks') {
  navigator.clipboard.writeText(text).then(() => {
    showToast(`${label} berhasil disalin!`, 'success');
  }).catch(err => {
    showToast(`Gagal menyalin ${label}`, 'error');
  });
}
