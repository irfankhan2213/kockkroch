const mobile = window.matchMedia('(max-width: 749px)');

function connectFilm(component) {
  const button = component.querySelector('[data-film-open]');
  const dialog = component.querySelector('dialog');
  const video = component.querySelector('video');

  if (!button || !dialog?.showModal || !video || component.dataset.launchConnected) return;

  component.dataset.launchConnected = 'true';
  component.hidden = false;

  button.addEventListener('click', () => {
    const source = mobile.matches ? video.dataset.mobile : video.dataset.desktop;
    if (!source) return;

    if (video.getAttribute('src') !== source) video.src = source;
    dialog.showModal();
    video.play().catch(() => {
      // Native controls remain available if the browser blocks inline playback.
    });
  });

  dialog.addEventListener('close', () => {
    video.pause();
    button.focus();
  });
}

function connectFilms(container) {
  container.querySelectorAll('[data-launch-film]').forEach(connectFilm);
}

connectFilms(document);
document.addEventListener('shopify:section:load', (event) => connectFilms(event.target));
