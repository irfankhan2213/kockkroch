const portrait = matchMedia('(max-width: 749px) and (orientation: portrait)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function connectFilm(component) {
  const button = component.querySelector('[data-film-open]');
  const dialog = component.querySelector('dialog');
  const video = dialog?.querySelector('video');
  const direct = dialog?.querySelector('[data-film-direct]');
  if (!button || !dialog?.showModal || !video || component.dataset.launchConnected) return;

  component.dataset.launchConnected = 'true';
  const controller = new AbortController();
  const { signal } = controller;
  const teaser = component.querySelector('[data-film-teaser]');
  const toggle = component.querySelector('[data-film-toggle]');
  let inView = false;
  let userPaused = false;
  let timer;
  let fallback;

  function syncTeaser() {
    if (!teaser || !toggle) return;
    toggle.hidden = reducedMotion.matches || Boolean(teaser.error);
    if (toggle.hidden || !inView || userPaused || dialog.open || document.hidden) {
      teaser.pause();
      return;
    }
    if (!teaser.getAttribute('src')) teaser.src = teaser.dataset.filmTeaser;
    teaser.play().catch(() => {
      // The still is underneath the teaser. A blocked autoplay must never hide it.
      if (teaser.paused) toggle.hidden = true;
    });
  }

  if (teaser && toggle) {
    const updateToggle = () => {
      toggle.dataset.playing = String(!teaser.paused);
      toggle.setAttribute('aria-label', teaser.paused ? toggle.dataset.playLabel : toggle.dataset.pauseLabel);
    };
    teaser.addEventListener('playing', () => {
      teaser.dataset.ready = 'true';
      toggle.hidden = false;
      updateToggle();
    }, { signal });
    teaser.addEventListener('pause', updateToggle, { signal });
    teaser.addEventListener('error', () => {
      delete teaser.dataset.ready;
      toggle.hidden = true;
    }, { signal });
    toggle.addEventListener('click', () => {
      userPaused = !teaser.paused;
      syncTeaser();
    }, { signal });
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncTeaser();
    });
    observer.observe(component);
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    reducedMotion.addEventListener('change', syncTeaser, { signal });
  }

  const fail = () => {
    if (!dialog.open) return;
    clearTimeout(timer);
    if (fallback && !video.currentTime && video.getAttribute('src') !== fallback) {
      video.src = fallback;
      fallback = null;
      video.play().catch(() => {}); // Native controls permit manual retry on iOS.
    } else if (direct) {
      direct.hidden = false;
    }
  };

  video.addEventListener('error', fail, { signal });
  video.addEventListener('waiting', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!dialog.open || video.paused || video.readyState >= 3) return;
      if (direct) direct.hidden = false;
      if (!video.currentTime && video.readyState < 2) fail();
    }, 15000);
  }, { signal });
  for (const name of ['pause', 'playing']) {
    video.addEventListener(name, () => {
      clearTimeout(timer);
      if (name === 'playing' && direct) direct.hidden = true;
    }, { signal });
  }
  // Share the storefront player, so each recipient gets their own screen's crop.
  const primary = !window.Shopify?.designMode && component === document.querySelector('[data-launch-film]');
  const filmHash = '#film';
  let returnHash = '';
  function setHash(hash) {
    const url = new URL(location.href);
    url.hash = hash;
    try {
      history.replaceState(history.state, '', url);
    } catch { /* The player still works inside a restricted frame. */ }
  }
  function openFilm(fromLink) {
    if (dialog.open) return;
    const source = portrait.matches ? video.dataset.mobile : video.dataset.desktop;
    if (!source) return;
    fallback = portrait.matches ? video.dataset.mobileSmall : video.dataset.desktopSmall;
    if (direct) {
      direct.hidden = true;
      direct.href = source;
    }
    const poster = portrait.matches ? video.dataset.mobilePoster : video.dataset.desktopPoster;
    if (poster) video.poster = poster;
    const connection = navigator.connection;
    const limited = connection?.saveData || /^(slow-)?[23]g$/.test(connection?.effectiveType || '');
    const preferred = limited && fallback ? fallback : source;
    fallback = preferred === source ? fallback : source;
    if (video.error || video.getAttribute('src') !== preferred) video.src = preferred;
    if (video.ended) video.currentTime = 0;
    dialog.showModal();
    syncTeaser();
    if (!fromLink || (!reducedMotion.matches && !connection?.saveData && !document.hidden)) {
      video.play().catch(() => {}); // Native controls remain available if autoplay is declined.
    }
  }

  button.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openFilm(false);
    if (primary && dialog.open && location.hash !== filmHash) {
      returnHash = location.hash;
      setHash(filmHash);
    }
  }, { signal });

  if (primary) {
    // Keep the Liquid MP4 link as the fallback until the dialog is ready.
    button.setAttribute('href', filmHash);
    window.addEventListener('hashchange', () => {
      if (location.hash === filmHash) openFilm(true);
      else if (dialog.open) dialog.close();
    }, { signal });
    if (location.hash === filmHash) openFilm(true);
  }

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  }, { signal });
  dialog.addEventListener('close', () => {
    clearTimeout(timer);
    video.pause();
    if (primary && location.hash === filmHash) setHash(returnHash);
    returnHash = '';
    syncTeaser();
    button.focus({ preventScroll: true });
  }, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
    syncTeaser();
  }, { signal });
  component.closest('.shopify-section')?.addEventListener('shopify:section:unload', () => {
    controller.abort();
    clearTimeout(timer);
    video.pause();
    teaser?.pause();
  }, { once: true });
}

function connectFilms(container) {
  container.querySelectorAll('[data-launch-film]').forEach(connectFilm);
  // Loading only while open avoids Instagram requests on initial page load and audio after closing.
  for (const player of container.querySelectorAll('.launch-reels__player')) {
    const frame = player.querySelector('iframe[data-src]');
    if (!frame || player.dataset.launchConnected) continue;
    player.dataset.launchConnected = 'true';
    player.addEventListener('toggle', () => {
      if (player.matches(':popover-open')) frame.src = frame.dataset.src;
      else frame.removeAttribute('src');
    });
  }
}

connectFilms(document);
document.addEventListener('shopify:section:load', (event) => connectFilms(event.target));
