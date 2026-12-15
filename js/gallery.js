(() => {
  const track = document.querySelector('#fieldGallery');
  if (!track) return;

  const carousel = track.closest('.gallery-carousel');
  const slides = [...track.querySelectorAll('figure')];
  const previous = carousel.querySelector('.gallery-prev');
  const next = carousel.querySelector('.gallery-next');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let current = 0;
  let timer;

  const visibleSlides = () => window.innerWidth <= 560 ? 1 : window.innerWidth <= 900 ? 2 : 3;
  const maxIndex = () => Math.max(0, slides.length - visibleSlides());

  function show(index) {
    current = (index + maxIndex() + 1) % (maxIndex() + 1);
    track.scrollTo({
      left: slides[current].offsetLeft - slides[0].offsetLeft,
      behavior: reducedMotion ? 'auto' : 'smooth'
    });
  }

  function stop() {
    window.clearInterval(timer);
  }

  function start() {
    stop();
    if (!reducedMotion) timer = window.setInterval(() => show(current >= maxIndex() ? 0 : current + 1), 5000);
  }

  previous.addEventListener('click', () => { show(current - 1); start(); });
  next.addEventListener('click', () => { show(current >= maxIndex() ? 0 : current + 1); start(); });
  carousel.addEventListener('mouseenter', stop);
  carousel.addEventListener('mouseleave', start);
  carousel.addEventListener('focusin', stop);
  carousel.addEventListener('focusout', event => {
    if (!carousel.contains(event.relatedTarget)) start();
  });
  window.addEventListener('resize', () => show(Math.min(current, maxIndex())));

  show(0);
  start();
})();
