// Images: decode off the main thread and lazy-load below-the-fold ones
document.querySelectorAll('img').forEach((img, i) => {
  img.decoding = 'async';
  if (!img.hasAttribute('loading') && i > 2 && !img.closest('.site-top, .banner, .page-hero')) img.loading = 'lazy';
});

// Mobile menu
const toggle = document.querySelector('.menu-toggle');
const menu = document.querySelector('.nav ul');
if (toggle && menu) {
  toggle.addEventListener('click', () => {
    const open = menu.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open);
  });
  menu.addEventListener('click', e => {
    if (e.target.tagName === 'A') menu.classList.remove('open');
  });
}

// Smooth scrolling (Lenis) with a safe native fallback
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let lenis = null;
if (false && typeof Lenis !== 'undefined' && !reduceMotion) { // native scrolling is used instead (Lenis disabled)
  lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true, syncTouch: false });
  const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  document.documentElement.classList.add('lenis-on');
  // in-page anchors glide to their section, leaving room for the sticky header
  document.querySelectorAll('a[href*="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const url = new URL(a.href, location.href);
      if (url.pathname !== location.pathname || !url.hash || url.hash === '#') return;
      const target = document.querySelector(url.hash);
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { offset: -112, duration: 1.3 });
      try { history.pushState(null, '', url.hash); } catch (err) { location.hash = url.hash; }
    });
  });
}

// Reveal on scroll: pick a direction per element, stagger siblings
const pick = (sel, cls) => document.querySelectorAll(sel).forEach(el => el.classList.add('reveal', cls));
pick('.about-copy, .vm-card:first-child, .founder-split .founder-photo, .two-col > :first-child, .contact > :first-child', 'from-left');
pick('.about-visual, .vm-card:last-child, .founder-split .prose, .two-col > :last-child, .contact > form', 'from-right');
pick('.topper, .stat, .hl, .step, .refer > div, .mosaic a, .timing > div, .about-stats', 'from-zoom');
pick('.video-card, .vcard, .photos a:nth-child(-n+8)', 'from-zoom');
pick('.gallery-group > h3', 'from-left');
const revealEls = document.querySelectorAll('.reveal');
revealEls.forEach(el => {
  const sibs = [...el.parentElement.children].filter(c => c.classList.contains('reveal'));
  el.style.setProperty('--d', Math.min(sibs.indexOf(el), 5) * 90 + 'ms');
});
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  revealEls.forEach(el => io.observe(el));
} else {
  revealEls.forEach(el => el.classList.add('in'));
}

// Count-up numbers
document.querySelectorAll('[data-count]').forEach(el => {
  const end = +el.dataset.count;
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(([en]) => {
    if (!en.isIntersecting) return;
    io.disconnect();
    let n = 0;
    const t = setInterval(() => {
      n++;
      el.textContent = n;
      if (n >= end) clearInterval(t);
    }, 120);
  }, { threshold: 0.6 });
  el.textContent = 0;
  io.observe(el);
});

// Enquiry form: opens the visitor's mail app with the details prefilled
document.querySelectorAll('.enquiry-form').forEach(form => {
  form.addEventListener('submit', e => {
    e.preventDefault();
    const f = new FormData(form);
    const body = [
      `Student name: ${f.get('name')}`,
      `Parent phone: ${f.get('phone')}`,
      `Course: ${f.get('course')}`,
      '',
      f.get('message')
    ].join('\n');
    location.href = `mailto:contact@akshayaedu.com?subject=${encodeURIComponent('Admission enquiry - ' + f.get('name'))}&body=${encodeURIComponent(body)}`;
  });
});

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();

// Photo lightbox
const lightbox = document.querySelector('.lightbox');
if (lightbox) {
  document.querySelectorAll('.photos a, .mosaic a').forEach(a => a.addEventListener('click', e => {
    if (!a.matches('.photos a')) return;
    e.preventDefault();
    lightbox.querySelector('img').src = a.href;
    lightbox.hidden = false;
    if (lenis) lenis.stop();
  }));
  const closeLb = () => { lightbox.hidden = true; if (lenis) lenis.start(); };
  lightbox.addEventListener('click', closeLb);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLb(); });
}

