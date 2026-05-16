// animations.js — Animaciones completas: fade, stagger, counters, parallax

(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Activar todo sin animación si prefers-reduced-motion ── */
  if (reduced) {
    document.querySelectorAll('.fade-up,.fade-left,.fade-right,.fade-in').forEach(function (el) { el.classList.add('in'); });
    document.querySelectorAll('.stagger').forEach(function (el) { el.classList.add('in'); });
    document.querySelectorAll('.js-count').forEach(function (el) {
      var to  = parseFloat(el.dataset.to);
      var dec = parseInt(el.dataset.dec || '0');
      el.textContent = dec ? to.toFixed(dec).replace('.', ',') : to.toLocaleString('es-ES');
    });
    return;
  }

  /* ═══════════════════════════════════════════
     1. FADE + STAGGER (IntersectionObserver)
  ═══════════════════════════════════════════ */
  var fadeIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      var el  = entry.target;
      var idx = 0;

      /* Delay escalonado respecto a hermanos con la misma clase */
      var parent = el.parentElement;
      if (parent) {
        var siblings = Array.from(parent.children).filter(function (c) {
          return c.classList.contains('fade-up') ||
                 c.classList.contains('fade-left') ||
                 c.classList.contains('fade-right') ||
                 c.classList.contains('fade-in');
        });
        idx = siblings.indexOf(el);
      }

      setTimeout(function () { el.classList.add('in'); }, Math.max(0, idx) * 90);
      fadeIO.unobserve(el);
    });
  }, { threshold: 0.10, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.fade-up,.fade-left,.fade-right,.fade-in').forEach(function (el) {
    fadeIO.observe(el);
  });

  /* Stagger groups */
  var staggerIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in');
      staggerIO.unobserve(entry.target);
    });
  }, { threshold: 0.08 });

  document.querySelectorAll('.stagger').forEach(function (el) {
    staggerIO.observe(el);
  });

  /* ═══════════════════════════════════════════
     2. CONTADORES ANIMADOS (stats bar)
        <span class="js-count" data-to="4.7" data-dec="1">
  ═══════════════════════════════════════════ */
  var counters  = document.querySelectorAll('.js-count');
  var counted   = false;

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function runCounter(el) {
    var to       = parseFloat(el.dataset.to);
    var dec      = parseInt(el.dataset.dec || '0');
    var duration = 1800;
    var startT   = null;

    function step(now) {
      if (!startT) startT = now;
      var progress = Math.min((now - startT) / duration, 1);
      var eased    = easeOutCubic(progress);
      var val      = eased * to;

      el.textContent = dec
        ? val.toFixed(dec).replace('.', ',')
        : Math.round(val).toLocaleString('es-ES');

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        el.textContent = dec
          ? to.toFixed(dec).replace('.', ',')
          : to.toLocaleString('es-ES');
      }
    }
    requestAnimationFrame(step);
  }

  if (counters.length > 0) {
    var statsEl = document.querySelector('.stats');
    if (statsEl) {
      var counterIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting && !counted) {
            counted = true;
            /* Stagger counters ligeramente */
            counters.forEach(function (el, i) {
              setTimeout(function () { runCounter(el); }, i * 160);
            });

            /* Animar los items de texto de stats */
            document.querySelectorAll('.stats__num--text').forEach(function (el, i) {
              el.style.opacity = '0';
              el.style.transform = 'translateY(10px)';
              el.style.transition = 'opacity 0.5s var(--ease), transform 0.5s var(--ease)';
              setTimeout(function () {
                el.style.opacity = '1';
                el.style.transform = 'translateY(0)';
              }, 300 + i * 160);
            });

            counterIO.disconnect();
          }
        });
      }, { threshold: 0.5 });
      counterIO.observe(statsEl);
    }
  }

  /* ═══════════════════════════════════════════
     3. PARALLAX SUTIL en hero
  ═══════════════════════════════════════════ */
  var heroImg = document.querySelector('.hero__img');
  if (heroImg) {
    var ticking = false;
    function onScroll() {
      if (!ticking) {
        requestAnimationFrame(function () {
          var scrollY = window.scrollY;
          /* Solo aplica si el hero es visible */
          if (scrollY < window.innerHeight) {
            heroImg.style.transform = 'translateY(' + (scrollY * 0.28) + 'px) scale(1)';
          }
          ticking = false;
        });
        ticking = true;
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ═══════════════════════════════════════════
     4. LÍNEAS DE MENÚ: reveal escalonado al
        cambiar de tab (disparado desde main.js)
  ═══════════════════════════════════════════ */
  window.revealMenuItems = function (panel) {
    var lists = panel.querySelectorAll('.menu-list.stagger');
    lists.forEach(function (list) {
      list.classList.remove('in');
      /* Pequeño timeout para que el browser registre el remove */
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          list.classList.add('in');
        });
      });
    });
    /* Fade de fotos accent dentro del panel */
    panel.querySelectorAll('.menu-accent-photo, .menu-photo-break').forEach(function (el, i) {
      el.style.opacity = '0';
      el.style.transform = 'translateY(16px)';
      el.style.transition = 'opacity 0.5s var(--ease), transform 0.5s var(--ease)';
      setTimeout(function () {
        el.style.opacity = '1';
        el.style.transform = 'translateY(0)';
      }, 80 + i * 100);
    });
  };

  /* ═══════════════════════════════════════════
     5. REVIEW CARDS: hover tilt suave
  ═══════════════════════════════════════════ */
  document.querySelectorAll('.review-card').forEach(function (card) {
    card.addEventListener('mousemove', function (e) {
      var rect = card.getBoundingClientRect();
      var x = ((e.clientX - rect.left) / rect.width  - 0.5) * 6;
      var y = ((e.clientY - rect.top)  / rect.height - 0.5) * 6;
      card.style.transform = 'perspective(600px) rotateY(' + x + 'deg) rotateX(' + (-y) + 'deg) translateY(-4px)';
    });
    card.addEventListener('mouseleave', function () {
      card.style.transform = '';
    });
  });

  /* ═══════════════════════════════════════════
     6. EVENTO CARDS: hover tilt suave
  ═══════════════════════════════════════════ */
  document.querySelectorAll('.evento-card').forEach(function (card) {
    card.addEventListener('mousemove', function (e) {
      var rect = card.getBoundingClientRect();
      var x = ((e.clientX - rect.left) / rect.width  - 0.5) * 8;
      var y = ((e.clientY - rect.top)  / rect.height - 0.5) * 8;
      card.style.transform = 'perspective(600px) rotateY(' + x + 'deg) rotateX(' + (-y) + 'deg) translateY(-5px)';
      card.style.boxShadow = 'var(--shadow-m)';
    });
    card.addEventListener('mouseleave', function () {
      card.style.transform = '';
      card.style.boxShadow = '';
    });
  });

  /* ═══════════════════════════════════════════
     7. GALERÍA ABOUT: hover con cursor custom
  ═══════════════════════════════════════════ */
  var gallery = document.querySelector('.about__gallery');
  if (gallery) {
    gallery.addEventListener('mouseenter', function () {
      gallery.style.cursor = 'crosshair';
    });
    gallery.addEventListener('mouseleave', function () {
      gallery.style.cursor = '';
    });
  }

})();
