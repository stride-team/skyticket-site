// A shared URL is independent of the editable list on this device.
const tourSelection = (() => {
  'use strict';

  const model = tourSelectionModel;
  const path = '/podborka/';
  const catalog = '/goryashchie-tury/';
  const key = 'skyticket.tours.selection.v1';
  const returnKey = key + '.catalog';
  const root = document.querySelector('[data-selection]');
  const dock = document.querySelector('[data-dock]');
  const cart = document.querySelector('[data-cart]');
  const params = new URLSearchParams(location.search);
  const portable = location.hash.startsWith('#draft.v1.') && !params.has('view');
  const shared = root ? !portable && (!!location.hash || params.has('view')) :
    params.get('returnTo') === 'selection' && !!location.hash;
  let storage;
  let items = [];
  let lastPicked = '';
  let refreshPage;
  const first = (el, selector) => el.querySelector(selector);

  if (shared || portable) {
    items = model.decode(location.hash.replace(/^#draft\./, '#'));
  } else {
    for (const name of ['localStorage', 'sessionStorage']) {
      try {
        const candidate = window[name];
        items = model.decode(candidate.getItem(key));
        candidate.setItem(key + '.probe', '1');
        candidate.removeItem(key + '.probe');
        storage = candidate;
        break;
      } catch { /* A browser may block storage, including access to the property. */ }
    }
  }

  function sync() {
    if (!storage) return;
    try {
      const value = storage.getItem(key) || '';
      if (value === model.encode(items)) return;
      items = model.decode(value);
      update();
    } catch { storage = null; }
  }

  function save(next) {
    items = next;
    const value = model.encode(items);
    if (storage) {
      try {
        if (value) storage.setItem(key, value);
        else storage.removeItem(key);
      } catch { storage = null; }
    }
    if (!storage && (root || cart)) history.replaceState(history.state, '', location.pathname + location.search + draftFragment());
    update();
  }

  function draftFragment() {
    return !storage && items.length ? '#draft.' + model.encode(items).slice(1) : '';
  }

  function showPicked(button) {
    const active = items.some(item => item.id === button.dataset.pick);
    button.setAttribute('aria-pressed', String(active));
    first(button, 'span').textContent = active ? 'В подборке' : 'В подборку';
    button.title = active ? 'Убрать из подборки' : 'Добавить в подборку';
  }

  function connect(button, offer) {
    const item = model.snapshot(offer);
    button.hidden = shared || !item;
    if (button.hidden) return;
    button.dataset.pick = item.id;
    showPicked(button);
    button.onclick = () => {
      sync();
      const selected = items.some(other => other.id === item.id);
      if (!selected && items.length >= model.limit) {
        const note = first(dock, '[data-pick-note]');
        note.hidden = false;
        note.textContent = 'Уже 8 туров. Уберите один, чтобы добавить другой.';
        return;
      }
      lastPicked = item.id;
      save(selected ? items.filter(other => other.id !== item.id) : [...items, item]);
    };
  }

  function rememberSearch() {
    const search = params.get('back');
    const url = cart ? catalog + location.search + (lastPicked ? '#' + lastPicked : '#results') :
      search && search.split('?')[0] === catalog ? search + '#' + params.get('id') : '';
    try {
      if (url) sessionStorage.setItem(returnKey, url);
    } catch { /* The catalogue remains accessible without a saved search. */ }
  }

  function lastSearch() {
    try {
      const url = new URL(sessionStorage.getItem(returnKey) || catalog, location.origin);
      if (url.origin === location.origin && url.pathname === catalog) return url.pathname + url.search + url.hash;
    } catch { /* Ignore corrupt or disabled storage. */ }
    return catalog;
  }

  function update() {
    if (root) return refreshPage();
    if (shared) return;
    document.querySelectorAll('[data-pick]:not([hidden])').forEach(showPicked);
    if (cart) cart.hidden = false;
    dock.hidden = !items.length;
    for (const link of [cart, first(dock, 'a')]) {
      if (!link) continue;
      link.href = path + draftFragment();
      link.onclick = rememberSearch;
      link.setAttribute('aria-label', 'Открыть подборку, туров ' + items.length);
      first(link, '[data-count]').textContent = items.length;
    }
    const note = first(dock, '[data-pick-note]');
    note.hidden = !!storage;
    note.textContent = storage ? '' : 'Хранилище недоступно. Откройте подборку до ухода со страницы.';
    const thumbs = first(dock, '[data-thumbs]');
    thumbs.replaceChildren();
    for (const item of items.slice(-3)) {
      const image = new Image();
      image.alt = '';
      image.onerror = () => { image.onerror = null; image.src = '/assets/wing.webp'; };
      image.src = item.image || '/assets/wing.webp';
      thumbs.append(image);
    }
  }

  if (root) {
    // Navigation between fragments of the same document must also switch modes.
    window.addEventListener('hashchange', () => location.reload());
    initPage();
  }
  if (!shared) {
    window.addEventListener('storage', event => {
      if (!event.key || event.key === key) sync();
    });
    window.addEventListener('pageshow', sync);
  }
  update();
  return {
    connect,
    includesDetail: id => !location.hash || items.some(item => item.id === id),
    returnLink: () => path + (shared && !portable ? '?view=client' + location.hash : draftFragment()),
  };

  function initPage() {
    const find = selector => first(root, selector);
    const list = find('[data-items]');
    const preview = find('[data-preview]');
    const view = find('[data-view-mode]');
    const send = find('[data-send-selection]');
    const copy = find('[data-copy-selection]');
    const manual = find('[data-manual]');
    const feedback = find('[data-feedback]');
    const empty = find('[data-empty]');
    const dialog = find('[data-confirm]');
    const network = find('[data-network]');
    const reload = find('[data-reload]');
    const template = find('[data-card]').content.firstElementChild;
    const pictures = new Map([...find('[data-pictures]').content.children]
      .map(el => [el.dataset.country, el.dataset.image]));
    const recipient = first(template, '[data-ask]').href;
    const money = new Intl.NumberFormat('ru-KG');
    const frequency = 5 * 60 * 1000;
    let feed;
    let lastCheck = 0;
    let loading = false;
    let timer;
    let copied;

    function shareLink() {
      const address = location.origin + path + '?view=client' + model.encode(items);
      preview.href = address;
      const message = new URL('https://wa.me/');
      const hotels = items.map((item, index) =>
        (index + 1) + '. ' + item.hotel + ' · ' + displayDate(item.departureDate));
      message.searchParams.set('text', [
        'Здравствуйте! Вот ваша подборка туров из Бишкека для двоих.',
        '', ...hotels, '', 'Фото, условия и актуальные цены', address,
      ].join('\n'));
      send.href = message.href;
    }

    function copiedState(done) {
      find('[data-copy-label]').hidden = done;
      find('[data-copied]').hidden = !done;
    }

    copy.onclick = async () => {
      const url = preview.href;
      clearTimeout(copied);
      try {
        await navigator.clipboard.writeText(url);
        if (preview.href !== url) return;
        feedback.hidden = manual.hidden = true;
        copiedState(true);
        copied = setTimeout(() => copiedState(false), 2600);
      } catch {
        copiedState(false);
        manual.hidden = feedback.hidden = false;
        feedback.textContent = 'Скопируйте выделенную ссылку и отправьте её клиенту.';
        manual.value = url;
        manual.focus();
        manual.select();
      }
    };
    find('[data-clear-selection]').onclick = () => dialog.showModal();
    find('[data-confirm-clear]').onclick = () => {
      dialog.close();
      save([]);
      first(empty, 'a').focus();
    };
    if (shared) {
      find('h1').textContent = items.length === 1 ? 'Тур для вас' : 'Туры для вас';
      document.title = find('h1').textContent + ' | SkyTicket';
      view.hidden = items.length < 2;
      const setCompact = compact => {
        list.classList.toggle('ts-compact', compact);
        view.setAttribute('aria-pressed', String(compact));
        view.title = compact ? 'Показать карточками' : 'Показать списком';
        first(view, 'span').textContent = compact ? 'Карточками' : 'Списком';
      };
      const small = matchMedia('(max-width: 590px)');
      const adapt = () => setCompact(!view.hidden && small.matches);
      adapt();
      small.addEventListener('change', adapt);
      view.onclick = () => {
        small.removeEventListener('change', adapt);
        setCompact(!list.classList.contains('ts-compact'));
      };
    } else {
      find('[data-selection-catalog]').href = find('[data-add-more]').href = lastSearch();
    }

    function picture(card, data, name) {
      const img = first(card, 'img');
      const photo = tourvisorPhoto(data.image);
      const destination = pictures.get(data.country);
      const fallback = '/assets/wing.webp';
      const caption = first(card, '[data-caption]');
      const url = photo || destination || fallback;
      if (img.dataset.source === url) return;
      img.dataset.source = url;
      const use = src => {
        caption.hidden = src === photo;
        caption.textContent = src === fallback ? 'Иллюстрация поездки' : 'Иллюстрация направления';
        img.alt = src === photo ? name : '';
        img.src = src;
      };
      img.onerror = () => {
        const src = img.getAttribute('src');
        if (src !== fallback) use(src === photo && destination ? destination : fallback);
      };
      use(url);
    }

    function showCard(card, { item, offer, status }) {
      const get = selector => first(card, selector);
      const data = offer || item;
      const name = data.hotel.replace(/\s+[1-5]\s*[*★]$/, '');
      const stars = tourvisorHotelStars(data);
      const place = tourvisorPlace(data);
      const day = displayDate(data.departureDate, true);
      const nights = n => n + ' ' + ({ one: 'ночь', few: 'ночи', many: 'ночей' })[plural.select(n)];
      const length = nights(data.nights);
      const transit = data.transitNights;
      const stay = Number.isInteger(transit) && transit > 0 && transit < data.nights
        ? 'В отеле ' + nights(data.nights - transit) : '';
      const terms = [stay, tourvisorMealName(data), typeof data.room === 'string' && data.room].filter(Boolean).join(' · ');
      picture(card, data, name);
      get('[data-name]').textContent = name;
      get('[data-stars]').textContent = '★'.repeat(stars);
      get('[data-stars]').hidden = !stars;
      get('[data-place]').textContent = place;
      get('[data-day]').textContent = day;
      get('[data-length]').textContent = length;
      get('[data-terms]').hidden = !terms;
      get('[data-terms]').textContent = terms;
      const remove = get('[data-remove]');
      remove.hidden = shared;
      if (!shared) {
        remove.setAttribute('aria-label', 'Убрать из подборки ' + name);
        remove.onclick = () => {
          const index = items.findIndex(other => other.id === item.id);
          save(items.filter(other => other.id !== item.id));
          const next = list.children[Math.min(index, items.length - 1)];
          (next ? first(next, '[data-remove]') : first(empty, 'a')).focus({ preventScroll: true });
        };
      }
      const price = status === 'live' ? money.format(offer.price) + ' сом' : '';
      const states = {
        past: 'Дата вылета прошла',
        missing: 'Тура нет в каталоге',
        pending: 'Цена по запросу',
        offline: feed === undefined ? 'Проверяем цену…' : 'Цена недоступна',
      };
      card.dataset.state = status;
      get('[data-price]').textContent = price || states[status];
      get('[data-basis]').hidden = !price;
      const detail = catalog + 'tur/?id=' + item.id + '&returnTo=selection' + (shared ? location.hash : draftFragment());
      const details = get('[data-details]');
      details.hidden = !offer;
      for (const link of [details, get('[data-name]'), get('[data-photo]')]) {
        if (offer) link.href = detail;
        else link.removeAttribute('href');
      }
      get('[data-photo]').setAttribute('aria-label', 'Подробнее о туре в ' + name);
      const ask = get('[data-ask]');
      const otherDates = status === 'past' || status === 'missing';
      ask.hidden = !shared;
      first(ask, 'span').textContent = otherDates ? 'Уточнить другие даты' : price ? 'Хочу этот тур' : 'Уточнить цену';
      const inquiry = new URL(recipient);
      inquiry.searchParams.set('text', [
        otherDates ? 'Здравствуйте! Подберите, пожалуйста, другие даты для этого отеля.' :
          'Здравствуйте! Мне понравился тур из подборки. Подтвердите, пожалуйста, цену и наличие мест.',
        name + (stars ? ' ' + stars + '★' : '') + ' · ' + place,
        'Из Бишкека · ' + day + ' · ' + length + ' · 2 взрослых', terms,
        price && 'Цена на сайте — ' + price + ' за двоих.',
        offer && location.origin + catalog + 'tur/?id=' + item.id,
      ].filter(Boolean).join('\n'));
      ask.href = inquiry.href;
    }

    function render() {
      clearTimeout(timer);
      if (!items.length) return;
      const rows = model.resolve(items, feed);
      let next = lastCheck + frequency;
      rows.forEach((row, index) => {
        showCard(list.children[index], row);
        if (row.offer) next = Math.min(next, Date.parse(row.offer.expiresAt), bishkekMidnight(row.item.departureDate));
      });
      network.hidden = feed !== null;
      first(network, 'span').textContent = 'Не удалось проверить цены. Показываем отели из подборки.';
      const unavailable = find('[data-unavailable]');
      unavailable.hidden = shared || !rows.some(row => row.status === 'missing' || row.status === 'past');
      reload.disabled = loading;
      if (!document.hidden && !loading) timer = setTimeout(check, Math.max(0, next - Date.now()));
    }

    async function check() {
      if (!items.length || loading) return;
      loading = true;
      lastCheck = Date.now();
      render();
      try {
        const response = await fetch(tourFeedURL(), { cache: 'no-cache', signal: AbortSignal.timeout(12000) });
        if (!response.ok) throw new Error('Tour feed unavailable');
        const result = await response.json();
        feed = Array.isArray(result?.offers) ? result : null;
      } catch {
        feed = null;
      } finally {
        loading = false;
        render();
      }
    }

    function resume() {
      if (document.hidden || !items.length) return;
      if (Date.now() - lastCheck >= frequency) void check();
      else render();
    }
    reload.onclick = check;
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('online', () => { if (!feed) void check(); });

    refreshPage = () => {
      const count = items.length;
      const word = { one: 'тур', few: 'тура', many: 'туров' }[plural.select(count)];
      copiedState(false);
      feedback.hidden = manual.hidden = network.hidden = find('[data-unavailable]').hidden = true;
      find('[data-share-tools]').hidden = find('[data-editor]').hidden = shared || !count;
      find('[data-description]').textContent = count ? count + ' ' + word + ' · Из Бишкека · 2 взрослых' : '';
      const warning = find('[data-storage-warning]');
      warning.hidden = shared || !!storage || !count;
      warning.textContent = 'Хранилище недоступно. Скопируйте ссылку перед уходом со страницы.';
      const note = find('[data-footnote]');
      note.hidden = !count;
      note.textContent = shared ? 'Цены указаны за двоих. Менеджер SkyTicket подтвердит стоимость и наличие мест.' :
        'В подборке может быть до 8 туров. Изменения видны только по новой ссылке.';
      empty.hidden = !!count;
      list.replaceChildren();
      clearTimeout(timer);
      if (!count) {
        if (dialog.open) dialog.close();
        first(empty, 'h2').textContent = shared ? 'Ссылка на подборку неполная' : 'Выберите первый тур';
        first(empty, 'p').textContent = shared ? 'Попросите отправителя прислать ссылку ещё раз или выберите туры в каталоге.' :
          'Нажмите «В подборку» на фото отеля. Сюда можно добавить до 8 туров и отправить их одной ссылкой.';
        return;
      }
      if (!shared) {
        shareLink();
        if (!storage) find('[data-add-more]').href = catalog + draftFragment();
      }
      for (const item of items) list.append(template.cloneNode(true));
      if (feed === undefined && !loading) void check();
      else render();
    };
  }
})();
