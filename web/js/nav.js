// nav.js — Comportamiento de la navegación

(function () {
  const nav = document.getElementById('nav');
  const hamburger = document.getElementById('navHamburger');
  const menu = document.getElementById('navMenu');
  const links = menu ? menu.querySelectorAll('.nav__link') : [];

  // ─── Sticky / scroll ───
  function onScroll() {
    if (window.scrollY > 60) {
      nav.classList.add('scrolled');
    } else {
      nav.classList.remove('scrolled');
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ─── Hamburguesa ───
  if (hamburger && menu) {
    hamburger.addEventListener('click', function () {
      const isOpen = menu.classList.toggle('open');
      hamburger.classList.toggle('open', isOpen);
      hamburger.setAttribute('aria-expanded', isOpen);
      document.body.style.overflow = isOpen ? 'hidden' : '';
    });

    // Cerrar al hacer clic en un enlace
    links.forEach(function (link) {
      link.addEventListener('click', function () {
        menu.classList.remove('open');
        hamburger.classList.remove('open');
        hamburger.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
      });
    });

    // Cerrar al hacer clic fuera
    document.addEventListener('click', function (e) {
      if (menu.classList.contains('open') && !nav.contains(e.target)) {
        menu.classList.remove('open');
        hamburger.classList.remove('open');
        hamburger.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
      }
    });
  }

  // ─── Enlace activo por sección visible ───
  const sections = document.querySelectorAll('section[id], header[id]');

  const observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          links.forEach(function (link) {
            link.classList.toggle(
              'active',
              link.getAttribute('href') === '#' + entry.target.id
            );
          });
        }
      });
    },
    { rootMargin: '-40% 0px -55% 0px', threshold: 0 }
  );

  sections.forEach(function (s) { observer.observe(s); });
})();
