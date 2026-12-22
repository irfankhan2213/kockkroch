// Keep Shopify's native variant picker in control of price, stock and the cart.
class LaunchSizing extends HTMLElement {
  connectedCallback() {
    if (this.lifecycle) return;
    const dialog = this.querySelector('dialog');
    const open = this.querySelector('.kk-sizing__open');
    if (!dialog?.showModal || !open) return;
    this.lifecycle = new AbortController();
    const { signal } = this.lifecycle;
    const region = this.closest('.product-information, .shopify-section') || this.parentElement;
    const fieldset = () => region?.querySelector('variant-picker[data-product-id="' + this.dataset.product + '"]');
    const refresh = () => {
      const picker = fieldset();
      const selected = picker?.querySelector('input[type="radio"]:checked, option:checked');
      const size = selected?.value;
      this.querySelectorAll('tr[data-size]').forEach(row => {
        row.toggleAttribute('data-selected', row.dataset.size === size);
      });
      dialog.querySelectorAll('[data-fit-size]').forEach(cell => {
        cell.toggleAttribute('data-selected', cell.dataset.fitSize === size);
      });
      if (!size) return;
      for (const link of region.querySelectorAll('[data-fit-enquiry]')) {
        const url = new URL(link.href);
        url.searchParams.set('size', size);
        link.href = url.pathname + url.search + url.hash;
      }
    };
    // Only the main product owns the URL. Keep the Liquid fallback for other contexts.
    const primary = !window.Shopify?.designMode && this === document.querySelector('main kk-sizing');
    const guideHash = '#size-guide';
    let returnHash = '';
    const setHash = hash => {
      const url = new URL(location.href);
      url.hash = hash;
      try {
        history.replaceState(history.state, '', url);
      } catch { /* The guide still works in restricted embeds. */ }
    };
    const restoreHash = () => {
      if (primary && location.hash === guideHash) setHash(returnHash);
      returnHash = '';
    };
    const showGuide = () => {
      refresh();
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
    };
    if (primary) {
      dialog.id = guideHash.slice(1);
      open.setAttribute('href', guideHash);
      dialog.addEventListener('close', () => {
        if (!dialog.open) restoreHash();
      }, { signal });
      window.addEventListener('hashchange', () => {
        if (location.hash === guideHash) showGuide();
        else if (dialog.open) dialog.close();
      }, { signal });
      if (location.hash === guideHash) showGuide();
    }
    open.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showGuide();
      if (primary && location.hash !== guideHash) {
        returnHash = location.hash;
        setHash(guideHash);
      }
    }, { signal });
    dialog.addEventListener('click', event => {
      if (!(event.target instanceof Element)) return;
      if (event.target === dialog) {
        const bounds = dialog.getBoundingClientRect();
        if (event.clientY < bounds.top || event.clientY > bounds.bottom || event.clientX < bounds.left || event.clientX > bounds.right) dialog.close();
        return;
      }
      const toggle = event.target.closest('[data-unit]');
      if (toggle) {
        const unit = toggle.dataset.unit;
        if (unit !== 'in' && unit !== 'cm') return;
        dialog.querySelectorAll('[data-unit]').forEach(el => el.setAttribute('aria-pressed', String(el === toggle)));
        dialog.querySelectorAll('[data-cm][data-in]').forEach(cell => {
          cell.textContent = cell.dataset[unit];
        });
        dialog.querySelectorAll('[data-unit-label]').forEach(label => { label.textContent = unit; });
        return;
      }
      const link = event.target.closest('[data-pick]');
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const input = fieldset()?.querySelector('input[data-variant-id="' + link.dataset.pick + '"]');
      // Without the native control the variant link still opens the correct size.
      if (!input || input.disabled || input.getAttribute('aria-disabled') === 'true') return;
      event.preventDefault();
      dialog.close();
      // The native picker reads the URL synchronously, before the close event fires.
      restoreHash();
      input.focus({ preventScroll: true });
      if (!input.checked) input.click();
    }, { signal });
    region?.addEventListener('change', event => {
      if (fieldset()?.contains(event.target)) refresh();
    }, { signal });
    refresh();
  }

  disconnectedCallback() {
    this.lifecycle?.abort();
    this.lifecycle = null;
  }
}
if (!customElements.get('kk-sizing')) customElements.define('kk-sizing', LaunchSizing);
