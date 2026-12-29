(() => {
  'use strict';

  const root = document.querySelector('[data-tour-detail]');
  if (!root) return;

  const catalog = '/goryashchie-tury/';
  const params = new URLSearchParams(location.search);
  const ids = params.getAll('id');
  const id = ids.length === 1 && /^tourvisor-[0-9a-f]{24}$/.test(ids[0]) ? ids[0] : '';
  const back = params.get('back');
  const validBack = back && (back === catalog || back.startsWith(catalog + '?')) && !/[#\\\u0000-\u001f\u007f]/.test(back);
  const anchor = params.get('returnTo') === 'results' ? '#results' : id ? '#' + id : '';
  const fromSelection = params.get('returnTo') === 'selection' && tourSelection.includesDetail(id);
  const returnURL = fromSelection ? tourSelection.returnLink() :
    validBack ? back + anchor : catalog;
  root.querySelectorAll('[data-tour-back]').forEach(link => {
    link.href = returnURL;
    if (fromSelection) link.firstChild.textContent = 'К подборке ';
    link.hidden = false;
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
  const image = find('[data-tour-image]');
  const caption = find('[data-tour-image-caption]');
  const photoDialog = find('[data-tour-photo-dialog]');
  const largeImage = find('[data-tour-large-image]');
  const imageOpen = find('[data-tour-image-open]');
  imageOpen.onclick = () => {
    largeImage.src = image.currentSrc;
    largeImage.alt = image.alt;
    photoDialog.showModal();
  };
  const destinations = new Map([...find('[data-tour-destinations]').content.children]
    .map((element) => [element.dataset.country, element.dataset.image]));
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

  function showState(message, canRetry = false) {
    clearTimeout(expiryTimer);
    expires = undefined;
    currentOffer = undefined;
    clearDraft();
    content.hidden = true;
    title.textContent = 'Детали тура';
    find('[data-tour-place]').hidden = true;
    find('[data-tour-category]').hidden = true;
    if (photoDialog.open) photoDialog.close();
    document.title = 'Детали тура из Бишкека | SkyTicket';
    status.textContent = message;
    retry.hidden = !canRetry;
    state.hidden = false;
  }

  function expired() {
    showState('Цена этого тура больше не актуальна. В каталоге могут быть другие даты или предложения.', true);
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
    const expiresAt = Date.parse(offer?.expiresAt);
    const date = Date.parse(offer?.departureDate);
    const now = Date.now();
    if (
      !offer || typeof offer.country !== 'string' || offer.sourceId !== 'tourvisor:' + offer.country ||
      typeof offer.hotel !== 'string' || !clean(offer.hotel) || !clean(offer.country) ||
      offer.currency !== 'KGS' || offer.priceBasis !== 'two_adults' ||
      (!pending && (!Number.isFinite(offer.price) || offer.price <= 0)) ||
      !Number.isInteger(offer.nights) || offer.nights <= 0 ||
      !Number.isFinite(observed) || observed > now || !Number.isFinite(expiresAt) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(offer.departureDate) || !Number.isFinite(date) ||
      iso(new Date(date)) !== offer.departureDate
    ) throw new Error('Invalid tour offer');
    if (expiresAt <= now || offer.departureDate <= today()) return null;

    const text = (key) => typeof offer[key] === 'string' ? clean(offer[key]) : '';
    const transit = Number.isInteger(offer.transitNights) &&
      offer.transitNights > 0 && offer.transitNights < offer.nights ? offer.transitNights : 0;
    const hotel = text('hotel');
    const stars = tourvisorHotelStars(offer);
    return {
      hotel: hotelTitle(hotel), country: text('country'), destination: text('destination'), program: text('program'),
      stars, nights: offer.nights, transit, departure: offer.departureDate, flight: tourvisorFlightName(offer.flight),
      room: text('room'), meal: tourvisorMealName(offer), operator: text('operator'), price: pending ? null : offer.price, expiresAt,
      image: tourvisorPhoto(offer.image), hotelRating: text('hotelRating'), hotelDescription: text('hotelDescription'),
    };
  }

  function hotelTitle(name) {
    return name.replace(/\s+[1-5]\s*[*★]$/, '');
  }

  function nights(value) {
    return value + ' ' + ({ one: 'ночь', few: 'ночи', many: 'ночей' })[plural.select(value)];
  }

  function showImage(offer) {
    const destination = offer.country === 'Турция' &&
      offer.destination.split(',').some(part => part.trim() === 'Стамбул')
      ? '/assets/istanbul.webp' : destinations.get(offer.country);
    const alternatives = [];
    if (offer.image) alternatives.push([offer.image, 'Фото отеля', offer.hotel]);
    if (destination) alternatives.push([destination, 'Иллюстрация направления', '']);
    alternatives.push(['/assets/wing.webp', 'Иллюстрация поездки', '']);
    image.hidden = false;
    imageOpen.hidden = true;
    image.onload = () => { imageOpen.hidden = false; };
    const next = () => {
      if (!alternatives.length) {
        image.hidden = true;
        caption.textContent = '';
        imageOpen.hidden = true;
        return;
      }
      const [src, label, alt] = alternatives.shift();
      image.alt = alt;
      caption.textContent = label;
      image.src = src;
    };
    image.onerror = next;
    next();
  }

  function render(offer) {
    const previous = currentOffer;
    currentOffer = offer;
    expires = Math.min(offer.expiresAt, bishkekMidnight(offer.departure));
    if (previous && Object.keys(offer).every((key) => key === 'expiresAt' || previous[key] === offer[key])) {
      watchExpiry();
      return;
    }
    clearDraft();
    if (photoDialog.open) photoDialog.close();
    const price = offer.price === null ? '' : money.format(offer.price) + ' сом';
    const duration = nights(offer.nights) + (offer.transit
      ? ' · в отеле ' + nights(offer.nights - offer.transit) + ' · в дороге ' + nights(offer.transit) : '');
    const tripDate = displayDate(offer.departure, true);
    const place = tourvisorPlace(offer);
    title.textContent = offer.hotel;
    const location = find('[data-tour-place]');
    location.querySelector('span').textContent = place;
    location.hidden = !place;
    find('[data-tour-departure]').textContent = tripDate;
    find('[data-tour-duration]').textContent = duration;
    document.title = offer.hotel + ' — тур из Бишкека | SkyTicket';
    find('[data-tour-price]').textContent = price || 'Цена уточняется';
    find('[data-tour-quote-label]').textContent = price ? 'Уточнить наличие' : 'Уточнить цену и наличие';
    find('[data-tour-price-note]').textContent = price ? 'Менеджер подтвердит цену, наличие мест и состав тура.' :
      'Менеджер проверит цену и наличие мест для двух взрослых.';
    const starBadge = find('[data-tour-stars]');
    starBadge.hidden = !offer.stars;
    starBadge.setAttribute('aria-label', 'Категория отеля — ' + offer.stars);
    starBadge.textContent = '★'.repeat(offer.stars);
    const rating = find('[data-tour-rating]');
    rating.hidden = !offer.hotelRating;
    rating.textContent = offer.hotelRating ? 'Рейтинг отеля ' + offer.hotelRating : '';
    find('[data-tour-category]').hidden = !offer.stars && !offer.hotelRating;
    find('[data-tour-about]').hidden = !offer.hotelDescription;
    find('[data-tour-description]').textContent = offer.hotelDescription;
    const details = [
      ['Куда', place],
      ['Город вылета', 'Бишкек'],
      ['Дата вылета', tripDate],
      ['Продолжительность', duration],
      ['Туристы', 'Двое взрослых'],
      ['Программа тура', offer.program !== offer.destination && offer.program !== offer.country ? offer.program : ''],
      ['Номер', offer.room],
      ['Питание', offer.meal],
      ['Туроператор', offer.operator],
      ['Тип рейса', offer.flight],
    ];
    facts.replaceChildren();
    for (const [key, value] of details.slice(5)) {
      if (!value) continue;
      const row = document.createElement('div');
      for (const [tag, text] of [['dt', key], ['dd', value]]) {
        const item = document.createElement(tag);
        item.textContent = text;
        row.append(item);
      }
      facts.append(row);
    }
    find('.tour-conditions').hidden = !facts.children.length;
    showImage(offer);
    quote.onclick = () => {
      if (!stillCurrent()) return expired();
      draft.value = [
        'Здравствуйте, SkyTicket! Уточните, пожалуйста, наличие и итоговую стоимость тура.',
        'Отель — ' + offer.hotel + (offer.stars ? ' ' + offer.stars + '★' : ''),
        ...details.filter(([, value]) => value).map(([key, value]) => key + ' — ' + value),
        ...(price ? ['Цена в каталоге — ' + price + ' за двух взрослых.'] : []),
      ].join('\n');
      updateSend();
      modal.showModal();
    };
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
    if (initial) showState('Проверяем наличие предложения…');
    try {
      const response = await fetch(tourFeedURL(), { cache: 'no-cache', signal: AbortSignal.timeout(12_000) });
      if (!response.ok) throw new Error('Tour catalog request failed');
      const result = await response.json();
      if (!Array.isArray(result.offers)) throw new Error('Tour catalog response is invalid');
      const pending = Array.isArray(result.pendingOffers) ? result.pendingOffers.find(offer => offer?.id === id) : null;
      const selected = result.offers.find(offer => offer?.id === id);
      const offer = pending ? parseOffer(pending, true) : selected && parseOffer(selected);
      if (!offer) return expired();
      tourSelection.connect(find('[data-pick]'), pending || selected);
      render(offer);
    } catch {
      if (initial) showState('Не удалось загрузить условия тура. Попробуйте ещё раз или вернитесь в каталог.', true);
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
    canonical.href = address.href;
  }
  void load();
})();
