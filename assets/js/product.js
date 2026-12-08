import { config } from './config.js';
import { addStructuredData, bindFavoriteButtons, categoryOf, empty, escape, favoriteButton, money, renderWithProducts, whatsappButton } from './main.js';

const container = document.querySelector('[data-product]');
const slug = new URLSearchParams(location.search).get('slug');

function updateMetadata(product) {
  document.title = `${product.name} | ${config.brand}`;
  const metadata = {
    'meta[name="description"]': product.description,
    'meta[property="og:title"]': document.title,
    'meta[property="og:description"]': product.description,
    'meta[property="og:image"]': new URL(product.images[0], location.href).href,
    'meta[property="og:type"]': 'product',
  };
  for (const [selector, value] of Object.entries(metadata)) document.querySelector(selector).content = value;

  addStructuredData({
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: product.images.map(image => new URL(image, config.siteUrl || location.href).href),
    sku: product.id,
    brand: { '@type': 'Brand', name: config.brand },
    offers: {
      '@type': 'Offer',
      price: product.price,
      priceCurrency: 'RUB',
      availability: `https://schema.org/${product.inStock ? 'InStock' : 'OutOfStock'}`,
    },
  });
}

renderWithProducts(container, products => {
  const product = products.find(item => item.slug === slug);
  if (!product) {
    document.title = `Товар не найден | ${config.brand}`;
    const robots = document.querySelector('meta[name="robots"]') ?? document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, follow';
    if (!robots.isConnected) document.head.append(robots);
    container.innerHTML = `<h1>Товар не найден</h1>${empty('Проверьте ссылку или выберите другой товар.')}`;
    return;
  }

  const name = escape(product.name);
  const category = categoryOf(product.category);
  const thumbnails = product.images.length > 1 ? `<div class="detail-gallery" role="group" aria-label="Фотографии товара">
    ${product.images.map((image, index) => `<button type="button" aria-label="Фото ${index + 1}" aria-pressed="${index === 0}" data-image="${index}"><img src="${escape(image)}" width="64" height="64" loading="lazy" alt=""></button>`).join('')}
  </div>` : '';

  container.innerHTML = `<article class="product-detail">
    <div>
      <figure class="detail-image"><img src="${escape(product.images[0])}" width="500" height="445" alt="${name}" data-main-image></figure>
      ${thumbnails}
    </div>
    <div>
      <a class="text-link" href="catalog.html?category=${encodeURIComponent(category.id)}">${escape(category.name)}</a>
      <h1>${name}</h1>
      ${config.demo ? '<p class="demo-note">Демонстрационный товар и цена</p>' : ''}
      <p>${escape(product.weight)} · <span class="stock">${product.inStock ? 'В наличии' : 'Нет в наличии'}</span></p>
      <strong class="static-price">${money(product.price)}</strong>
      <div class="button-row">${whatsappButton(product)}${favoriteButton(product)}</div>
      <h2>Описание</h2><p>${escape(product.description)}</p>
      <h2>Состав</h2><p>${escape(product.ingredients)}</p>
    </div>
  </article>`;

  document.querySelector('.breadcrumbs [aria-current]').textContent = product.name;
  updateMetadata(product);
  bindFavoriteButtons(container, [product]);
  container.addEventListener('click', event => {
    const button = event.target.closest('[data-image]');
    if (!button) return;
    container.querySelector('[data-main-image]').src = product.images[Number(button.dataset.image)];
    for (const item of container.querySelectorAll('[data-image]')) item.setAttribute('aria-pressed', String(item === button));
  });
});
