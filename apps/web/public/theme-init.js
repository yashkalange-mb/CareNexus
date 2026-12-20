// Applies the saved theme before first paint to avoid a light/dark flash. Loaded as a same-origin file so the
// Content-Security-Policy (no inline scripts) stays intact. Only the non-sensitive theme preference is read.
(function () {
  try {
    var pref = localStorage.getItem('carenexus.theme');
    var dark = pref === 'dark' || ((pref === null || pref === 'system') && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  } catch (e) {
    /* storage unavailable: fall back to the light theme */
  }
})();