// Hero carousel
(() => {
  const banner = document.querySelector('.banner');
  if (!banner) return;
  const slides = [...banner.querySelectorAll('.slide')];
  const dotsWrap = banner.querySelector('.bn-dots');
  const bar = banner.querySelector('.bn-progress i');
  const count = banner.querySelector('.bn-count b');
  const DUR = 6500;
  const AUTOPLAY = false; // set to true to make the banner change slides by itself
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let idx = 0, timer = null;

  const dots = slides.map((_, i) => {
    const d = document.createElement('button');
    d.setAttribute('role', 'tab');
    d.setAttribute('aria-label', 'Go to slide ' + (i + 1));
    d.addEventListener('click', () => { go(i); restart(); });
    dotsWrap.appendChild(d);
    return d;
  });

  const thumbsWrap = banner.querySelector('.bn-thumbs');
  const thumbs = slides.map((s, i) => {
    const t = document.createElement('button');
    t.style.backgroundImage = `url('${s.dataset.thumb}')`;
    t.setAttribute('aria-label', 'Show slide ' + (i + 1));
    t.addEventListener('click', () => { go(i); restart(); });
    thumbsWrap.appendChild(t);
    return t;
  });

  function go(n) {
    idx = (n + slides.length) % slides.length;
    thumbs.forEach((t, i) => t.classList.toggle('on', i === idx));
    slides.forEach((s, i) => {
      s.classList.toggle('is-active', i === idx);
      s.setAttribute('aria-hidden', i !== idx);
    });
    dots.forEach((d, i) => { d.classList.toggle('on', i === idx); d.setAttribute('aria-selected', i === idx); });
    count.textContent = String(idx + 1).padStart(2, '0');
  }
  function restartBar() {
    bar.classList.remove('run');
    void bar.offsetWidth;
    bar.style.setProperty('--dur', DUR + 'ms');
    if (AUTOPLAY && !reduce) bar.classList.add('run');
  }
  function restart() {
    clearInterval(timer);
    restartBar();
    if (AUTOPLAY && !reduce) timer = setInterval(() => { go(idx + 1); restartBar(); }, DUR);
  }

  banner.querySelector('.prev').addEventListener('click', () => { go(idx - 1); restart(); });
  banner.querySelector('.next').addEventListener('click', () => { go(idx + 1); restart(); });
  banner.addEventListener('mouseenter', () => { banner.classList.add('paused'); clearInterval(timer); });
  banner.addEventListener('mouseleave', () => { banner.classList.remove('paused'); restart(); });
  banner.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { go(idx - 1); restart(); }
    if (e.key === 'ArrowRight') { go(idx + 1); restart(); }
  });
  banner.tabIndex = 0;

  // swipe on touch screens
  let x0 = null;
  banner.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  banner.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) { go(idx + (dx < 0 ? 1 : -1)); restart(); }
    x0 = null;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInterval(timer); else restart();
  });

  go(0);
  restart();
})();

// Enquiry form: send the same details on WhatsApp
document.querySelectorAll('.enquiry-form [data-wa]').forEach(btn => {
  btn.addEventListener('click', () => {
    const form = btn.closest('form');
    if (!form.reportValidity()) return;
    const f = new FormData(form);
    const lines = [
      'Hello Akshaya Educational Foundation,',
      'I would like to enquire about admission.',
      '',
      'Student name: ' + f.get('name'),
      'Parent phone: ' + f.get('phone'),
      'Course: ' + f.get('course')
    ];
    if (f.get('message')) lines.push('Message: ' + f.get('message'));
    window.open('https://wa.me/919620100322?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
  });
});

// Scroll effects: compact header, text parallax, back-to-top
(() => {
  const top = document.createElement('button');
  top.className = 'to-top';
  top.setAttribute('aria-label', 'Back to top');
  top.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 15l7-7 7 7"/></svg>';
  top.addEventListener('click', () => { if (lenis) lenis.scrollTo(0, { duration: 1.4 }); else window.scrollTo({ top: 0, behavior: 'smooth' }); });
  document.body.appendChild(top);

  const header = document.querySelector('.site-header');
  const siteTop = document.querySelector('.site-top');
  const heroInner = document.querySelector('.banner .slide.is-active .slide-inner');
  const pageHero = document.querySelector('.page-hero .container');
  const bannerEl = document.querySelector('.banner');
  let ticking = false;

  function update() {
    ticking = false;
    const y = lenis ? lenis.scroll : window.scrollY;
    if (header) header.classList.toggle('scrolled', y > 40);
    if (siteTop) siteTop.classList.toggle('scrolled', y > 40);
    top.classList.toggle('show', y > 700);
    if (!reduceMotion) {
      const lim = 700;
      const k = Math.min(y, lim);
      if (bannerEl) {
        bannerEl.querySelectorAll('.slide-inner').forEach(el => {
          el.style.transform = 'translate3d(0,' + (k * 0.22).toFixed(1) + 'px,0)';
          el.style.opacity = Math.max(0, 1 - k / 620).toFixed(3);
        });
      }
      if (pageHero) {
        pageHero.style.transform = 'translate3d(0,' + (k * 0.2).toFixed(1) + 'px,0)';
        pageHero.style.opacity = Math.max(0, 1 - k / 520).toFixed(3);
      }
    }
  }
  // with Lenis, update in the same frame as the smoothed scroll so parallax never lags the content
  if (lenis) lenis.on('scroll', update);
  else addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
})();
