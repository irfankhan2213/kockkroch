const mobile = window.matchMedia('(max-width: 749px)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function connectFilm(component) {
  const button = component.querySelector('[data-film-open]');
  const dialog = component.querySelector('dialog');
  const video = component.querySelector('video');

  if (!button || !dialog?.showModal || !video || component.dataset.launchConnected) return;

  component.dataset.launchConnected = 'true';
  component.hidden = false;

  const teaser = component.querySelector('[data-film-teaser]');
  const toggle = component.querySelector('[data-film-toggle]');
  let inView = false;
  let userPaused = false;

  function syncTeaser() {
    if (!teaser || !toggle) return;

    toggle.hidden = reducedMotion.matches;
    if (reducedMotion.matches || !inView || userPaused || dialog.open) {
      teaser.pause();
      return;
    }

    if (!teaser.getAttribute('src')) teaser.src = teaser.dataset.filmTeaser;
    teaser.play().catch(() => {
      // Keep the poster visible if autoplay is unavailable.
    });
  }

  if (teaser && toggle) {
    const updateToggle = () => {
      toggle.dataset.playing = String(!teaser.paused);
      toggle.setAttribute('aria-label', teaser.paused ? toggle.dataset.playLabel : toggle.dataset.pauseLabel);
    };

    teaser.addEventListener('playing', () => {
      teaser.dataset.ready = 'true';
      updateToggle();
    });
    teaser.addEventListener('pause', updateToggle);
    toggle.addEventListener('click', () => {
      userPaused = !teaser.paused;
      syncTeaser();
    });

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncTeaser();
    });
    observer.observe(component);
    reducedMotion.addEventListener('change', syncTeaser);
    component.closest('.shopify-section')?.addEventListener('shopify:section:unload', () => {
      observer.disconnect();
      reducedMotion.removeEventListener('change', syncTeaser);
    }, { once: true });
  }

  button.addEventListener('click', () => {
    const source = mobile.matches ? video.dataset.mobile : video.dataset.desktop;
    if (!source) return;

    const poster = mobile.matches ? video.dataset.mobilePoster : video.dataset.desktopPoster;
    if (poster) video.poster = poster;
    if (video.getAttribute('src') !== source) video.src = source;
    dialog.showModal();
    syncTeaser();
    video.play().catch(() => {
      // Native controls remain available if the browser blocks inline playback.
    });
  });

  dialog.addEventListener('close', () => {
    video.pause();
    syncTeaser();
    button.focus();
  });
}

function connectFilms(container) {
  container.querySelectorAll('[data-launch-film]').forEach(connectFilm);
}

connectFilms(document);
document.addEventListener('shopify:section:load', (event) => connectFilms(event.target));
