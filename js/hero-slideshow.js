(() => {
  const slideshow = document.querySelector('.hero-slideshow');
  if (!slideshow) return;

  const slides = [...slideshow.querySelectorAll('.hero-slide')];
  const indicators = [...slideshow.querySelectorAll('.hero-slide-indicators button')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let activeIndex = 0;
  let timer;

  function show(index) {
    activeIndex = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === activeIndex);
      slide.setAttribute('aria-hidden', String(i !== activeIndex));
    });
    indicators.forEach((button, i) => {
      button.classList.toggle('is-active', i === activeIndex);
      if (i === activeIndex) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }

  function start() {
    window.clearInterval(timer);
    if (!reducedMotion) timer = window.setInterval(() => show(activeIndex + 1), 6000);
  }

  indicators.forEach((button, i) => button.addEventListener('click', () => {
    show(i);
    start();
  }));
  slideshow.addEventListener('mouseenter', () => window.clearInterval(timer));
  slideshow.addEventListener('mouseleave', start);
  slideshow.addEventListener('focusin', () => window.clearInterval(timer));
  slideshow.addEventListener('focusout', event => {
    if (!slideshow.contains(event.relatedTarget)) start();
  });

  show(0);
  start();
})();
