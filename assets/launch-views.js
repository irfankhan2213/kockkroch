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

async function openLook() {
  const look = new URLSearchParams(location.search).get('look');
  if (!['on-him', 'on-her', 'detail'].includes(look)) return;
  const gallery = document.querySelector('main media-gallery[data-studio-gallery]');
  const slider = gallery?.querySelector('slideshow-component');
  const target = slider?.querySelector(`button[data-studio-view="${look}"]`);
  if (!slider || !target) return;
  const index = Array.from(target.parentElement.children).indexOf(target);
  if (index < 0) return;
  await customElements.whenDefined('slideshow-component');
  requestAnimationFrame(() => {
    if (slider.isConnected) slider.select(index, undefined, { animate: false });
  });
}

openLook();
