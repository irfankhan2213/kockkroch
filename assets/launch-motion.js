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
    // Returning from a product, a menu anchor or the cart should land on the stance.
    let arrived = this.arrived || Boolean(location.hash && location.hash !== '#PageTop');
    try { arrived ||= sessionStorage.getItem(sessionKey) === 'seen'; } catch {}
    let active = arrived ? pose : walk;
    let paused = false;
    let visible = false;
    let failed = false;
    let outstanding;
    let startTimer;
    let drawRaf;
    let frameId;
    let rendering;
    const reducedNetwork = /^(slow-)?[23]g$/.test(navigator.connection?.effectiveType || '');
    const rendition = stage.clientHeight * (devicePixelRatio || 1) <= 720 || reducedNetwork ? 'sd' : 'hd';

    // WebGL alpha key removes the studio white backdrop directly into transparent RGBA so Safari, Android, and desktop never paint an opaque rectangle.
    const createKeyer = (video) => {
      const canvas = document.createElement('canvas');
      canvas.className = video.className;
      canvas.setAttribute('aria-hidden', 'true');
      const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
      if (!gl) return null;
      const vsSrc = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
      const fsSrc = 'precision mediump float;uniform sampler2D t;varying vec2 uv;void main(){vec4 c=texture2D(t,uv);float a=clamp(-0.35*c.r-0.9*c.g-2.75*c.b+3.75,0.,1.);vec3 rgb=(a>0.02&&a<0.98)?clamp((c.rgb-(1.-a))/max(a,0.05),0.,1.):c.rgb;gl_FragColor=vec4(rgb*a,a);}';
      const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
      };
      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      const prog = vs && fs ? gl.createProgram() : null;
      if (!prog) return null;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.clearColor(0, 0, 0, 0);
      canvas.addEventListener('webglcontextlost', () => {
        keyers.delete(video);
        if (video === active) delete this.dataset.keyed;
        canvas.remove();
      }, { once: true, signal });
      stage.appendChild(canvas);
      return {
        canvas,
        draw: () => {
          if (gl.isContextLost()) return null;
          if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return false;
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            gl.viewport(0, 0, canvas.width, canvas.height);
          }
          try {
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            return true;
          } catch {
            canvas.remove();
            return null;
          }
        },
        destroy: () => {
          gl.deleteTexture(tex);
          gl.deleteBuffer(buf);
          gl.deleteProgram(prog);
          canvas.remove();
        },
      };
    };
    const keyers = new Map();
    // Create a GPU context only for a video that has a decoded frame.
    const attempted = new Set();
    const drawFrame = (video) => {
      if (!attempted.has(video)) {
        attempted.add(video);
        try {
          const keyer = createKeyer(video);
          if (keyer) keyers.set(video, keyer);
        } catch { /* The SVG key remains available without WebGL. */ }
      }
      const k = keyers.get(video);
      if (!k) {
        delete this.dataset.keyed;
        return;
      }
      const ok = k.draw();
      if (ok === null) {
        k.destroy();
        keyers.delete(video);
        delete this.dataset.keyed;
      } else if (ok) {
        this.dataset.keyed = 'webgl';
      }
    };
    const cancelRender = () => {
      cancelAnimationFrame(drawRaf);
      if (frameId != null) rendering?.cancelVideoFrameCallback?.(frameId);
      frameId = undefined;
    };
    const pumpRender = () => {
      cancelRender();
      if (signal.aborted || paused || document.hidden || !visible || dialog?.open || failed || active.paused) return;
      drawFrame(active);
      if (!keyers.has(active)) return;
      rendering = active;
      if (active.requestVideoFrameCallback) frameId = active.requestVideoFrameCallback(pumpRender);
      else drawRaf = requestAnimationFrame(pumpRender);
    };

    const load = (video) => {
      if (video.hasAttribute('src')) return;
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.defaultMuted = true;
      video.preload = 'auto';
      video.src = video.dataset[rendition].trim();
    };
    // Prime only the selected take while the intro is on screen.
    if (!saveData && !reduced.matches && !document.hidden && !location.hash) {
      const rect = stage.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) load(active);
    }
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
    const startPose = (skipWalk = false) => {
      clearTimeout(startTimer);
      outstanding = null;
      active = pose;
      if (skipWalk) {
        // Release an abandoned range request before starting the pose on a slow link.
        walk.pause();
        walk.removeAttribute('src');
        walk.load();
      }
      if (skipWalk || pose.readyState < 2) this.dataset.phase = 'poster';
      if (pose.error) retry(pose);
      else play();
    };
    const retry = (video) => {
      if (signal.aborted || failed || video !== active) return;
      const compact = video.dataset.sd?.trim();
      if (video.currentTime > 0 || !compact || video.getAttribute('src') === compact) {
        if (video === walk) startPose(true);
        else fallback();
        return;
      }
      outstanding = null;
      video.src = compact;
      play();
    };
    const play = () => {
      if (signal.aborted || failed || saveData || reduced.matches) {
        cancelRender();
        clearTimeout(startTimer);
        if (failed || saveData || reduced.matches) this.dataset.phase = 'still';
        button.hidden = true;
        active.pause();
        return;
      }
      if (paused || document.hidden || !visible || dialog?.open) {
        cancelRender();
        clearTimeout(startTimer);
        active.pause();
        return;
      }
      if (document.documentElement.classList.contains('launch-intro-active')) {
        load(active);
        return;
      }
      if (outstanding === active || !active.paused) return;
      const video = active;
      load(video);
      // Keep a still visible until the player actually has a frame.
      if (!this.dataset.phase || ['still', 'waiting', 'poster'].includes(this.dataset.phase)) {
        this.dataset.phase = video === pose ? 'poster' : 'waiting';
        clearTimeout(startTimer);
        startTimer = setTimeout(() => {
          if (signal.aborted || video !== active || !['waiting', 'poster'].includes(this.dataset.phase)) return;
          // If the entrance is late, keep the aligned poster until the stance is ready.
          if (!video.paused && video.readyState >= 2 && video.currentTime > 0) return;
          if (video === walk) {
            startPose(true);
            return;
          }
          const compact = video.dataset.sd?.trim();
          if (compact && video.getAttribute('src') !== compact && video.readyState < 2) {
            outstanding = null;
            video.pause();
            video.src = compact;
            play();
          }
          // Leave the last rendition buffering. Its playing event can still
          // replace the poster without a second tap when the network recovers.
        }, video === walk ? 2050 : 9500);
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
      stage.style.setProperty('--approach', (-extra * remaining).toFixed(2) + 'px');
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
        if (video === pose) {
          this.arrived = true;
          try { sessionStorage.setItem(sessionKey, 'seen'); } catch {}
        }
        button.hidden = false;
        updateButton();
        pumpRender();
      }, { signal });
      video.addEventListener('loadeddata', () => {
        if (video === active && !failed && !reduced.matches && visible) drawFrame(video);
      }, { signal });
      video.addEventListener('error', () => {
        if (signal.aborted) return;
        if (video === active) retry(video);
      }, { signal });
    }
    walk.addEventListener('ended', () => {
      if (active !== walk) return;
      this.arrived = true;
      try { sessionStorage.setItem(sessionKey, 'seen'); } catch {}
      startPose();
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
    window.addEventListener('launch:intro-done', play, { signal });
    signal.addEventListener('abort', () => {
      clearTimeout(startTimer);
      cancelAnimationFrame(callback);
      cancelRender();
      keyers.forEach((k) => k.destroy());
      keyers.clear();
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
