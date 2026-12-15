// The second video begins one frame after the last entrance frame. It alone loops.
// Keep the last rendered frame on screen while the next native player starts.
class LaunchMotion extends HTMLElement {
  connectedCallback() {
    if (this.lifecycle) return;
    const [walk, pose] = this.querySelectorAll('video');
    const button = this.querySelector('button');
    const stage = this.querySelector('.launch-motion__stage');
    const dialog = this.closest('.launch-hero')?.querySelector('dialog');
    if (!walk || !pose || !stage || !button) return;

    this.lifecycle = new AbortController();
    const { signal } = this.lifecycle;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const saveData = navigator.connection?.saveData === true;
    const sessionKey = 'kk-entrance:' + walk.dataset.hd?.split('?')[0].split('/').slice(-2).join('/');
    let arrived = this.arrived || false;
    try { arrived ||= sessionStorage.getItem(sessionKey) === 'seen'; } catch {}
    let active = arrived ? pose : walk;
    let paused = false;
    let visible = false;
    let failed = false;
    let outstanding;
    let startTimer;
    const rendition = stage.clientHeight * (devicePixelRatio || 1) <= 720 ? 'sd' : 'hd';
    const load = (video) => {
      if (video.hasAttribute('src')) return;
      video.muted = true;
      video.defaultMuted = true;
      video.preload = 'auto';
      video.src = video.dataset[rendition].trim();
    };
    const updateButton = () => {
      button.setAttribute('aria-label', paused ? 'Play model movement' : 'Pause model movement');
      button.dataset.paused = String(paused);
    };
    const fallback = () => {
      clearTimeout(startTimer);
      failed = true;
      walk.pause();
      pose.pause();
      button.hidden = true;
      this.dataset.phase = 'still';
    };
    const retry = (video) => {
      if (signal.aborted || failed || video !== active) return;
      const compact = video.dataset.sd?.trim();
      if (video.currentTime > 0 || !compact || video.getAttribute('src') === compact) {
        fallback();
        return;
      }
      outstanding = null;
      video.src = compact;
      play();
    };
    const play = () => {
      if (signal.aborted || failed || saveData || reduced.matches) {
        if (failed || saveData || reduced.matches) this.dataset.phase = 'still';
        button.hidden = true;
        active.pause();
        return;
      }
      if (paused || document.hidden || !visible || dialog?.open) {
        clearTimeout(startTimer);
        active.pause();
        return;
      }
      if (outstanding === active || !active.paused) return;
      const video = active;
      load(video);
      // A stalled stream should leave an intentional still and a manual retry.
      if (!this.dataset.phase || ['still', 'waiting'].includes(this.dataset.phase)) {
        this.dataset.phase = 'waiting';
        clearTimeout(startTimer);
        startTimer = setTimeout(() => {
          if (signal.aborted || this.dataset.phase !== 'waiting') return;
          paused = true;
          video.pause();
          this.dataset.phase = 'still';
          button.hidden = false;
          updateButton();
        }, 3700);
      }
      outstanding = video;
      video.play().catch((e) => {
        if (signal.aborted || video !== active || e.name === 'AbortError') return;
        if (e.name === 'NotAllowedError') {
          clearTimeout(startTimer);
          paused = true;
          this.dataset.phase = 'still';
          button.hidden = false;
          updateButton();
        } else if (!video.error) fallback();
      }).finally(() => {
        if (outstanding === video) outstanding = null;
      });
    };

    // Both crops share a physical centre mark at x=960 in the 1200px walk
    // and x=240 in the 480px stance. On ultrawide screens start at the edge.
    let extra = 0;
    let callback;
    const align = () => {
      const progress = Math.max(0, Math.min(1, (walk.currentTime - .92) / 1.58));
      const remaining = (1 - progress) ** 2;
      walk.style.setProperty('--approach', (-extra * remaining).toFixed(2) + 'px');
    };
    const track = () => {
      align();
      if (!signal.aborted && active === walk && !walk.paused && walk.currentTime < 2.5) {
        callback = requestAnimationFrame(track);
      }
    };
    const size = new ResizeObserver(() => {
      extra = Math.max(0, walk.offsetLeft - walk.offsetWidth * .8 + 4);
      align();
    });
    size.observe(stage);
    walk.addEventListener('playing', () => {
      if (active !== walk) return;
      cancelAnimationFrame(callback);
      track();
      load(pose);
    }, { signal });
    for (const video of [walk, pose]) {
      video.addEventListener('playing', () => {
        if (active !== video || failed || paused || reduced.matches) return;
        clearTimeout(startTimer);
        this.dataset.phase = video === walk ? 'walk' : 'pose';
        button.hidden = false;
        updateButton();
      }, { signal });
      video.addEventListener('error', () => {
        if (signal.aborted) return;
        if (video === active) retry(video);
      }, { signal });
    }
    walk.addEventListener('ended', () => {
      this.arrived = true;
      try { sessionStorage.setItem(sessionKey, 'seen'); } catch {}
      active = pose;
      if (pose.error) retry(pose);
      else play();
    }, { signal });
    button.addEventListener('click', () => {
      paused = !paused;
      updateButton();
      play();
    }, { signal });
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      play();
    });
    watcher.observe(stage);
    const overlay = new MutationObserver(play);
    if (dialog) overlay.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    reduced.addEventListener('change', play, { signal });
    document.addEventListener('visibilitychange', play, { signal });
    window.addEventListener('pageshow', play, { signal });
    signal.addEventListener('abort', () => {
      clearTimeout(startTimer);
      cancelAnimationFrame(callback);
      size.disconnect();
      watcher.disconnect();
      overlay.disconnect();
      walk.pause();
      pose.pause();
    }, { once: true });
  }

  disconnectedCallback() {
    this.lifecycle?.abort();
    this.lifecycle = undefined;
  }
}
if (!customElements.get('launch-motion')) customElements.define('launch-motion', LaunchMotion);
