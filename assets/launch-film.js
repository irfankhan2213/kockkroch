const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const mobile = window.matchMedia('(max-width: 749px)');

function connectFilm(frame) {
  const video = frame.querySelector('video');
  const button = frame.querySelector('button');

  if (!video || !button || frame.dataset.launchConnected) return;
  frame.dataset.launchConnected = 'true';
  button.hidden = false;

  let userPaused = false;
  let userStarted = false;

  function updateButton() {
    button.textContent = video.paused ? 'Play film' : 'Pause film';
  }

  function start() {
    const source = mobile.matches ? video.dataset.mobile : video.dataset.desktop;
    if (!source) return;

    if (video.getAttribute('src') !== source) video.src = source;
    video.play().catch(updateButton);
  }

  function syncMotion() {
    if (motion.matches && !userStarted) video.pause();
    else if (!userPaused) start();
  }

  button.addEventListener('click', () => {
    if (video.paused) {
      userPaused = false;
      userStarted = true;
      start();
    } else {
      userPaused = true;
      video.pause();
    }
  });

  video.addEventListener('playing', () => {
    frame.classList.add('launch-hero__frame--playing');
    updateButton();
  });
  video.addEventListener('pause', () => {
    if (motion.matches && !userStarted) frame.classList.remove('launch-hero__frame--playing');
    updateButton();
  });
  video.addEventListener('error', () => {
    frame.classList.remove('launch-hero__frame--playing');
    button.hidden = true;
  });

  motion.addEventListener('change', syncMotion);
  mobile.addEventListener('change', syncMotion);
  frame.closest('.shopify-section')?.addEventListener('shopify:section:unload', () => {
    motion.removeEventListener('change', syncMotion);
    mobile.removeEventListener('change', syncMotion);
  });
  syncMotion();
}

function connectFilms(container) {
  container.querySelectorAll('[data-launch-film]').forEach(connectFilm);
}

connectFilms(document);
document.addEventListener('shopify:section:load', (event) => connectFilms(event.target));
