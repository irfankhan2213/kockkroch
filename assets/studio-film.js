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
    let retryTimer;
    const original = video.querySelector('source[type="video/mp4"]')?.src;
    const smaller = video.dataset.fallback;
    const adaptive = video.canPlayType('application/vnd.apple.mpegurl') && video.dataset.stream;
    const connection = navigator.connection;
    const compact = smaller && (connection?.saveData || /^(slow-)?[23]g$/.test(connection?.effectiveType || '') ||
      (video.clientWidth > 0 && video.clientWidth * (window.devicePixelRatio || 1) <= 404));
    const sources = [...new Set([compact && smaller, original, smaller, adaptive].filter(Boolean))];
    let sourceIndex = 0;
    let failed = false;
    const prepare = () => {
      if (video.preload !== 'none' || video.getAttribute('src') || video.readyState >= 2) return;
      if (compact) video.src = smaller;
      video.preload = connection?.saveData ? 'metadata' : 'auto';
    };
    let attempt = 0;
    let requested = false;
    const cover = () => { this.dataset.cover = ''; };
    const reveal = () => {
      if (requested && !video.paused && video.readyState >= 2) delete this.dataset.cover;
    };

    const clear = () => {
      clearTimeout(timer);
      clearTimeout(retryTimer);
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
      if (!video.currentTime && sourceIndex + 1 < sources.length) {
        video.src = sources[++sourceIndex];
        play();
        return;
      }
      failed = true;
      stop();
      if (direct) direct.hidden = false;
      status.textContent = 'Unable to play inline.';
    };
    const waiting = () => {
      if (!requested) return;
      clear();
      status.textContent = 'Loading film…';
      timer = setTimeout(() => {
        if (requested && direct) direct.hidden = false;
      }, 7000);
      retryTimer = setTimeout(() => {
        if (!requested || video.currentTime > 0 || video.readyState >= 2) return;
        if (sourceIndex + 1 < sources.length) fail();
        else if (direct) direct.hidden = false;
      }, 20000);
    };
    const play = (fromButton = false) => {
      const current = ++attempt;
      if (fromButton && (failed || video.error)) {
        failed = false;
        sourceIndex = 0;
        if (sources.length) video.src = sources[0];
        else video.load();
      } else prepare();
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
      play(true);
      if (event.isTrusted) video.focus({ preventScroll: true });
    }, { signal });
    video.addEventListener('play', () => {
      if (video.paused) return;
      requested = true;
      if (this.hasAttribute('data-cover')) waiting();
    }, { signal });
    video.addEventListener('playing', () => {
      if (!requested || video.paused) return;
      clear();
      if (direct) direct.hidden = true;
      reveal();
      if (this.hasAttribute('data-cover')) video.requestVideoFrameCallback?.(reveal);
    }, { signal });
    video.addEventListener('timeupdate', () => {
      if (!requested || video.paused || video.currentTime <= 0 || video.readyState < 2) return;
      if (this.hasAttribute('data-cover')) reveal();
      if (status.textContent) {
        clear();
        if (direct) direct.hidden = true;
      }
    }, { signal });
    video.addEventListener('waiting', waiting, { signal });
    video.addEventListener('error', () => {
      if (video.error) fail();
    }, { signal });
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
      if (event.detail.slide?.contains(this)) {
        if (!connection?.saveData) prepare();
      } else stop();
    }, { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
    }, { signal });
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop();
      else if (!connection?.saveData && entry.intersectionRatio > .45) prepare();
    }, { threshold: [0, .45] });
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
