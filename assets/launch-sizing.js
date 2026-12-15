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
      if (!size) return;
      for (const link of region.querySelectorAll('[data-fit-enquiry]')) {
        const url = new URL(link.href);
        url.searchParams.set('size', size);
        link.href = url.pathname + url.search + url.hash;
      }
    };
    open.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      refresh();
      dialog.showModal();
      dialog.scrollTop = 0;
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
        dialog.querySelectorAll('[data-unit]').forEach(el => el.setAttribute('aria-pressed', String(el === toggle)));
        dialog.querySelectorAll('[data-cm]').forEach(cell => {
          cell.textContent = unit === 'cm' ? cell.dataset.cm : (Number(cell.dataset.cm) / 2.54).toFixed(1);
        });
        dialog.querySelector('[data-unit-label]').textContent = unit;
        return;
      }
      const link = event.target.closest('[data-pick]');
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const input = fieldset()?.querySelector('input[data-variant-id="' + link.dataset.pick + '"]');
      // Without the native control the variant link still opens the correct size.
      if (!input || input.disabled || input.getAttribute('aria-disabled') === 'true') return;
      event.preventDefault();
      dialog.close();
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
