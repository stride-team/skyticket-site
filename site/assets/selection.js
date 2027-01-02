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
  const portable = /^#draft\.v[12]\./.test(location.hash) && !params.has('view');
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
    const money = new Intl.NumberFormat('ru-RU', { useGrouping: true });
    const frequency = 5 * 60 * 1000;
    let feed;
    let commonGroup;
    const quotes = new Map();
    let lastCheck = 0;
    let loading;
    let timer;
    let copied;

    const composer = find('[data-share-tools]');
    const outbox = find('[data-outbox]');
    const letter = find('[data-letter]');
    const copyText = find('[data-copy-text]');
    const info = find('[data-send-feedback]');
    let emoji = true;
    const narrow = matchMedia('(max-width: 980px)');
    const sizePreview = () => { outbox.open = !narrow.matches; };
    sizePreview();
    narrow.addEventListener('change', sizePreview);
    const currentRows = () => model.resolve(items, feed, quotes);
    function edit(opener, item) {
      if (shared) return;
      sync();
      if (!item && items.length >= model.limit) {
        feedback.hidden = false;
        feedback.textContent = 'В подборке уже 8 туров. Уберите один вариант, чтобы добавить другой.';
        feedback.scrollIntoView({block:'nearest'});
        return;
      }
      selectionEditor.open({item, opener, onSave(value) {
        sync();
        const index = item ? items.findIndex(row => row.id === item.id) : items.length;
        if (index === -1) return 'Вариант удалён в другой вкладке. Закройте форму и добавьте его заново.';
        if (!item && items.length >= model.limit) return 'В подборке уже 8 туров.';
        if (!model.isManual(value)) return 'Не удалось сохранить предложение. Повторите ввод.';
        const next = items.slice();
        next[index] = value;
        const safe = model.selectionItems(next);
        if (!safe.length || !model.encode(safe)) return 'Проверьте данные тура и длину названия отеля.';
        save(safe);
        requestAnimationFrame(() => first(list.children[index], '[data-edit]')?.focus({preventScroll:true}));
      }});
    }
    for (const add of root.querySelectorAll('[data-operator]')) {
      add.hidden = shared;
      add.onclick = () => edit(add);
    }
    function shareLink() {
      return location.origin + path + '?view=client' + model.encode(items);
    }

    function updateMessage(rows = currentRows()) {
      if (shared || !items.length) return '';
      const address = shareLink();
      const message = model.message(rows, address, emoji);
      preview.href = address;
      send.href = 'https://wa.me/?text=' + encodeURIComponent(message);
      const header = message.slice(0, -address.length);
      if (letter.firstChild?.textContent !== header || first(letter, 'a')?.href !== address) {
        const link = document.createElement('a');
        link.href = address;
        link.textContent = location.host + path + '…';
        link.setAttribute('aria-label', 'Открыть подборку как клиент');
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        letter.replaceChildren(header, link);
      }
      return message;
    }

    function copiedState(done) {
      find('[data-copy-label]').hidden = done;
      find('[data-copied]').hidden = !done;
      first(copyText, 'span').textContent = 'Скопировать текст';
      manual.hidden = info.hidden = true;
    }

    for (const button of composer.querySelectorAll('[data-style]')) {
      button.onclick = () => {
        emoji = button.dataset.style === 'emoji';
        for (const option of composer.querySelectorAll('[data-style]'))
          option.setAttribute('aria-pressed', String(option === button));
        copiedState(false);
        updateMessage();
      };
    }

    async function copySelection(text) {
      clearTimeout(copied);
      copiedState(false);
      const message = updateMessage();
      const value = text ? message : preview.href;
      if (!value) return;
      const changed = () => !items.length || (text ? updateMessage() : preview.href) !== value;
      try {
        await navigator.clipboard.writeText(value);
        if (changed()) return;
        if (text) first(copyText, 'span').textContent = 'Текст скопирован';
        else copiedState(true);
        copied = setTimeout(() => copiedState(false), 2600);
      } catch {
        if (changed()) return;
        manual.hidden = info.hidden = false;
        info.textContent = text ? 'Скопируйте выделенный текст вручную.' : 'Скопируйте выделенную ссылку вручную.';
        manual.value = value;
        manual.focus();
        manual.select();
      }
    }
    copy.onclick = () => copySelection(false);
    copyText.onclick = () => copySelection(true);
    send.onclick = event => {
      const text = updateMessage();
      if (!text || send.href.length > 8000) {
        event.preventDefault();
        info.textContent = 'Для длинного сообщения нажмите «Скопировать текст» и вставьте его в переписку WhatsApp.';
        info.hidden = false;
      }
    };
    find('[data-print]').onclick = () => window.print();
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
      const adapt = () => setCompact(!view.hidden && !small.matches);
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
      const photos = hotelPhotosFor(data);
      const destination = pictures.get(data.country);
      const fallback = '/assets/wing.webp';
      const caption = first(card, '[data-caption]');
      const sources = [...new Set([...photos, destination, fallback].filter(Boolean))];
      const key = JSON.stringify([name, ...sources]);
      if (img.dataset.source === key) return;
      img.dataset.source = key;
      let index = 0;
      const next = () => {
        const src = sources[index++];
        const actual = photos.includes(src);
        caption.hidden = actual;
        caption.textContent = actual ? '' : src === fallback ? 'Иллюстрация поездки' : 'Иллюстрация направления';
        img.alt = actual ? name : '';
        img.onerror = index < sources.length ? next : null;
        img.src = src;
      };
      next();
    }

    function showCard(card, { item, offer, status }) {
      const get = selector => first(card, selector);
      const operator = model.isManual(item);
      get('[data-edit]').hidden = shared || !operator;
      get('[data-edit]').onclick = e => edit(e.currentTarget, item);
      const data = offer || item;
      const group = groupOf(item);
      const name = tourHotelName(data.hotel);
      const copyHotel = get('[data-copy-hotel]');
      copyHotel.hidden = shared || operator;
      copyHotel.title = 'Скопировать название для поиска у оператора';
      copyHotel.setAttribute('aria-label', 'Скопировать название отеля ' + name);
      copyHotel.onclick = async () => {
        try {
          await navigator.clipboard.writeText(name);
          first(copyHotel, 'span').textContent = 'Скопировано';
          setTimeout(() => { first(copyHotel, 'span').textContent = 'Название отеля'; }, 2200);
        } catch {
          const range = document.createRange();
          range.selectNodeContents(get('[data-name]'));
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          first(copyHotel, 'span').textContent = 'Скопируйте выделенный текст';
        }
      };
      const stars = tourvisorHotelStars(data);
      const place = tourvisorPlace(data);
      const day = displayDate(data.departureDate, true);
      const nights = n => n + ' ' + ({ one: 'ночь', few: 'ночи', many: 'ночей' })[plural.select(n)];
      const length = model.nightLabel(data);
      const transit = data.transitNights;
      const stay = Number.isInteger(transit) && transit > 0 && transit < data.nights
        ? 'В отеле ' + nights(data.nights - transit) : '';
      const room = [data.room, data.placement].filter(value => typeof value === 'string' && value).join(' / ');
      const terms = [stay, tourvisorMealName(data), room].filter(Boolean).join(' · ');
      picture(card, data, name);
      const photos = hotelPhotosFor(data);
      const description = tourHotelDescription(data) || tourHotelDescription(hotelReference(data) || {});
      const count = get('[data-photo-count]');
      count.hidden = !photos.length;
      first(count, 'b').textContent = photos.length;
      get('[data-summary]').hidden = !description;
      get('[data-summary]').textContent = description;
      get('[data-name]').textContent = name;
      get('[data-stars]').textContent = '★'.repeat(stars);
      get('[data-stars]').hidden = !stars;
      get('[data-place]').textContent = place;
      get('[data-place]').insertAdjacentHTML('afterbegin', countryFlag(data.country));
      get('[data-day]').textContent = day;
      get('[data-length]').textContent = length;
      get('[data-party]').hidden = !!commonGroup;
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
      const price = status === 'live' || status === 'manual'
        ? money.format(offer.price) + (offer.currency === 'USD' ? ' USD' : ' сом') : '';
      const basis = group.adults + group.kids === 2 ? 'за двоих' : group.adults + group.kids === 1 ? 'за одного' : 'за всех';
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
      get('[data-basis]').textContent = basis + (operator ? ' · Цена из подборки' : '');
      const query = tourPartyParams(group);
      const page = catalog + 'tur/?id=' + item.id + (query.size ? '&' + query : '');
      const detail = offer && !operator ? page + '&returnTo=selection' + (shared ? location.hash : draftFragment()) : '';
      const details = get('[data-details]');
      details.hidden = !detail;
      if (detail) details.href = detail;
      else details.removeAttribute('href');
      for (const link of [get('[data-name]'), get('[data-photo]')]) {
        const gallery = !!(photos.length || description);
        if (detail) link.href = detail;
        else link.removeAttribute('href');
        if (gallery) {
          link.removeAttribute('href');
          link.setAttribute('role', 'button');
          link.setAttribute('aria-haspopup', 'dialog');
          link.tabIndex = 0;
          link.onclick = event => {
            event.preventDefault();
            selectionGallery.open({ name, place, stars, photos, description }, link);
          };
          link.onkeydown = event => {
            if (event.key === ' ' || event.key === 'Enter') {
              event.preventDefault();
              link.click();
            }
          };
        } else {
          link.removeAttribute('role');
          link.removeAttribute('aria-haspopup');
          link.removeAttribute('tabindex');
          link.onclick = link.onkeydown = null;
        }
      }
      get('[data-photo]').setAttribute('aria-label', (photos.length ? 'Фотографии отеля ' : 'Подробнее об отеле ') + name);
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
        price && (operator ? 'Цена из подборки — ' : 'Цена на сайте — ') + price + ' ' + basis + '.',
        !operator && offer && location.origin + page,
      ].filter(Boolean).join('\n'));
      ask.href = inquiry.href;
    }

    function render() {
      clearTimeout(timer);
      if (!items.length) return;
      const rows = currentRows();
      updateMessage(rows);
      // One clearly labelled destination cover instead of repeating the
      // same landscape as if it were a different hotel in every offer.
      const route = find('[data-route]');
      const country = items[0].country;
      const cover = pictures.get(country);
      const groupCover = rows.length > 1 && rows.every(({offer,item}) =>
        (offer || item).country === country && !hotelPhotosFor(offer || item).length);
      route.hidden = !groupCover || !cover;
      if (!route.hidden) {
        const img = first(route, 'img');
        img.onerror = () => { route.hidden = true; };
        if (img.getAttribute('src') !== cover) img.src = cover;
        first(route, 'strong').textContent = (commonGroup ? commonGroup.origin + ' → ' : '') + country;
        first(route, 'span').textContent = 'Фото направления';
      }
      list.classList.toggle('ts-without-media', groupCover);
      let next = loading ? Infinity : lastCheck + frequency;
      rows.forEach((row, index) => {
        showCard(list.children[index], row);
        if (row.status === 'manual') next = Math.min(next, bishkekMidnight(row.item.departureDate));
        else if (row.offer) next = Math.min(next, Date.parse(row.offer.expiresAt), bishkekMidnight(row.item.departureDate));
      });
      const failed = items.some(item => model.isQuote(item) ? quotes.get(model.key(item)) === null : !model.isManual(item) && feed === null);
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
        const ids = [...new Set(items.filter(item => !model.isQuote(item) && item.id.startsWith('tourvisor-')).map(item => item.id))];
        const result = await loadTourFeed('ids', {ids:ids.join(',')});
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
      await Promise.all([items.some(item => !model.isQuote(item) && !model.isManual(item)) && checkFeed(signal), worker(), worker()]);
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
      find('[data-client-bar]').hidden = !shared || !count;
      if (shared && count) {
        const contact = new URL(recipient);
        contact.searchParams.set('text', 'Здравствуйте! Хочу уточнить условия туров из подборки.\n' + location.href);
        find('[data-client-ask]').href = contact.href;
      }
      root.classList.toggle('ts-manager', !shared && !!count);
      find('[data-manual-tip]').hidden = !items.some(model.isManual);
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
        updateMessage();
        if (!storage) find('[data-add-more]').href = catalog + draftFragment();
      }
      for (const item of items) list.append(template.cloneNode(true));
      if (!lastCheck || items.some(item => model.isQuote(item) ? !quotes.has(model.key(item)) :
        !model.isManual(item) && !feed?.offers?.some(o => o.id === item.id))) void check();
      else render();
    };
  }
})();
