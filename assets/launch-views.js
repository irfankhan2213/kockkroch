// Keep the native product URL. Carry a chosen studio view into the product slideshow.
function updateLinks(chooser) {
  const view = chooser.querySelector('input:checked')?.value;
  const section = chooser.closest('.launch-collection');
  if (!section || !view) return;
  for (const link of section.querySelectorAll('.launch-card__link')) {
    const url = new URL(link.href);
    if (view === 'front') url.searchParams.delete('look');
    else url.searchParams.set('look', view);
    link.href = url.pathname + url.search + url.hash;
  }
}

document.addEventListener('change', (event) => {
  const chooser = event.target instanceof Element && event.target.closest('.launch-views');
  if (chooser) updateLinks(chooser);
});
window.addEventListener('pageshow', () => document.querySelectorAll('.launch-views').forEach(updateLinks));

const studioGallery = 'main media-gallery[data-studio-gallery]';

// A cancelled CDN resize can otherwise leave Safari on a broken-image icon.
// Retry once with a smaller Shopify rendition, retaining the same file and version.
const photoSelector = studioGallery + ' img, .launch-card__media img';

function retryPhoto(photo) {
  if (!(photo instanceof HTMLImageElement) || !photo.matches(photoSelector) || photo.dataset.retried) return;
  const src = photo.currentSrc || photo.src;
  if (!src) return;
  const url = new URL(src, location.href);
  if (url.origin !== location.origin && url.hostname !== 'cdn.shopify.com') return;
  if (!url.pathname.includes('/files/') && !url.pathname.includes('/products/')) return;
  const width = photo.closest('.launch-gallery-view, .dialog-thumbnails-list') ? 156 : 720;
  url.searchParams.set('width', String(width));
  if (url.href === src) return;
  photo.dataset.retried = 'true';
  photo.src = url.href;
  photo.removeAttribute('srcset');
}

document.addEventListener('error', (event) => retryPhoto(event.target), true);
for (const photo of document.querySelectorAll(photoSelector)) {
  if (photo.complete && !photo.naturalWidth) retryPhoto(photo);
}

// Keep the shareable URL in step with a tap or a swipe, including the selected size.
document.addEventListener('slideshow:select', (event) => {
  const slider = event.target;
  if (!event.detail?.userInitiated || !(slider instanceof Element) || !slider.closest(studioGallery)) return;

  const button = slider.querySelectorAll('button.launch-gallery-view')[event.detail.index];
  const view = button?.dataset.studioView;
  if (!view) return;

  const url = new URL(location.href);
  if (view === 'front') url.searchParams.delete('look');
  else url.searchParams.set('look', view);
  if (url.href !== location.href) history.replaceState(history.state, '', url);
});

async function openLook() {
  const look = new URLSearchParams(location.search).get('look');
  if (!look || look === 'front') return;
  const slider = document.querySelector(studioGallery + ' slideshow-component');
  if (!slider) return;
  const views = Array.from(slider.querySelectorAll('button.launch-gallery-view'));
  const index = views.findIndex((button) => button.dataset.studioView === look);
  if (index < 1) return;

  // Fetch a shared photo before scrolling it into place. Safari otherwise leaves
  // a blank panel while a lazy image waits for the carousel to be visible.
  const photo = slider.querySelectorAll('slideshow-slide')[index]?.querySelector('img');
  if (photo) {
    photo.fetchPriority = 'high';
    photo.loading = 'eager';
  }

  await customElements.whenDefined('slideshow-component');
  if (!slider.isConnected) return;

  // Horizon finishes its initial layout on a scheduled frame and enables the
  // scroller on intersection. A selection made before then can reset to Front.
  const controller = new AbortController();
  const { signal } = controller;
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return;
    observer.disconnect();
    let attempts = 0;
    const selectLook = () => {
      if (signal.aborted || !slider.isConnected) return cancel();
      if (slider.hasAttribute('in-viewport') && slider.clientWidth) {
        slider.select(index, undefined, { animate: false });
        if (views[index].getAttribute('aria-selected') === 'true') return cancel();
      }
      if (++attempts < 8) requestAnimationFrame(selectLook);
      else cancel();
    };
    requestAnimationFrame(() => requestAnimationFrame(selectLook));
  });

  function cancel() {
    controller.abort();
    observer.disconnect();
  }

  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    slider.addEventListener(type, cancel, { once: true, passive: true, signal });
  }
  window.addEventListener('pagehide', cancel, { once: true, signal });
  observer.observe(slider);
}

openLook();
