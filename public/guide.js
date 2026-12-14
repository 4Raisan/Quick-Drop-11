(function () {
  'use strict';
  var key = 'quickdrop_theme';
  try {
    if (localStorage.getItem(key) === null && localStorage.getItem('temptransfer_theme') !== null) {
      localStorage.setItem(key, localStorage.getItem('temptransfer_theme'));
    }
  } catch (err) { /* Storage may be unavailable. */ }

  function apply() {
    var saved;
    try { saved = localStorage.getItem(key); } catch (err) {}
    var light = saved === 'light';
    document.body.classList.toggle('light-theme', light);
    document.body.classList.toggle('dark-theme', !light);
  }

  apply();
  var button = document.getElementById('themeToggle');
  if (!button) return;
  button.addEventListener('click', function () {
    var light = document.body.classList.toggle('light-theme');
    document.body.classList.toggle('dark-theme', !light);
    try { localStorage.setItem(key, light ? 'light' : 'dark'); } catch (err) {}
  });
})();
