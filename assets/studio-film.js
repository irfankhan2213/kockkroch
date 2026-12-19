// Keep the native video element in the DOM. A Safari play gesture must not wait on a template or a fetch.
class StudioFilm extends HTMLElement {
  connectedCallback() {
    if (this.controller) return;
    const video = this.querySelector('video');
    const button = this.querySelector('button');
    const status = this.querySelector('[role="status"]');
    const direct = this.querySelector('a');
    if (!video || !button || !status) return;

    this.controller = new AbortController();
    const { signal } = this.controller;
    let timer;
    const fallback = video.dataset.fallback ||
      (video.canPlayType('application/vnd.apple.mpegurl') ? video.dataset.stream : '');
    let triedFallback = false;
    let attempt = 0;
    let requested = false;
    const cover = () => { this.dataset.cover = ''; };
    const reveal = () => {
      if (requested && !video.paused && video.readyState >= 2) delete this.dataset.cover;
    };

    const clear = () => {
      clearTimeout(timer);
      status.textContent = '';
    };
    const stop = () => {
      ++attempt;
      requested = false;
      video.pause();
      cover();
      button.hidden = false;
      video.controls = false;
      if (direct) direct.hidden = true;
      clear();
    };
    const fail = () => {
      if (!requested) return;
      clear();
      if (!triedFallback && fallback && video.currentSrc !== fallback) {
        triedFallback = true;
        video.src = fallback;
        play();
        return;
      }
      stop();
      if (direct) direct.hidden = false;
      status.textContent = 'Unable to play inline.';
    };
    const waiting = () => {
      if (!requested) return;
      clear();
      status.textContent = 'Loading film…';
      timer = setTimeout(fail, 8000);
    };
    const play = () => {
      const current = ++attempt;
      requested = true;
      if (direct) direct.hidden = true;
      button.hidden = true;
      video.controls = true;
      waiting();
      video.play().catch((error) => {
        if (!requested || current !== attempt || error.name === 'AbortError') return;
        if (error.name === 'NotAllowedError') {
          stop();
          if (direct) direct.hidden = false;
          status.textContent = 'Open the film in your browser to play it.';
        } else {
          fail();
        }
      });
    };

    cover();
    button.hidden = false;
    video.controls = false;
    button.addEventListener('click', (event) => {
      play();
      if (event.isTrusted) video.focus({ preventScroll: true });
    }, { signal });
    video.addEventListener('play', () => { requested = true; }, { signal });
    video.addEventListener('playing', () => {
      if (!requested || video.paused) return;
      clear();
      if (direct) direct.hidden = true;
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(reveal);
      else reveal();
    }, { signal });
    video.addEventListener('timeupdate', () => {
      if (this.hasAttribute('data-cover') && video.currentTime > 0) reveal();
    }, { signal });
    video.addEventListener('waiting', waiting, { signal });
    video.addEventListener('error', fail, { signal });
    video.addEventListener('pause', () => {
      if (!video.paused || video.error || !requested || video.ended) return;
      if (this.hasAttribute('data-cover')) stop();
      else { requested = false; clear(); }
    }, { signal });
    video.addEventListener('ended', () => {
      const restoreFocus = document.activeElement === video;
      stop();
      if (restoreFocus) button.focus({ preventScroll: true });
    }, { signal });
    this.closest('slideshow-component')?.addEventListener('slideshow:select', (event) => {
      if (!event.detail.slide?.contains(this)) stop();
    }, { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
    }, { signal });
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop();
    });
    observer.observe(this);
    signal.addEventListener('abort', () => {
      observer.disconnect();
      stop();
    }, { once: true });
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.controller = undefined;
  }
}

if (!customElements.get('studio-film')) customElements.define('studio-film', StudioFilm);
