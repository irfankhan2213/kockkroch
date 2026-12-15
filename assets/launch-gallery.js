// The thumbnails are a radio group, so arrow-key selection also works without JavaScript.
class LaunchGallery extends HTMLElement {
  connectedCallback() {
    if (this.controller) return;
    this.controller = new AbortController();
    const { signal } = this.controller;
    const zoom = this.querySelector('dialog');
    const views = Array.from(this.querySelectorAll('input[type=radio]'));
    const film = this.querySelector('video');
    const stage = this.querySelector('fieldset');
    if (!stage || !views.length) return;
    stage.addEventListener('change', () => {
      if (film && !this.querySelector('input[value=film]:checked')) film.pause();
    }, { signal });
    // A deliberate tap on Film plays inline. Swipes and arrow keys only change views.
    stage.addEventListener('click', (event) => {
      if (!film || !event.isTrusted || event.detail === 0) return;
      const label = event.target.closest('label');
      if (label?.control?.value !== 'film') return;
      const button = this.querySelector('studio-film button');
      if (button && !button.hidden) button.click();
      else if (film.paused) film.play().catch(() => {});
    }, { signal });

    // Leave vertical scrolling, two-finger gestures and the native player to the browser.
    let start;
    stage.addEventListener('touchstart', (event) => {
      start = event.touches.length === 1 && event.target.closest('.launch-gallery__slide a')
        ? event.touches[0] : null;
    }, { signal, passive: true });
    stage.addEventListener('touchend', (event) => {
      if (!start || event.touches.length) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.7) return;
      const current = views.findIndex((input) => input.checked);
      const direction = (this.matches(':dir(rtl)') ? dx : -dx) > 0 ? 1 : -1;
      views[(current + direction + views.length) % views.length].click();
    }, { signal, passive: true });
    if (!zoom?.showModal) return;
    stage.addEventListener('click', (event) => {
      const link = event.target.closest('.launch-gallery__slide a');
      if (!link || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      const image = new Image();
      image.alt = link.querySelector('img').alt;
      image.src = link.href;
      image.addEventListener('error', () => { image.src = link.querySelector('img').currentSrc; }, { once: true });
      zoom.append(image);
      zoom.showModal();
      zoom.scrollTo(0, 0);
    }, { signal });
    zoom.addEventListener('click', (event) => {
      if (event.target === zoom || event.target.tagName === 'IMG') zoom.close();
    }, { signal });
    zoom.addEventListener('close', () => zoom.querySelector('img')?.remove(), { signal });
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
  }
}

if (!customElements.get('launch-gallery')) customElements.define('launch-gallery', LaunchGallery);
