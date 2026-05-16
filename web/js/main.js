// main.js — Init principal + tabs con animación

(function () {
  'use strict';

  /* ── Año footer ── */
  var yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();

  /* ── Tabs carta ── */
  var tabs   = document.querySelectorAll('.menu__tab');
  var panels = document.querySelectorAll('.menu__panel');

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      var target = tab.dataset.tab;
      if (tab.classList.contains('active')) return;

      tabs.forEach(function (t) {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      panels.forEach(function (p) {
        p.classList.remove('active');
        p.hidden = true;
      });

      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');

      var panel = document.getElementById('panel-' + target);
      if (panel) {
        panel.classList.add('active');
        panel.hidden = false;
        /* Disparar animaciones del panel recién mostrado */
        if (typeof window.revealMenuItems === 'function') {
          window.revealMenuItems(panel);
        }
        /* Disparar fades del panel */
        panel.querySelectorAll('.fade-up,.fade-left,.fade-right,.fade-in').forEach(function (el) {
          el.classList.remove('in');
          requestAnimationFrame(function () {
            requestAnimationFrame(function () {
              el.classList.add('in');
            });
          });
        });
      }
    });
  });

  /* ── Smooth scroll ── */
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      if (id === '#') return;
      var el = document.querySelector(id);
      if (!el) return;
      e.preventDefault();
      var offset = 80;
      window.scrollTo({
        top: el.getBoundingClientRect().top + window.scrollY - offset,
        behavior: 'smooth'
      });
    });
  });

})();
