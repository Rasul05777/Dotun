import { config } from './config.js';

const activeCategories = config.categories.filter(category => category.enabled !== false);
const currency = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 });
const favoritesKey = 'datuna.favorites.v1';
let favorites = readFavorites();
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

function readFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(favoritesKey));
    return Array.isArray(saved) ? [...new Set(saved.filter(id => typeof id === 'string'))] : [];
  } catch {
    return [];
  }
}

function announceFavoritesChange() {
  document.dispatchEvent(new Event('datuna:favorites-change'));
}

export const getFavorites = () => favorites;
export const subscribe = handler => document.addEventListener('datuna:favorites-change', handler);

export function notify(message) {
  const toast = document.querySelector('.toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toastTimer = setTimeout(() => { toast.textContent = ''; }, 3400);
}

function toggleFavorite(product) {
  const hasProduct = favorites.includes(product.id);
  favorites = hasProduct ? favorites.filter(id => id !== product.id) : [...favorites, product.id];
  let persisted = true;
  try {
    localStorage.setItem(favoritesKey, JSON.stringify(favorites));
  } catch {
    persisted = false;
  }
  announceFavoritesChange();
  if (!persisted) notify('Избранное обновлено только на этой странице');
  else notify(hasProduct ? 'Товар удалён из избранного' : 'Товар добавлен в избранное');
}

export function favoriteButton(product) {
  const pressed = favorites.includes(product.id);
  return `<button class="icon-button favorite-button" type="button" aria-pressed="${pressed}" aria-label="Избранное: ${escape(product.name)}" data-favorite="${escape(product.id)}">${icon('heart')}</button>`;
}

export function whatsappButton(product, compact = false) {
  if (!product.inStock) return '';
  const message = `Здравствуйте! Хочу заказать товар «${product.name}» (${product.weight}).`;
  const url = whatsappUrl(message);
  if (!url) return compact ? '' : '<p class="demo-note">Номер WhatsApp уточняется.</p>';

  return `<a class="button button-primary${compact ? ' whatsapp-button' : ''}" href="${url}" target="_blank" rel="noopener noreferrer" aria-label="Написать в WhatsApp: ${escape(product.name)}">${icon('whatsapp')}${compact ? '' : 'Написать в WhatsApp'}</a>`;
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
    <div class="price-row"><span class="static-price">${money(product.price)}</span>${whatsappButton(product, true)}</div>
  </article>`;
}

export function bindFavoriteButtons(container, products) {
  const byId = new Map(products.map(product => [product.id, product]));
  container.addEventListener('click', event => {
    const button = event.target.closest('button[data-favorite]');
    if (!button || !container.contains(button)) return;
    const product = byId.get(button.dataset.favorite);
    if (product) toggleFavorite(product);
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

function whatsappUrl(message) {
  const phone = config.messengers.whatsapp.replace(/[\s()+-]/g, '');
  if (!/^[1-9]\d{6,14}$/.test(phone)) return '';
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${phone}${query}`;
}

function messengerLinks(message) {
  const links = [];
  const whatsapp = whatsappUrl(message);
  const telegram = config.messengers.telegram.trim().replace(/^@/, '');
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  if (whatsapp) links.push({ name: 'WhatsApp', url: whatsapp });
  if (/^[a-zA-Z0-9_]{5,32}$/.test(telegram)) links.push({ name: 'Telegram', url: `https://t.me/${telegram}${query}` });
  return links;
}

function messengerButtons(links) {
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
      <picture>
        ${category.mobileImage ? `<source media="(max-width: 580px)" srcset="assets/images/categories/${escape(category.mobileImage)}">` : ''}
        <img src="assets/images/categories/${escape(category.image)}" width="240" height="116" alt="" loading="lazy" decoding="async">
      </picture>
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
    bindFavoriteButtons(list, bestsellers);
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

window.addEventListener('storage', event => {
  if (event.key !== favoritesKey && event.key !== null) return;
  favorites = readFavorites();
  announceFavoritesChange();
});

subscribe(() => {
  for (const button of document.querySelectorAll('[data-favorite]')) {
    button.setAttribute('aria-pressed', String(favorites.includes(button.dataset.favorite)));
  }
});
setupMenu();
showContacts();

for (const note of document.querySelectorAll('[data-demo]')) note.hidden = !config.demo;
for (const link of document.querySelectorAll('[data-gift]')) link.hidden = !categoryOf('gift');
if (document.body.dataset.page === 'index') setupHomepage();
