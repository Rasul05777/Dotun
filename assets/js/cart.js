import { config } from './config.js';
import { changeQuantity, empty, escape, getCart, icon, messengerButtons, messengerLinks, money, productUrl, renderWithProducts, subscribe } from './main.js';

const container = document.querySelector('[data-cart]');

function renderItem({ product, quantity }) {
  const name = escape(product.name);
  const id = escape(product.id);
  return `<li class="cart-item" data-cart-item="${id}">
    <img src="${escape(product.images[0])}" width="88" height="74" loading="lazy" alt="">
    <div><h2><a href="${productUrl(product)}">${name}</a></h2>
      <p class="product-weight">${escape(product.weight)} · ${money(product.price)} за шт.</p>
      ${product.inStock ? '' : '<p class="product-weight">Нет в наличии</p>'}
    </div>
    <div class="quantity">
      <button class="icon-button" type="button" data-change="-1" aria-label="Уменьшить количество: ${name}">${icon('minus')}</button>
      <output aria-label="Количество: ${name}">${quantity}</output>
      <button class="icon-button" type="button" data-change="1" aria-label="Увеличить количество: ${name}" ${product.inStock ? '' : 'disabled'}>${icon('plus')}</button>
    </div>
    <div class="cart-line-end">
      <strong class="static-price">${money(product.price * quantity)}</strong>
      <button class="icon-button" type="button" data-change="remove" aria-label="Удалить: ${name}">${icon('close')}</button>
    </div>
  </li>`;
}

function orderText(items, total) {
  const lines = items.map(({ product, quantity }) =>
    `• ${product.name} (${product.weight}) — ${quantity} шт. × ${money(product.price)} = ${money(product.price * quantity)}`);
  return [config.demo ? 'Демонстрационный заказ' : `Заказ «${config.brand}»`, '', ...lines, '', `Итого: ${money(total)}`].join('\n');
}

function renderSummary(items) {
  const total = items.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);
  const message = orderText(items, total);
  const unavailable = items.some(({ product }) => !product.inStock);
  const links = config.demo || unavailable ? [] : messengerLinks(message);
  let status = 'Канал для заказов пока не указан.';
  if (config.demo) status = 'Демонстрационные товары и цены. Доступен предпросмотр заказа.';
  else if (unavailable) status = 'Удалите из корзины товары, которых нет в наличии, чтобы оформить заказ.';

  return `<aside class="cart-summary" aria-labelledby="cart-total">
    <h2 id="cart-total">Итого</h2>
    <p class="static-price" aria-live="polite">${money(total)}</p>
    ${links.length ? `<div class="button-row">${messengerButtons(links)}</div><p class="demo-note">Откроется черновик. Отправьте его в выбранном мессенджере.</p>` : `<p class="demo-note">${status}</p>`}
    <details>
      <summary>Текст заказа</summary>
      <p class="order-message">${escape(message)}</p>
    </details>
  </aside>`;
}

renderWithProducts(container, products => {
  const byId = new Map(products.map(product => [product.id, product]));
  const render = () => {
    const focused = document.activeElement?.closest('[data-change]');
    const id = focused?.closest('[data-cart-item]')?.dataset.cartItem;
    const previewOpen = container.querySelector('details')?.open;
    const items = Object.entries(getCart()).flatMap(([id, quantity]) => {
      const product = byId.get(id);
      return product ? [{ product, quantity }] : [];
    });
    container.innerHTML = items.length
      ? `<div class="cart-layout"><ul class="cart-items">${items.map(renderItem).join('')}</ul>${renderSummary(items)}</div>`
      : empty('Ваша корзина пока пуста.');
    if (previewOpen && items.length) container.querySelector('details').open = true;

    if (focused && id) {
      const matchingItem = [...container.querySelectorAll('[data-cart-item]')].find(item => item.dataset.cartItem === id);
      const next = matchingItem?.querySelector(`[data-change="${focused.dataset.change}"]`) ?? container.querySelector('button, a');
      next?.focus();
    }
  };

  container.addEventListener('click', event => {
    const button = event.target.closest('[data-change]');
    if (!button) return;
    const id = button.closest('[data-cart-item]').dataset.cartItem;
    const change = button.dataset.change === 'remove' ? -getCart()[id] : Number(button.dataset.change);
    changeQuantity(byId.get(id), change);
  });
  subscribe(type => { if (type === 'cart') render(); });
  render();
});
