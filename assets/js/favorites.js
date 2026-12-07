import { bindProductButtons, empty, getFavorites, productCard, renderWithProducts, subscribe } from './main.js';

const container = document.querySelector('[data-favorites]');

renderWithProducts(container, products => {
  const render = () => {
    const focused = document.activeElement?.closest('[data-favorite]');
    const favorites = new Set(getFavorites());
    const selected = products.filter(product => favorites.has(product.id));
    container.innerHTML = selected.length ? selected.map(productCard).join('') : empty('У вас пока нет избранных товаров.');
    if (focused) container.querySelector('button, a[href]')?.focus();
  };
  bindProductButtons(container, products);
  subscribe(type => { if (type === 'favorites') render(); });
  render();
});
