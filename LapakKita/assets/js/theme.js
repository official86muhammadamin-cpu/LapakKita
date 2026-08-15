/**
 * LapakKita Theme Manager (Dark / Light Mode Toggle)
 * Handles theme persistence and dynamic UI switching.
 */

(function () {
  function getPreferredTheme() {
    const savedTheme = localStorage.getItem('lapakkita_theme');
    if (savedTheme) {
      return savedTheme;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('lapakkita_theme', theme);
    updateToggleIcons(theme);
  }

  function updateToggleIcons(theme) {
    const toggleBtns = document.querySelectorAll('.theme-toggle-btn');
    toggleBtns.forEach((btn) => {
      const icon = btn.querySelector('.theme-toggle-icon');
      if (icon) {
        icon.textContent = theme === 'dark' ? 'light_mode' : 'dark_mode';
      }
    });
  }

  // Initial apply before page load completes
  const initialTheme = getPreferredTheme();
  applyTheme(initialTheme);

  window.toggleTheme = function () {
    const currentTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(newTheme);
  };

  document.addEventListener('DOMContentLoaded', () => {
    updateToggleIcons(getPreferredTheme());
  });
})();
