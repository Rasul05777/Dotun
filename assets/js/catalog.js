import { bindFavoriteButtons, categoryOf, empty, productCard, renderWithProducts, setupTabs } from './main.js';

const list = document.querySelector('[data-catalog]');
const result = document.querySelector('[data-results]');
const search = document.querySelector('#search');
const sort = document.querySelector('#sort');
const tabs = document.querySelector('[data-tabs]');
const url = new URL(location.href);
let category = categoryOf(url.searchParams.get('category'))?.id ?? '';

const normalize = value => value.trim().toLocaleLowerCase('ru-RU').replaceAll('ё', 'е');
search.value = url.searchParams.get('q') ?? '';
if (['asc', 'desc'].includes(url.searchParams.get('sort'))) sort.value = url.searchParams.get('sort');
if (url.hash === '#search') search.focus();

renderWithProducts(list, products => {
  function render() {
    const query = normalize(search.value);
    const filtered = products.filter(product =>
      (!category || product.category === category) && normalize(product.name).includes(query));
    if (sort.value) {
      const direction = sort.value === 'asc' ? 1 : -1;
      filtered.sort((first, second) => direction * (first.price - second.price));
    }
    for (const [key, value] of Object.entries({ category, q: search.value.trim(), sort: sort.value })) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history.replaceState(null, '', url.href);
    result.textContent = `Товаров: ${filtered.length}`;
    list.innerHTML = filtered.length ? filtered.map(productCard).join('') : empty('По этим параметрам ничего не найдено. Измените запрос или категорию.', false);
  }

  setupTabs(tabs, 'Все товары', category, selected => { category = selected; render(); });
  search.addEventListener('input', render);
  sort.addEventListener('change', render);
  bindFavoriteButtons(list, products);
  render();
});
