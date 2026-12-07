import { config } from './config.js';

const activeCategories = config.categories.filter(category => category.enabled !== false);
const currency = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 });
const keys = { cart: 'datuna.cart.v1', favorites: 'datuna.favorites.v1' };
const store = {};
const quantityLimit = 99;
let productsPromise;
let toastTimer;

export const money = value => currency.format(value);
export const escape = value => String(value ?? '').replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

export function icon(name, classes = '') {
  return `<svg class="icon ${classes}" aria-hidden="true"><use href="assets/icons/sprite.svg#${name}"></use></svg>`;
}

export function productUrl(product) {
  return `product.html?slug=${encodeURIComponent(product.slug)}`;
}

export function categoryOf(id) {
  return activeCategories.find(category => category.id === id);
}

export function getProducts() {
  productsPromise ??= fetch('assets/data/products.json')
    .then(response => {
      if (!response.ok) throw new Error('Каталог недоступен');
      return response.json();
    })
    .then(products => products.filter(product => categoryOf(product.category)));
  return productsPromise;
}

function read(type) {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(keys[type]));
  } catch {
    saved = null;
  }

  if (type === 'favorites') {
    return Array.isArray(saved) ? [...new Set(saved.filter(id => typeof id === 'string'))] : [];
  }
  return Object.fromEntries(Object.entries(saved ?? {}).filter(([id, quantity]) =>
    id && Number.isInteger(quantity) && quantity > 0 && quantity <= quantityLimit));
}

function save(type, value) {
  store[type] = value;
  let persisted = true;
  try {
    localStorage.setItem(keys[type], JSON.stringify(value));
  } catch {
    persisted = false;
  }
  document.dispatchEvent(new CustomEvent('datuna:change', { detail: type }));
  return persisted;
}

export const getCart = () => store.cart;
export const getFavorites = () => store.favorites;
export const subscribe = handler => document.addEventListener('datuna:change', event => handler(event.detail));

