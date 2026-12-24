(() => {
  'use strict';

  if (!document.querySelector('.stay-list, .stay-page')) return;

  const hotels = new Map(skyTicketHotels.map((hotel) => [hotel.id, hotel]));
  const limit = 3;
  const keys = { saved: 'skyticket.guide.saved.v1', compare: 'skyticket.guide.compare.v1' };
  const lists = { saved: [], compare: [] };
  const toggles = '[data-save], [data-compare]';
  const launchers = '[data-show-saved], [data-show-compare]';
  const controls = toggles + ', ' + launchers;
  const pathFor = (url) => (window.stayURL ? window.stayURL(url) : url);
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (text) => String(text).replace(/[&<>"']/g, (c) => entities[c]);

  // Keep IDs only. If a browser blocks persistence, retain choices for this visit.
  const transient = new Set();
  function restore(list) {
    if (transient.has(list)) return;
    let raw;
    try {
      raw = localStorage.getItem(keys[list]);
    } catch {
      transient.add(list);
      return;
    }
    let ids;
    try {
      ids = JSON.parse(raw);
    } catch {
      ids = [];
    }
    const known = Array.isArray(ids) ? ids.filter((id) => hotels.has(id)) : [];
    lists[list] = [...new Set(known)].slice(0, list === 'compare' ? limit : hotels.size);
  }

  function persist(list) {
    try {
      localStorage.setItem(keys[list], JSON.stringify(lists[list]));
      transient.delete(list);
    } catch {
      transient.add(list);
    }
  }

  function updateButtons() {
    for (const button of document.querySelectorAll(toggles)) {
      const saved = button.hasAttribute('data-save');
      const id = saved ? button.dataset.save : button.dataset.compare;
      const hotel = hotels.get(id);
      if (!hotel) continue;
      const pressed = lists[saved ? 'saved' : 'compare'].includes(id);
      const verb = saved
        ? pressed
          ? 'Убрать из избранного'
          : 'Добавить в избранное'
        : pressed
          ? 'Убрать из сравнения'
          : 'Добавить к сравнению';
      button.setAttribute('aria-pressed', String(pressed));
      button.title = verb + ' — ' + hotel.name;
      button.setAttribute('aria-label', button.title);
    }
    for (const button of document.querySelectorAll(launchers)) {
      const list = button.hasAttribute('data-show-saved') ? 'saved' : 'compare';
      const count = button.querySelector('[data-count]');
      if (count) count.textContent = String(lists[list].length);
    }
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'sv-dialog';
  dialog.setAttribute('aria-labelledby', 'sv-title');
  dialog.innerHTML = `<div class="sv-head">
      <h2 id="sv-title" tabindex="-1"></h2>
      <button type="button" class="sv-close" data-sv="close" aria-label="Закрыть">${icon('close')}</button>
    </div>
    <div class="sv-scroll"></div>
    <p class="sv-status" role="status"></p>
    <div class="sv-actions"></div>`;
  const title = dialog.querySelector('h2');
  const body = dialog.querySelector('.sv-scroll');
  const actions = dialog.querySelector('.sv-actions');
  const status = dialog.querySelector('.sv-status');
  const toast = document.createElement('div');
  toast.className = 'sv-toast';
  toast.hidden = true;
  toast.innerHTML = '<span role="status"></span><button type="button" data-sv="open"></button>';
  document.body.append(dialog, toast);
  let view;
  let timer;

  function hideToast() {
    clearTimeout(timer);
    toast.hidden = true;
    toast.firstElementChild.textContent = '';
  }

  function notice(message, list) {
    if (dialog.open) {
      status.textContent = message;
      return;
    }
    clearTimeout(timer);
    toast.hidden = false;
    toast.firstElementChild.textContent = message;
    const open = toast.querySelector('button');
    open.dataset.sv = list;
    open.textContent = list === 'saved' ? 'В избранное' : 'К сравнению';
    timer = setTimeout(() => {
      if (!toast.contains(document.activeElement)) hideToast();
    }, 4800);
  }
  toast.addEventListener('focusout', hideToast);

  function hotelLink(hotel, content, className, label = '') {
    const name = label ? ` aria-label="${esc(label)}"` : '';
    return `<a class="${className}" href="${esc(pathFor(hotel.url))}"${name}>${content}</a>`;
  }
  function picture(hotel) {
    return `<img src="${esc(hotel.pic)}" alt="" width="240" height="150" decoding="async">`;
  }
  function removeButton(hotel, list) {
    const label = list === 'saved' ? 'Убрать из избранного' : 'Убрать из сравнения';
    return `<button type="button" class="sv-remove" data-sv="remove"
      data-id="${esc(hotel.id)}" aria-label="${label} — ${esc(hotel.name)}" title="${label}">${icon('close')}</button>`;
  }
  function locationOf(hotel) {
    return [hotel.country, hotel.resort].filter(Boolean).map(esc).join(' · ');
  }
  function favourite(hotel) {
    const selected = lists.compare.includes(hotel.id);
    return `<article class="sv-item">
      ${hotelLink(hotel, picture(hotel), 'sv-photo', hotel.name)}
      <div class="sv-info">
        <p>${locationOf(hotel)}</p>
        <h3>${hotelLink(hotel, esc(hotel.name), 'sv-link')}</h3>
        <button type="button" class="sv-add" data-id="${esc(hotel.id)}" data-sv="toggle"
          aria-pressed="${selected}" aria-label="${selected ? 'Убрать из сравнения' : 'Добавить к сравнению'} — ${esc(hotel.name)}">
          ${icon(selected ? 'check' : 'compare')}${selected ? 'В сравнении' : 'Сравнить'}
        </button>
      </div>
      ${removeButton(hotel, 'saved')}
    </article>`;
  }

  function comparison(items) {
    const columns = items.map(
      (hotel) => `<th scope="col">
        ${hotelLink(hotel, picture(hotel) + '<span>' + esc(hotel.name) + '</span>', 'sv-link')}
        ${removeButton(hotel, 'compare')}
      </th>`,
    );
    const fields = [
      ['Расположение', locationOf],
      ['Категория', (h) => (h.stars ? esc(h.stars) + ' ★' : 'Не указана')],
      [
        'Удобства',
        (h) => h.features.map((feature) => `<span class="sv-feature">${esc(feature)}</span>`).join(' '),
      ],
      ['Номера', (h) => esc(h.rooms)],
      ['Питание', (h) => esc(h.food)],
      ['Отдых и развлечения', (h) => esc(h.leisure)],
    ];
    return `<table class="sv-grid sv-cols-${items.length}" aria-label="Сравнение отелей">
      <thead><tr>${columns.join('')}</tr></thead>
      ${fields
        .map(
          ([label, get]) => `<tbody>
        <tr><th scope="rowgroup" colspan="${items.length}"><span>${label}</span></th></tr>
        <tr>${items.map((hotel) => `<td>${get(hotel) || 'Нет данных'}</td>`).join('')}</tr>
      </tbody>`,
        )
        .join('')}
    </table>`;
  }

  function empty(saved) {
    return `<div class="sv-empty">${icon(saved ? 'heart' : 'compare')}
      <h3>${saved ? 'Здесь будут любимые отели' : 'Какие отели сравнить?'}</h3>
      <p>${
        saved
          ? 'Нажмите на сердце на фотографии отеля, чтобы сохранить его.'
          : 'В каталоге добавьте к сравнению два или три отеля. Здесь можно будет сопоставить номера, питание и удобства.'
      }</p>
    </div>`;
  }

  function render() {
    const saved = view === 'saved';
    const items = lists[view].map((id) => hotels.get(id));
    title.textContent = saved ? 'Избранные отели' : 'Сравнение отелей';
    dialog.classList.toggle('sv-wide', !saved && items.length > 1);
    body.tabIndex = items.length ? 0 : -1;
    body.setAttribute('role', 'region');
    body.setAttribute('aria-label', title.textContent);
    status.textContent = '';
    if (!items.length) body.innerHTML = empty(saved);
    else if (saved) body.innerHTML = items.map(favourite).join('');
    else body.innerHTML = comparison(items);

    const count = lists.compare.length;
    const catalogue = hotelLink({ url: '/oteli/' }, 'Выбрать отели', 'btn');
    const savedSwitch = lists.saved.length
      ? `<button type="button" class="sv-switch" data-sv="saved">${icon('heart')}Избранные отели (${lists.saved.length})</button>`
      : '';
    if (saved) {
      const compareSwitch = count
        ? `<button type="button" class="${items.length ? 'btn' : 'sv-switch'}" data-sv="compare">${icon('compare')}Сравнение отелей (${count})</button>`
        : '';
      actions.innerHTML = compareSwitch + (count && items.length ? '' : catalogue);
    } else if (count < 2) {
      if (count === 1) status.textContent = 'Выберите ещё один отель для сравнения.';
      actions.innerHTML = savedSwitch + catalogue;
    } else {
      actions.innerHTML =
        savedSwitch +
        `<button class="btn whatsapp" type="button" data-sv="price">${icon('whatsapp')}Запросить стоимость проживания</button>`;
    }
  }

  function show(list) {
    view = list;
    render();
    if (!dialog.open) {
      // A disappearing toast is not a useful return target for keyboard focus.
      if (toast.contains(document.activeElement)) {
        document
          .querySelector(list === 'saved' ? '[data-show-saved]' : '[data-show-compare]')
          ?.focus({ preventScroll: true });
      }
      hideToast();
      dialog.showModal();
    }
    body.scrollTo(0, 0);
    title.focus({ preventScroll: true });
  }

  function toggle(list, id) {
    if (!hotels.has(id)) return;
    restore(list);
    const ids = lists[list];
    const index = ids.indexOf(id);
    const saved = list === 'saved';
    if (index === -1 && !saved && ids.length >= limit) {
      notice('Можно сравнить до трёх отелей. Уберите один, чтобы добавить другой.', list);
      return;
    }
    if (index === -1) ids.push(id);
    else ids.splice(index, 1);
    persist(list);
    updateButtons();
    if (dialog.open) {
      const position = body.scrollTop;
      const offset = body.scrollLeft;
      render();
      body.scrollTo(offset, position);
      const control = view === list ? '[data-sv="remove"]' : '[data-sv="toggle"]';
      const candidates = [...body.querySelectorAll(control)];
      const target =
        view === list
          ? candidates[Math.min(index, candidates.length - 1)]
          : candidates.find((btn) => btn.dataset.id === id);
      (target || title).focus({ preventScroll: true });
    }
    if (index === -1) {
      const message = saved ? 'Отель в избранном' : 'Отель добавлен к сравнению';
      notice(transient.has(list) ? message + ' до закрытия страницы' : message, list);
    } else hideToast();
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest(controls + ', [data-sv]');
    if (!button) return;
    event.preventDefault();
    const { save, compare, sv, id } = button.dataset;
    if (save) toggle('saved', save);
    else if (compare) toggle('compare', compare);
    else if (button.hasAttribute('data-show-saved') || sv === 'saved') show('saved');
    else if (button.hasAttribute('data-show-compare') || sv === 'compare') show('compare');
    else if (sv === 'close') dialog.close();
    else if (sv === 'remove') toggle(view, id);
    else if (sv === 'toggle') toggle('compare', id);
    else if (sv === 'price') {
      const names = lists.compare.map((key) => hotels.get(key)).map((h) => h.name + ' · ' + h.country);
      dialog.close();
      window.askSky({ ...window.currentTrip?.(), names, accommodation: true });
    }
  });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      dialog.close();
  });

  function sync() {
    restore('saved');
    restore('compare');
    updateButtons();
    if (dialog.open) render();
  }
  window.addEventListener('storage', (event) => {
    if (event.key === null || Object.values(keys).includes(event.key)) sync();
  });
  window.addEventListener('pageshow', sync);
  window.addEventListener('pagehide', hideToast);
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === 1 && (node.matches(controls) || node.querySelector(controls)))
          return updateButtons();
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
  sync();
})();
