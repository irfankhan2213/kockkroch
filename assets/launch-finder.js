class LaunchFinder extends HTMLElement {
  connectedCallback() {
    if (this.lifecycle) return;
    const input = this.querySelector('input');
    const reset = this.querySelector('.kk-finder__reset');
    const result = this.querySelector('[role=status]');
    if (!input || !reset || !result) return;
    this.lifecycle = new AbortController();
    const { signal } = this.lifecycle;
    const items = Array.from(this.querySelectorAll('[data-style]'));
    const words = text => text.toLowerCase().replace(/k[ -]+0/g, 'k0').split(/[^a-z0-9]+/).filter(Boolean);
    const filter = () => {
      const terms = words(input.value);
      let count = 0;
      for (const item of items) {
        const kind = item.dataset.style.slice(0, 4);
        const extra = kind === 'K001' ? 'crew sweatshirt sweater'
          : kind === 'K005' ? 'hoodies hooded zip-up zipper sweatshirt'
          : 'hoodies hooded pullover sweatshirt';
        const tokens = words(item.dataset.style + ' ' + extra + ' black fleece 340 gsm fit drop 01 kock kroch');
        item.hidden = !terms.every(term => tokens.some(word => word.includes(term)));
        if (!item.hidden) count++;
      }
      result.textContent = count ? count + (count === 1 ? ' piece' : ' pieces') : 'No match. Try “hoodie”, “crewneck” or a style code.';
      reset.hidden = !terms.length;
    };
    const clear = () => { input.value = ''; filter(); };
    this.closest('dialog')?.addEventListener('close', clear, { signal });
    input.addEventListener('input', filter, { signal });
    reset.addEventListener('click', () => { clear(); input.focus(); }, { signal });
    filter();
  }
  disconnectedCallback() {
    this.lifecycle?.abort();
    this.lifecycle = null;
  }
}
if (!customElements.get('launch-finder')) customElements.define('launch-finder', LaunchFinder);
