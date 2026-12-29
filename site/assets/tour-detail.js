(() => {
  'use strict';

  const root = document.querySelector('[data-tour-detail]');
  if (!root) return;

  const catalog = '/goryashchie-tury/';
  const params = new URLSearchParams(location.search);
  const ids = params.getAll('id');
  const id = ids.length === 1 && /^(?:tourvisor-[0-9a-f]{24}|quote-[1-9]\d{0,18})$/.test(ids[0]) ? ids[0] : '';
  const group = tourParty(params);
  const exactQuote = id.startsWith('quote-');
  const requestOnly = !group.standard && !exactQuote;
  const back = params.get('back');
  const validBack = back && (back === catalog || back.startsWith(catalog + '?')) && !/[#\\\u0000-\u001f\u007f]/.test(back);
  const anchor = params.get('returnTo') === 'results' ? '#results' : id ? '#' + id : '';
  const fromSelection = params.get('returnTo') === 'selection' && tourSelection.includesDetail(id);
  const returnURL = fromSelection ? tourSelection.returnLink() :
    validBack ? back + anchor : catalog;
  root.querySelectorAll('[data-tour-back]').forEach(link => {
    link.href = returnURL;
    const label = link.querySelector('span');
    if (fromSelection) (label || link).textContent = label ? 'К подборке' : 'Подборка';
    else if (validBack && label) label.textContent = 'К результатам поиска';
  });

  const find = (selector) => root.querySelector(selector);
  const title = find('[data-tour-title]');
  const state = find('[data-tour-state]');
  const status = find('[data-tour-status]');
  const retry = find('[data-tour-retry]');
  const content = find('[data-tour-content]');
  const facts = find('[data-tour-facts]');
  const quote = find('[data-tour-quote]');
  const modal = find('[data-tour-dialog]');
  const draft = find('[data-tour-draft]');
  const send = find('[data-tour-send]');
  const recipient = new URL(send.href);
  const gallery = find('[data-tour-gallery]');
  const media = find('.tour-media');
  const image = find('[data-tour-image]');
  const photoDialog = find('[data-tour-photo-dialog]');
  const largeImage = find('[data-tour-large-image]');
  const imageOpen = find('[data-tour-image-open]');
  const missingPhoto = find('[data-tour-no-photo]');
  const askPhoto = find('[data-tour-request-photo]');
  const clarify = find('[data-tour-clarify]');
  const albums = JSON.parse(find('[data-tour-albums]').dataset.tourAlbums);
  let photos = [];
  let photoIndex = 0;

  function galleryPhotos(offer, albums) {
    const normalize = label => clean(label).normalize('NFC').toLowerCase();
    const matches = albums.filter(album =>
      normalize(album.name) === normalize(offer.hotel) &&
      normalize(album.country) === normalize(offer.country) &&
      (!offer.stars || offer.stars === album.stars));
    const shots = offer.images.map(src => ({ src, alt: offer.hotel }));
    if (matches.length === 1) {
      for (const photo of matches[0].photos) {
        shots.push({ src: '/assets/' + photo.local, alt: photo.alt, credit: photo });
      }
    }
    return shots;
  }

  function photoURLs(offer, isQuote) {
    // Prepared pair fares carry the same original Tourvisor URLs as quotes.
    // For a standard feed, keep the mirror-only rule for its own pictures.
    const images = Array.isArray(offer.images) ? offer.images.slice(0, 24) : [];
    const row = isQuote || offer.prepared === true ? { ...offer, images } :
      { ...offer, image: tourvisorPhoto(offer.image), images: images.map(tourvisorPhoto) };
    if (images.length <= 12) return hotelPhotosFor(row);
    // The shared validator reads 12 slides at a time. Keep all 24 original
    // slides ahead of any matching directory photos.
    const rest = hotelPhotosFor({ ...row, image: '', images: row.images.slice(12) });
    return [...new Set(hotelImageURLs(row).concat(rest))];
  }

  // A free-form service list may include exclusions. Only separate, explicit
  // text fields for the selected party can answer these three questions.
  function serviceDetails(offer, example) {
    const rows = [
      ['Багаж', offer.baggage],
      ['Трансфер', offer.transfer],
      ['Страховка', offer.insurance],
    ].map(([label, value]) => [label, !example && typeof value === 'string' ? clean(value) : '']);
    const missing = rows.filter(([, value]) => !value).map(([label]) => label.toLowerCase());
    return { rows, questions: new Intl.ListFormat('ru').format(missing) };
  }

  function creditLine(node, credit) {
    node.hidden = !credit;
    node.replaceChildren();
    if (!credit) return;
    const link = (label, url) => {
      const a = document.createElement('a');
      a.textContent = label;
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    };
    const source = 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(credit.file.replaceAll(' ', '_'));
    node.append(link(credit.alt, source), ' · ' + credit.by + ' · ', link(credit.license, credit.url),
      ' · Wikimedia Commons. Размер и формат изменены.');
  }

  function failedPhoto(shot) {
    const at = photos.indexOf(shot);
    if (at < 0) return;
    const focused = document.activeElement;
    photos.splice(at, 1);
    if (at < photoIndex || photoIndex === photos.length) photoIndex--;
    setupThumbnails();
    selectPhoto(Math.max(0, photoIndex));
    if (focused && (!focused.isConnected || focused.closest('[hidden]'))) {
      const target = photoDialog.open ? photoDialog.querySelector('.tour-dismiss') : photos.length ? imageOpen : askPhoto;
      target.focus({ preventScroll: true });
    }
  }

  function setupThumbnails() {
    for (const rail of root.querySelectorAll('[data-tour-thumbs]')) {
      rail.replaceChildren();
      rail.hidden = photos.length < 2;
      if (rail.hidden) continue;
      photos.forEach((shot, index) => {
        const thumb = document.createElement('button');
        thumb.type = 'button';
        thumb.setAttribute('aria-label', 'Фото ' + (index + 1) + ' из ' + photos.length + '. ' + shot.alt);
        const pic = new Image();
        pic.alt = '';
        pic.loading = 'lazy';
        pic.referrerPolicy = 'no-referrer';
        pic.onerror = () => failedPhoto(shot);
        pic.src = shot.src;
        thumb.append(pic);
        thumb.onclick = () => selectPhoto(index);
        rail.append(thumb);
      });
    }
  }

  function selectPhoto(index) {
    media.hidden = !photos.length;
    missingPhoto.hidden = !!photos.length;
    if (!photos.length) {
      if (photoDialog.open) photoDialog.close();
      for (const picture of [image, largeImage]) {
        picture.onerror = null;
        picture.removeAttribute('src');
      }
      return;
    }
    photoIndex = (index + photos.length) % photos.length;
    const active = photos[photoIndex];
    const count = photoIndex + 1 + ' из ' + photos.length;
    for (const panel of [gallery, photoDialog]) {
      if (panel === photoDialog && !photoDialog.open) continue;
      const picture = panel === gallery ? image : largeImage;
      if (picture.getAttribute('src') !== active.src) {
        picture.onerror = () => failedPhoto(active);
        picture.src = active.src;
      }
      picture.alt = active.alt;
      const badge = panel.querySelector('[data-tour-index]');
      badge.hidden = photos.length < 2;
      badge.textContent = count;
      for (const button of panel.querySelectorAll('[data-tour-turn]')) button.hidden = photos.length < 2;
      creditLine(panel.querySelector('[data-tour-image-caption]'), active.credit);
      const rail = panel.querySelector('[data-tour-thumbs]');
      const current = rail.children[photoIndex];
      if (!current) continue;
      const focusInRail = rail.contains(document.activeElement);
      [...rail.children].forEach((button, n) => {
        button.setAttribute('aria-pressed', String(n === photoIndex));
        button.tabIndex = n === photoIndex ? 0 : -1;
      });
      if (focusInRail) current.focus({ preventScroll: true });
      rail.scrollLeft = current.offsetLeft - (rail.clientWidth - current.offsetWidth) / 2;
    }
  }

  function showPhotos(offer) {
    photos = galleryPhotos(offer, albums);
    imageOpen.setAttribute('aria-label', 'Увеличить фото отеля ' + offer.hotel);
    find('#tour-album-title').textContent = offer.hotel;
    setupThumbnails();
    selectPhoto(0);
  }

  imageOpen.onclick = () => {
    if (!photos.length) return;
    photoDialog.showModal();
    selectPhoto(photoIndex);
  };
  for (const panel of [gallery, photoDialog]) {
    for (const arrow of panel.querySelectorAll('[data-tour-turn]')) {
      arrow.onclick = () => selectPhoto(photoIndex + Number(arrow.dataset.tourTurn));
    }
    panel.addEventListener('keydown', event => {
      if (photos.length < 2 || event.altKey || event.ctrlKey || event.metaKey) return;
      const to = { ArrowLeft: photoIndex - 1, ArrowRight: photoIndex + 1, Home: 0, End: photos.length - 1 }[event.key];
      if (typeof to !== 'number') return;
      event.preventDefault();
      selectPhoto(to);
    });
    const stage = panel.querySelector('.tour-stage');
    let start;
    stage.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    stage.addEventListener('touchcancel', () => { start = null; }, { passive: true });
    stage.addEventListener('touchend', event => {
      const end = event.changedTouches[0];
      if (!start || !end || start.identifier !== end.identifier || photos.length < 2) return;
      const dx = end.clientX - start.clientX;
      const dy = end.clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > 1.5 * Math.abs(dy)) selectPhoto(photoIndex + (dx > 0 ? -1 : 1));
    }, { passive: true });
  }
  for (const dialog of [modal, photoDialog]) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)
        dialog.close();
    });
  }
  const money = new Intl.NumberFormat('ru-KG');
  let expires;
  let expiryTimer;
  let refreshTimer;
  let currentOffer;
  let loading = false;
  let lastAttempt = -Infinity;
  const refreshInterval = 5 * 60 * 1000;

  function clearDraft() {
    if (modal.open) modal.close();
    draft.value = '';
    updateSend();
  }

  function showState(message, canRetry = false, busy = false) {
    clearTimeout(expiryTimer);
    expires = undefined;
    currentOffer = undefined;
    clearDraft();
    content.hidden = true;
    title.textContent = 'Детали тура';
    find('[data-tour-place]').hidden = true;
    find('[data-tour-category]').hidden = true;
    if (photoDialog.open) photoDialog.close();
    document.title = 'Детали тура | SkyTicket';
    status.textContent = message;
    state.classList.toggle('tour-loading', busy);
    retry.hidden = !canRetry;
    state.hidden = false;
  }

  function expired() {
    showState('Срок действия предложения истёк. Проверьте другие даты или вернитесь к поиску.', true);
  }

  function stillCurrent() {
    return expires && expires > Date.now();
  }

  function watchExpiry() {
    clearTimeout(expiryTimer);
    if (!stillCurrent()) return expired();
    expiryTimer = setTimeout(watchExpiry, Math.min(expires - Date.now(), 2_147_483_647));
  }

  function parseOffer(offer, pending = false) {
    const observed = Date.parse(offer?.observedAt);
    const expiresAt = typeof offer?.expiresAt === 'number' ? offer.expiresAt : Date.parse(offer?.expiresAt);
    const date = Date.parse(offer?.departureDate);
    const now = Date.now();
    const availablePrice = !pending && !requestOnly && !(exactQuote && offer?.price == null);
    // An exact quote is validated against the party by tourQuotes.detail.
    // The two-adult catalogue carries no fare for a different group.
    const sourceValid = exactQuote ? offer?.id === id && offer.priceBasis === 'party' && offer.currency === 'KGS' :
      offer?.sourceId === 'tourvisor:' + offer?.country && offer.priceBasis === 'two_adults' &&
      offer.currency === 'KGS' && Number.isFinite(observed) && observed <= now;
    if (
      !sourceValid || typeof offer.country !== 'string' ||
      typeof offer.hotel !== 'string' || !clean(offer.hotel) || !clean(offer.country) ||
      (availablePrice && (!Number.isFinite(offer.price) || offer.price <= 0)) ||
      !Number.isInteger(offer.nights) || offer.nights <= 0 ||
      !Number.isFinite(expiresAt) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(offer.departureDate) || !Number.isFinite(date) ||
      iso(new Date(date)) !== offer.departureDate
    ) throw new Error('Invalid tour offer');
    if (expiresAt <= now || offer.departureDate <= today()) return null;

    const text = (key) => typeof offer[key] === 'string' ? clean(offer[key]) : '';
    const transit = Number.isInteger(offer.transitNights) &&
      offer.transitNights > 0 && offer.transitNights < offer.nights ? offer.transitNights : 0;
    const hotel = text('hotel');
    const stars = tourvisorHotelStars(offer);
    const rating = Number(String(offer.hotelRating).replace(',', '.'));
    const flights = Array.isArray(offer.flights)
      ? offer.flights.filter(value => typeof value === 'string').map(clean).filter(Boolean).join('\n') : text('flights');
    return {
      hotel: hotelTitle(hotel), country: text('country'), destination: text('destination'), program: text('program'),
      stars, nights: offer.nights, transit, departure: offer.departureDate, flight: tourvisorFlightName(offer.flight),
      room: text('room'), meal: tourvisorMealName(offer), operator: text('operator'), price: availablePrice ? offer.price : null, expiresAt,
      images: photoURLs(offer, exactQuote),
      hotelRating: rating > 0 && rating <= 5 ? rating.toLocaleString('ru-RU') : '',
      hotelDescription: tourHotelDescription(offer), flights, services: text('services'),
      baggage: text('baggage'), transfer: text('transfer'), insurance: text('insurance'),
    };
  }

  function hotelTitle(name) {
    return tourHotelName(name);
  }

  function nights(value) {
    return value + ' ' + ({ one: 'ночь', few: 'ночи', many: 'ночей' })[plural.select(value)];
  }


  function render(offer) {
    const previous = currentOffer;
    currentOffer = offer;
    expires = Math.min(offer.expiresAt, bishkekMidnight(offer.departure));
    const sameGallery = previous && previous.hotel === offer.hotel && previous.country === offer.country &&
      previous.stars === offer.stars && previous.images.length === offer.images.length &&
      previous.images.every((src, i) => src === offer.images[i]);
    if (sameGallery && Object.keys(offer).every(key => key === 'images' || key === 'expiresAt' || previous[key] === offer[key])) {
      if (!photos.length && offer.images.length) showPhotos(offer);
      watchExpiry();
      return;
    }
    clearDraft();
    if (!sameGallery && photoDialog.open) photoDialog.close();
    const price = offer.price === null ? '' : money.format(offer.price) + ' сом';
    const duration = nights(offer.nights);
    const transit = offer.transit
      ? 'В отеле ' + nights(offer.nights - offer.transit) + ' · в дороге ' + nights(offer.transit) : '';
    const tripDate = displayDate(offer.departure, true);
    const guests = party(group);
    const customOrigin = cityKey(group.origin) !== cityKey('Бишкек');
    const place = tourvisorPlace(offer);
    // Supplier names sometimes append an entire previous hotel name.
    // Keep it in the facts and the manager's draft, out of the headline.
    const former = offer.hotel.match(/^(.+?)\s+\((?:ex\.?|быв\.)\s+(.+)\)$/iu);
    title.textContent = former ? former[1] : offer.hotel;
    const location = find('[data-tour-place]');
    setPlaceIcon(location, offer.country, 'pin');
    location.querySelector('span').textContent = place;
    location.hidden = !place;
    find('[data-tour-origin]').textContent = group.origin;
    const guestsLabel = find('[data-tour-guests]');
    guestsLabel.replaceChildren();
    guests.split(' + ').forEach((part, index) => {
      const span = document.createElement('span');
      if (index) guestsLabel.append(' ');
      span.textContent = (index ? '+ ' : '') + part;
      guestsLabel.append(span);
    });
    find('[data-tour-departure]').textContent = tripDate;
    find('[data-tour-duration]').textContent = duration;
    find('[data-tour-transit]').hidden = !transit;
    find('[data-tour-transit]').textContent = transit;
    document.title = offer.hotel + ' — ' + offer.country + ' | SkyTicket';
    const priceLabel = find('[data-tour-price-label]');
    priceLabel.hidden = !price;
    priceLabel.textContent = group.standard ? 'Стоимость за двоих' :
      group.adults + group.kids === 1 ? 'Стоимость за одного' : 'Стоимость за всех';
    find('[data-tour-price]').textContent = price || (requestOnly ? 'Цена по запросу' : 'Цена уточняется');
    find('[data-tour-price]').classList.toggle('tour-request', !price);
    find('[data-tour-quote-label]').textContent = price ? 'Уточнить наличие' :
      requestOnly ? 'Рассчитать стоимость' : 'Уточнить цену и наличие';
    find('[data-tour-price-note]').textContent = price ? 'Менеджер подтвердит цену и наличие мест.' :
      requestOnly && customOrigin ? 'Менеджер проверит вылет из выбранного города и рассчитает стоимость поездки.' :
      requestOnly && group.adults + group.kids === 1 ? 'Менеджер проверит размещение и уточнит цену для одного туриста.' :
      requestOnly ? 'Менеджер подберёт размещение и рассчитает стоимость за всех.' :
      'Менеджер проверит стоимость и наличие мест на эти даты.';
    const starBadge = find('[data-tour-stars]');
    starBadge.hidden = !offer.stars;
    starBadge.setAttribute('role', 'img');
    starBadge.setAttribute('aria-label', 'Категория отеля — ' + offer.stars);
    starBadge.textContent = '★'.repeat(offer.stars);
    const rating = find('[data-tour-rating]');
    rating.hidden = !offer.hotelRating;
    rating.textContent = offer.hotelRating ? offer.hotelRating + ' из 5' : '';
    rating.title = 'Рейтинг отеля';
    find('[data-tour-category]').hidden = !offer.stars && !offer.hotelRating;
    find('[data-tour-about]').hidden = !offer.hotelDescription;
    find('[data-tour-description]').textContent = offer.hotelDescription;
    const summary = [
      ['Куда', place],
      ['Город вылета', group.origin],
      ['Дата вылета', tripDate],
      ['Продолжительность', [duration, transit].filter(Boolean).join(' · ')],
      ['Туристы', guests],
      ['Возраст детей', group.kids && group.ages],
    ];
    const sameDestination = [offer.country, ...offer.destination.split(',')].some(name => cityKey(offer.program) === cityKey(name));
    const { rows, questions } = serviceDetails(offer, requestOnly);
    clarify.hidden = !questions;
    find('[data-tour-questions]').textContent = questions.charAt(0).toUpperCase() + questions.slice(1);
    const details = [
      ['Тип номера', offer.room],
      ['Питание', offer.meal],
      ['Тип рейса', requestOnly && customOrigin ? '' : offer.flight],
      ['Туроператор', offer.operator],
      ['Программа тура', sameDestination || (requestOnly && customOrigin) ? '' : offer.program],
      ['Рейсы', requestOnly && customOrigin ? '' : offer.flights],
      ['Услуги', requestOnly && customOrigin ? '' : offer.services],
      ...rows,
      ['Прежнее название отеля', former?.[2]],
    ];
    facts.replaceChildren();
    for (const [key, value] of details) {
      if (!value) continue;
      const row = document.createElement('div');
      if (value.length > 40 || value.includes('\n')) row.className = 'tour-wide';
      for (const [tag, text] of [['dt', key], ['dd', value]]) {
        const item = document.createElement(tag);
        item.textContent = text;
        row.append(item);
      }
      facts.append(row);
    }
    facts.hidden = !facts.children.length;
    find('#tour-conditions-title').textContent = requestOnly && !facts.hidden ? 'Пример условий тура' : 'Условия тура';
    find('.tour-conditions').hidden = facts.hidden && clarify.hidden;
    find('.tour-story').hidden = facts.hidden && clarify.hidden && !offer.hotelDescription;
    if (!sameGallery) showPhotos(offer);
    function openDraft(requestPhoto = false) {
      if (!stillCurrent()) return expired();
      draft.value = [
        'Здравствуйте, SkyTicket! Уточните, пожалуйста, наличие и итоговую стоимость тура.',
        'Отель — ' + offer.hotel + (offer.stars ? ' ' + offer.stars + '★' : ''),
        ...summary.concat(details.slice(0, 4)).filter(([, value]) => value).map(([key, value]) => key + ' — ' + value),
        exactQuote && 'Номер варианта — ' + id.slice(6),
        price && priceLabel.textContent + ' — ' + price,
        questions && 'Прошу также уточнить условия (' + questions + ').',
        requestPhoto && 'Пришлите, пожалуйста, фотографии отеля.',
      ].filter(Boolean).join('\n');
      updateSend();
      modal.showModal();
    }
    quote.onclick = clarify.onclick = () => openDraft();
    askPhoto.onclick = () => openDraft(true);
    state.hidden = true;
    content.hidden = false;
    watchExpiry();
  }

  function updateSend() {
    if (!draft.value.trim()) {
      send.removeAttribute('href');
      send.setAttribute('aria-disabled', 'true');
      return;
    }
    recipient.searchParams.set('text', draft.value.trim());
    send.href = recipient.href;
    send.removeAttribute('aria-disabled');
  }

  async function load() {
    if (!id) return showState('Ссылка на тур неполная. Откройте предложение из каталога.');
    if (loading || document.hidden) return;
    loading = true;
    lastAttempt = Date.now();
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refreshIfDue, refreshInterval);
    const initial = !currentOffer;
    if (initial) showState(exactQuote ? 'Уточняем цену для выбранных туристов…' : 'Проверяем предложение…', false, true);
    try {
      if (exactQuote) {
        const selected = await tourQuotes.detail(id, group);
        const offer = selected && parseOffer(selected);
        if (!offer) return expired();
        tourSelection.connect(find('[data-pick]'), selected, group);
        render(offer);
        return;
      }
      const result = await loadTourFeed('ids', {ids:id});
      const pending = Array.isArray(result.pendingOffers) ? result.pendingOffers.find(offer => offer?.id === id) : null;
      const selected = result.offers.find(offer => offer?.id === id);
      const offer = pending ? parseOffer(pending, true) : selected && parseOffer(selected);
      if (!offer) return expired();
      tourSelection.connect(find('[data-pick]'), pending || selected, group);
      render(offer);
    } catch {
      if (exactQuote) showState('Не удалось подтвердить цену и наличие мест для выбранных туристов. Повторите проверку или выберите другой тур.', true);
      else if (initial) showState('Не удалось загрузить условия тура. Попробуйте ещё раз или вернитесь в каталог.', true);
    } finally {
      loading = false;
    }
  }

  function refreshIfDue() {
    if (!id || document.hidden) return;
    const delay = refreshInterval - (Date.now() - lastAttempt);
    if (delay <= 0) {
      void load();
    } else {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(refreshIfDue, delay);
    }
  }

  retry.addEventListener('click', load);
  draft.addEventListener('input', updateSend);
  send.addEventListener('click', (event) => {
    if (!stillCurrent()) {
      event.preventDefault();
      expired();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (expires) watchExpiry();
    refreshIfDue();
  });
  window.addEventListener('pageshow', refreshIfDue);
  if (id) {
    const canonical = document.querySelector('link[rel="canonical"]');
    const address = new URL(canonical.href);
    address.searchParams.set('id', id);
    for (const [name, value] of tourPartyParams(group)) address.searchParams.set(name, value);
    canonical.href = address.href;
  }
  void load();
})();