export function notify(message) {
  const toast = document.querySelector('.toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toastTimer = setTimeout(() => { toast.textContent = ''; }, 3400);
}

export function changeQuantity(product, change) {
  const current = Object.hasOwn(store.cart, product.id) ? store.cart[product.id] : 0;
  if (change > 0 && !product.inStock) return;
  if (change > 0 && current >= quantityLimit) {
    notify(`Максимум ${quantityLimit} единиц одного товара`);
    return;
  }

  const next = { ...store.cart };
  const quantity = current + change;
  if (quantity > 0) next[product.id] = quantity;
  else delete next[product.id];
  const persisted = save('cart', next);
  if (!persisted) notify('Корзина обновлена только на этой странице');
  else if (current === 0 && change > 0) notify('Товар добавлен в корзину');
  else if (quantity <= 0) notify('Товар удалён из корзины');
}

function toggleFavorite(product) {
  const hasProduct = store.favorites.includes(product.id);
  const next = hasProduct ? store.favorites.filter(id => id !== product.id) : [...store.favorites, product.id];
  const persisted = save('favorites', next);
  if (!persisted) notify('Избранное обновлено только на этой странице');
  else notify(hasProduct ? 'Товар удалён из избранного' : 'Товар добавлен в избранное');
}

export function favoriteButton(product) {
  const pressed = store.favorites.includes(product.id);
  return `<button class="icon-button favorite-button" type="button" aria-pressed="${pressed}" aria-label="Избранное: ${escape(product.name)}" data-favorite="${escape(product.id)}">${icon('heart')}</button>`;
}

export function addButton(product, compact = false) {
  const name = product.inStock ? `В корзину: ${product.name}` : `Нет в наличии: ${product.name}`;
  return `<button class="button button-primary${compact ? ' add-button' : ''}" type="button" data-add="${escape(product.id)}" aria-label="${escape(name)}" ${product.inStock ? '' : 'disabled'}>
    ${icon('bag')}${compact ? '' : product.inStock ? 'В корзину' : 'Нет в наличии'}
  </button>`;
}

export function productCard(product) {
  const name = escape(product.name);
  const link = productUrl(product);
  return `<article class="product-card">
    ${favoriteButton(product)}
    <a class="product-image" href="${link}" tabindex="-1" aria-hidden="true">
      <img src="${escape(product.images[0])}" width="176" height="166" loading="lazy" decoding="async" alt="">
    </a>
    <h3><a href="${link}">${name}</a></h3>
    <p class="product-weight">${escape(product.weight)}${product.inStock ? '' : ' · Нет в наличии'}</p>
    <div class="price-row"><span class="static-price">${money(product.price)}</span>${addButton(product, true)}</div>
  </article>`;
}

export function bindProductButtons(container, products) {
  const byId = new Map(products.map(product => [product.id, product]));
  container.addEventListener('click', event => {
    const button = event.target.closest('button[data-add], button[data-favorite]');
    if (!button || !container.contains(button)) return;
    const product = byId.get(button.dataset.add ?? button.dataset.favorite);
    if (!product) return;
    if (button.hasAttribute('data-add')) changeQuantity(product, 1);
    else toggleFavorite(product);
  });
}

export function empty(message, withLink = true) {
  return `<div class="empty"><p>${escape(message)}</p>${withLink ? `<a class="text-link" href="catalog.html">Перейти в каталог ${icon('arrow')}</a>` : ''}</div>`;
}

export async function renderWithProducts(container, render) {
  try {
    render(await getProducts());
  } catch (error) {
    console.error(error);
    container.innerHTML = empty('Каталог временно недоступен. Обновите страницу для повторной попытки.', false);
  } finally {
    container.setAttribute('aria-busy', 'false');
  }
}

export function setupTabs(container, label, initialCategory, onSelect) {
  container.innerHTML = [{ id: '', short: label }, ...activeCategories].map(category =>
    `<button type="button" data-category="${category.id}" aria-pressed="${category.id === initialCategory}">${escape(category.short)}</button>`).join('');

  container.addEventListener('click', event => {
    const button = event.target.closest('button[data-category]');
    if (!button) return;
    for (const candidate of container.querySelectorAll('button')) {
      candidate.setAttribute('aria-pressed', String(candidate === button));
    }
    onSelect(button.dataset.category);
  });
}

export function messengerLinks(message) {
  const links = [];
  const whatsapp = config.messengers.whatsapp.replace(/[\s()+-]/g, '');
  const telegram = config.messengers.telegram.trim().replace(/^@/, '');
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  if (/^[1-9]\d{6,14}$/.test(whatsapp)) links.push({ name: 'WhatsApp', url: `https://wa.me/${whatsapp}${query}` });
  if (/^[a-zA-Z0-9_]{5,32}$/.test(telegram)) links.push({ name: 'Telegram', url: `https://t.me/${telegram}${query}` });
  return links;
}

export function messengerButtons(links) {
  return links.map(({ name, url }) => `<a class="button button-primary" href="${escape(url)}" target="_blank" rel="noopener noreferrer">${icon('chat')} ${name}</a>`).join('');
}

function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

export function addStructuredData(data) {
  if (config.demo) return;
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify({ '@context': 'https://schema.org', ...data });
  document.head.append(script);
}

function showContacts() {
  const { address, phone, email, socials } = config.contacts;
  const items = [];
  const tel = phone.replace(/[^+\d]/g, '');
  if (/^\+?\d{7,15}$/.test(tel)) items.push(`<a href="tel:${tel}">${escape(phone)}</a>`);
  if (/^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(email)) items.push(`<a href="mailto:${escape(email)}">${escape(email)}</a>`);
  if (address) items.push(escape(address));
  for (const { name, url } of [...messengerLinks(), ...socials]) {
    const href = httpsUrl(url);
    if (href && name) items.push(`<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${escape(name)}</a>`);
  }
  if (items.length) {
    const markup = `<ul class="contact-list">${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
    for (const container of document.querySelectorAll('[data-contacts]')) container.innerHTML = markup;
  }

  const links = messengerLinks(config.cooperationMessage);
  const cooperation = document.querySelector('[data-cooperation]');
  if (cooperation && links.length) cooperation.innerHTML = messengerButtons(links);

  const homeLink = document.querySelector('[data-wholesale-link]');
  if (homeLink && links.length === 1) {
    homeLink.href = links[0].url;
    homeLink.target = '_blank';
    homeLink.rel = 'noopener noreferrer';
  }
}

function updateCounters() {
  const count = Object.values(store.cart).reduce((total, quantity) => total + quantity, 0);
  const badge = document.querySelector('[data-cart-count]');
  badge.textContent = count > quantityLimit ? '99+' : count;
  badge.closest('a').setAttribute('aria-label', `Корзина: ${count}`);
}

function setupMenu() {
  const button = document.querySelector('[data-menu]');
  const nav = document.querySelector('#navigation');
  const media = matchMedia('(max-width: 790px)');
  const toggle = open => {
    nav.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    button.innerHTML = icon(open ? 'close' : 'menu');
  };
  button.hidden = false;
  nav.closest('header').classList.add('menu-ready');

  button.addEventListener('click', () => {
    const open = !nav.classList.contains('is-open');
    toggle(open);
    if (open) nav.querySelector('a').focus();
  });
  nav.addEventListener('click', event => { if (event.target.closest('a')) toggle(false); });
  media.addEventListener('change', () => toggle(false));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      toggle(false);
      button.focus();
    }
  });

  for (const link of nav.querySelectorAll('a[href]')) {
    if (new URL(link.href).pathname === location.pathname && !link.hash) link.setAttribute('aria-current', 'page');
  }
}

function setupHomepage() {
  const categories = document.querySelector('[data-categories]');
  categories.innerHTML = activeCategories.map(category => `
    <a class="category-card" href="catalog.html?category=${encodeURIComponent(category.id)}">
      <img src="assets/images/categories/${escape(category.image)}" width="240" height="116" alt="" loading="lazy" decoding="async">
      ${icon(category.icon)}
      <span class="category-label"><strong>${escape(category.name)}</strong>${category.description ? `<small>${escape(category.description)}</small>` : ''}</span>
      <span class="category-arrow">${icon('arrow')}</span>
    </a>`).join('');

  const list = document.querySelector('[data-bestsellers]');
  const tabs = document.querySelector('[data-tabs]');
  const controls = [...document.querySelectorAll('[data-slide]')];
  let category = '';
  const updateControls = () => {
    controls[0].disabled = list.scrollLeft <= 2;
    controls[1].disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 2;
  };

  renderWithProducts(list, products => {
    const bestsellers = products.filter(product => product.isBestseller);
    const render = () => {
      const shown = bestsellers.filter(product => !category || product.category === category);
      list.innerHTML = shown.length ? shown.map(productCard).join('') : empty('В этой категории пока нет хитов продаж.');
      list.scrollLeft = 0;
      updateControls();
    };
    setupTabs(tabs, 'Хиты продаж', '', selected => { category = selected; render(); });
    bindProductButtons(list, bestsellers);
    render();
  });

  for (const button of controls) {
    button.addEventListener('click', () => {
      const card = list.querySelector('.product-card');
      if (!card) return;
      const gap = parseFloat(getComputedStyle(list).columnGap);
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
      list.scrollBy({ left: Number(button.dataset.slide) * (card.offsetWidth + gap), behavior });
    });
  }
  list.addEventListener('scroll', updateControls, { passive: true });
  new ResizeObserver(updateControls).observe(list);

  const url = httpsUrl(config.siteUrl);
  const { address, phone, email, socials } = config.contacts;
  addStructuredData({
    '@type': 'Organization',
    name: config.brand,
    ...(url && { url, logo: new URL('assets/images/brand/logo.webp', url).href }),
    ...(address && { address }),
    ...(phone && { telephone: phone }),
    ...(email && { email }),
    sameAs: socials.map(({ url: social }) => httpsUrl(social)).filter(Boolean),
  });
}

store.cart = read('cart');
store.favorites = read('favorites');
window.addEventListener('storage', event => {
  for (const type of Object.keys(keys)) {
    if (event.key !== keys[type] && event.key !== null) continue;
    store[type] = read(type);
    document.dispatchEvent(new CustomEvent('datuna:change', { detail: type }));
  }
});

subscribe(type => {
  if (type === 'cart') updateCounters();
  if (type === 'favorites') {
    for (const button of document.querySelectorAll('[data-favorite]')) {
      button.setAttribute('aria-pressed', String(store.favorites.includes(button.dataset.favorite)));
    }
  }
});
updateCounters();
setupMenu();
showContacts();

for (const note of document.querySelectorAll('[data-demo]')) note.hidden = !config.demo;
for (const link of document.querySelectorAll('[data-gift]')) link.hidden = !categoryOf('gift');
if (document.body.dataset.page === 'index') setupHomepage();
