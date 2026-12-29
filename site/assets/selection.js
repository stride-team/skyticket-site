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
  const groupOf = item => item.group ? { ...item.group, standard: false, ages: '' } :
    { adults: 2, kids: 0, origin: 'Бишкек', standard: true, ages: '' };
  const describe = group => (group.origin === 'Бишкек' ? 'Из Бишкека' : 'Вылет — ' + group.origin) + ' · ' + party(group);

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
    const active = items.some(item => model.key(item) === button.dataset.selectionKey);
    button.setAttribute('aria-pressed', String(active));
    first(button, 'span').textContent = active ? 'В подборке' : 'В подборку';
    button.title = active ? 'Убрать из подборки' : 'Добавить в подборку';
  }

  function connect(button, offer, group) {
    const item = model.snapshot({ ...offer, group });
    button.hidden = shared || !item;
    if (button.hidden) return;
    button.dataset.pick = item.id;
    button.dataset.selectionKey = model.key(item);
    showPicked(button);
    button.onclick = () => {
      sync();
      const selected = items.some(other => model.key(other) === model.key(item));
      const next = selected ? items.filter(other => model.key(other) !== model.key(item)) : [...items, item];
      if (!selected && !model.encode(next)) {
        const note = first(dock, '[data-pick-note]');
        note.hidden = false;
        note.textContent = items.length >= model.limit ? 'Уже 8 туров. Уберите один, чтобы добавить другой.' :
          'Ссылка слишком длинная. Уберите один тур, чтобы добавить другой.';
        return;
      }
      lastPicked = item.id;
      save(next);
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
    includesDetail: id => !location.hash || items.some(item => item.id === id &&
      String(tourPartyParams(groupOf(item))) === String(tourPartyParams(tourParty(params)))),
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
    let commonGroup;
    const quotes = new Map();
    let lastCheck = 0;
    let loading;
    let timer;
    let copied;

    function shareLink() {
      const address = location.origin + path + '?view=client' + model.encode(items);
      preview.href = address;
      const message = new URL('https://wa.me/');
      const hotels = items.map((item, index) =>
        (index + 1) + '. ' + item.hotel + ' · ' + displayDate(item.departureDate) +
        (commonGroup ? '' : ' · ' + describe(groupOf(item))));
      message.searchParams.set('text', [
        'Здравствуйте! Вот ваша подборка туров.',
        ...(commonGroup ? [describe(commonGroup)] : []),
        '', ...hotels, '', 'Фото и условия поездки', address,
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
      const photo = model.isQuote(data) ? tourQuotePhoto(data.image) : tourvisorPhoto(data.image);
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
      const group = groupOf(item);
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
      get('[data-place]').insertAdjacentHTML('afterbegin', countryFlag(data.country));
      get('[data-day]').textContent = day;
      get('[data-length]').textContent = length;
      get('[data-party]').hidden = !!commonGroup && group.standard;
      get('[data-party]').textContent = describe(group);
      get('[data-terms]').hidden = !terms;
      get('[data-terms]').textContent = terms;
      const remove = get('[data-remove]');
      remove.hidden = shared;
      if (!shared) {
        remove.setAttribute('aria-label', 'Убрать из подборки ' + name);
        remove.onclick = () => {
          const index = items.indexOf(item);
          save(items.filter(other => other !== item));
          const next = list.children[Math.min(index, items.length - 1)];
          (next ? first(next, '[data-remove]') : first(empty, 'a')).focus({ preventScroll: true });
        };
      }
      const price = status === 'live' ? money.format(offer.price) + ' сом' : '';
      const basis = group.standard ? 'за двоих' : group.adults + group.kids === 1 ? 'за одного' : 'за всех';
      const states = {
        checking: 'Проверяем цену…',
        past: 'Дата вылета прошла',
        missing: 'Тура нет в каталоге',
        pending: 'Цена по запросу',
        offline: feed === undefined ? 'Проверяем цену…' : 'Цена недоступна',
      };
      card.dataset.state = status;
      get('[data-price]').textContent = price || states[status];
      get('[data-basis]').hidden = !price;
      get('[data-basis]').textContent = basis;
      const query = tourPartyParams(group);
      const page = catalog + 'tur/?id=' + item.id + (query.size ? '&' + query : '');
      const detail = page + '&returnTo=selection' + (shared ? location.hash : draftFragment());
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
        day + ' · ' + length + ' · ' + describe(group), terms,
        price && 'Цена на сайте — ' + price + ' ' + basis + '.',
        offer && location.origin + page,
      ].filter(Boolean).join('\n'));
      ask.href = inquiry.href;
    }

    function render() {
      clearTimeout(timer);
      if (!items.length) return;
      const rows = model.resolve(items, feed, quotes);
      let next = loading ? Infinity : lastCheck + frequency;
      rows.forEach((row, index) => {
        showCard(list.children[index], row);
        if (row.offer) next = Math.min(next, Date.parse(row.offer.expiresAt), bishkekMidnight(row.item.departureDate));
      });
      const failed = items.some(item => model.isQuote(item) ? quotes.get(model.key(item)) === null : feed === null);
      network.hidden = !failed;
      first(network, 'span').textContent = 'Не все цены удалось проверить. Их можно уточнить у менеджера.';
      const unavailable = find('[data-unavailable]');
      unavailable.hidden = shared || !rows.some(row => row.status === 'missing' || row.status === 'past');
      reload.disabled = !!loading;
      if (!document.hidden && Number.isFinite(next)) {
        timer = setTimeout(loading ? render : check, Math.max(0, next - Date.now()));
      }
    }

    async function checkFeed(signal) {
      try {
        const response = await fetch(tourFeedURL(), {
          cache: 'no-cache', signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
        });
        if (!response.ok) throw new Error('Tour feed unavailable');
        const result = await response.json();
        if (!signal.aborted) feed = Array.isArray(result?.offers) ? result : null;
      } catch {
        if (!signal.aborted) feed = null;
      }
      if (!signal.aborted) render();
    }

    async function check() {
      if (!items.length || loading) return;
      loading = new AbortController();
      const { signal } = loading;
      lastCheck = Date.now();
      const queue = items.filter(item => model.isQuote(item) && item.departureDate > today());
      // Two independent workers update cards as soon as a verified quote arrives.
      // A slow lookup must never block prices from the regular feed.
      async function worker() {
        while (!signal.aborted && queue.length) {
          const item = queue.shift();
          let offer;
          try {
            offer = await tourQuotes.detail(item.id, groupOf(item), signal);
          } catch { /* A manager can still confirm this offer. */ }
          if (signal.aborted) return;
          quotes.set(model.key(item), offer || null);
          render();
        }
      }
      render();
      await Promise.all([items.some(item => !model.isQuote(item)) && checkFeed(signal), worker(), worker()]);
      if (signal.aborted) return;
      loading = null;
      render();
    }

    function resume() {
      if (document.hidden || !items.length) return;
      if (Date.now() - lastCheck >= frequency) void check();
      else render();
    }
    reload.onclick = check;
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('online', () => { if (!network.hidden) void check(); });

    refreshPage = () => {
      const count = items.length;
      const word = { one: 'тур', few: 'тура', many: 'туров' }[plural.select(count)];
      commonGroup = count ? groupOf(items[0]) : null;
      if (count && items.some(item => describe(groupOf(item)) !== describe(commonGroup))) commonGroup = null;
      loading?.abort();
      loading = null;
      copiedState(false);
      feedback.hidden = manual.hidden = network.hidden = find('[data-unavailable]').hidden = true;
      find('[data-share-tools]').hidden = find('[data-editor]').hidden = shared || !count;
      find('[data-description]').textContent = count ? count + ' ' + word + (commonGroup ? ' · ' + describe(commonGroup) : '') : '';
      const warning = find('[data-storage-warning]');
      warning.hidden = shared || !!storage || !count;
      warning.textContent = 'Хранилище недоступно. Скопируйте ссылку перед уходом со страницы.';
      const note = find('[data-footnote]');
      note.hidden = !count;
      note.textContent = shared ? 'Менеджер SkyTicket подтвердит итоговую стоимость и наличие мест для каждого варианта.' :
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
      if (items.some(item => model.isQuote(item) ? !quotes.has(model.key(item)) : feed === undefined)) void check();
      else render();
    };
  }
})();
