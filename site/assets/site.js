'use strict';

// The single-file preview swaps pages without reloading the document.
let pageEvents;
function init() {
  pageEvents?.abort();
  pageEvents = new AbortController();
  initNavigation(pageEvents.signal);
  const hero = document.querySelector('.hero');
  const booking = document.querySelector('#booking');
  if (hero) initGallery(hero);
  if (booking) initBooking(booking);
  document.querySelectorAll('[data-stay-country]').forEach(place =>
    setPlaceIcon(place, place.dataset.stayCountry, 'pin'));
  document.querySelectorAll('.country-grid .country h3, .hp-picture[data-route] h3').forEach(title => {
    if (!title.querySelector('.country-flag')) title.insertAdjacentHTML('afterbegin', countryFlag(title.textContent));
  });
}

function initNavigation(signal) {
  const trigger = document.querySelector('#burger');
  const menu = document.querySelector('#menu');
  if (!trigger || !menu) return;

  function toggle(open) {
    trigger.setAttribute('aria-expanded', String(open));
    trigger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Меню');
    menu.classList.toggle('open', open);
    if (open) menu.querySelector('a')?.focus({ preventScroll: true });
  }
  const isOpen = () => menu.classList.contains('open');
  const outside = ({ target }) => {
    if (isOpen() && !menu.contains(target) && !trigger.contains(target)) toggle(false);
  };
  trigger.onclick = () => toggle(!isOpen());
  menu.onclick = (event) => {
    if (event.target.closest('a, [data-callback]')) toggle(false);
  };
  document.addEventListener('pointerdown', outside, { signal });
  document.addEventListener('focusin', outside, { signal });
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && isOpen()) {
        toggle(false);
        trigger.focus();
      }
    },
    { signal },
  );
  matchMedia('(max-width: 930px)').addEventListener('change', () => toggle(false), { signal });
}

function initGallery(hero) {
  const slides = [...hero.querySelectorAll('.scene')];
  const dots = hero.querySelectorAll('.track b');
  const link = hero.querySelector('.location');
  const label = link?.querySelector('span');
  if (!slides.length || !label) return;
  let index = Math.max(
    0,
    slides.findIndex((item) => item.classList.contains('on')),
  );
  function move(step) {
    index = (index + step + slides.length) % slides.length;
    const target = slides[index];
    if (target.dataset.src && !target.getAttribute('src')) {
      target.src = target.dataset.src;
    }
    slides.forEach((slide, i) => {
      slide.classList.toggle('on', i === index);
      slide.setAttribute('aria-hidden', String(i !== index));
      dots[i]?.classList.toggle('on', i === index);
    });
    const { name, page } = slides[index].dataset;
    label.textContent = name;
    setPlaceIcon(link, name.split(', ').at(-1), 'pin');
    link.setAttribute('href', page);
  }
  move(0);
  hero.querySelectorAll('button[data-dir]').forEach((button) => {
    button.onclick = () => move(Number(button.dataset.dir));
  });
  hero.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  });
  let touch;
  hero.addEventListener(
    'touchstart',
    (event) => {
      touch = event.touches.length === 1 && !event.target.closest('button, a') ? event.touches[0] : null;
    },
    { passive: true },
  );
  hero.addEventListener(
    'touchcancel',
    () => {
      touch = null;
    },
    { passive: true },
  );
  hero.addEventListener(
    'touchend',
    (event) => {
      const end = event.changedTouches[0];
      if (!touch || touch.identifier !== end.identifier) return;
      const dx = end.clientX - touch.clientX;
      const dy = end.clientY - touch.clientY;
      touch = null;
      if (Math.abs(dx) >= 55 && Math.abs(dx) > 2 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
    },
    { passive: true },
  );
}

const services = {
  tour: {
    action: 'Подобрать тур',
    guests: 'Туристы',
    dates: 'Даты тура',
    dest: 'Страна, город, отель',
    get choices() { return [...tourFeedCountries(), 'Пока выбираю']; },
    intro: 'Хочу подобрать тур.',
    hint: 'Можно добавить пожелания к отелю и питанию.',
  },
  air: {
    action: 'Подобрать рейс',
    guests: 'Пассажиры',
    dates: 'Даты полёта',
    dest: 'Страна, город',
    choices: ['Стамбул', 'Дубай', 'Пхукет', 'Москва', 'Анталья', 'Ташкент'],
    intro: 'Помогите подобрать авиабилеты.',
    hint: 'Укажите в сообщении, нужен ли багаж и сколько будет чемоданов.',
  },
  visa: {
    action: 'Узнать о визе',
    guests: 'Заявители',
    dates: 'Дата поездки',
    dest: 'Выберите страну',
    choices: ['Шенгенская виза', 'Виза в США'],
    intro: 'Нужна консультация по визе.',
    hint: 'Можно добавить страны поездки. Для консультации не нужны паспортные данные.',
  },
};

const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const departureCities = ['Бишкек', 'Ош', 'Алматы', 'Ташкент'];
const plural = new Intl.PluralRules('ru');
const adults = { one: 'взрослый', few: 'взрослых', many: 'взрослых' };
const children = { one: 'ребёнок', few: 'ребёнка', many: 'детей' };
function party(s) {
  if (!Number.isSafeInteger(s.adults) || !Number.isSafeInteger(s.kids ?? 0)) return 'Уточните состав';
  const main = `${s.adults} ${adults[plural.select(s.adults)]}`;
  return s.kids ? `${main} + ${s.kids} ${children[plural.select(s.kids)]}` : main;
}

// All trip dates are calendar days. Store ISO dates and do arithmetic in UTC
// so a change of time zone or daylight saving cannot move a booking by a day.
const bishkekDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Bishkek',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const monthName = new Intl.DateTimeFormat('ru', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('ru', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const today = () => bishkekDate.format(new Date());
// Kyrgyzstan observes UTC+06:00 year-round.
const bishkekMidnight = (day) => Date.parse(day + 'T00:00:00+06:00');
const iso = (date) => date.toISOString().slice(0, 10);
const firstTourDay = () => iso(new Date(Date.parse(today()) + 86400000));
function displayDate(day, year = false) {
  const text = shortDate.format(new Date(day)).replaceAll('.', '');
  return year ? `${text} ${day.slice(0, 4)}` : text;
}
function displayRange({ start, end }, year = false) {
  if (!start) return '';
  return displayDate(start, year) + (end ? ' – ' + displayDate(end, year) : '');
}

const tourFeedOrigin = () => document.querySelector('meta[name="tour-feed-origin"]').content;
const catalogPath = '/api/tour-catalog';
const catalogRequests = new Map(), catalogCopies = new Map();
const publicFilters = new Set(['country','from','to','min','max','order','stars','flight','page','size']);
let activeCatalog = 0, backupCatalog, hotelDirectory = [], childAgeOptions = {};
function reserveHotels() { return hotelDirectory; }

// Keep only a few public responses in this page's memory. A copy can be read
// only when the server explicitly confirms that exact URL again with a 304.
async function readCatalog(url, mode, conditional = false) {
  const prior = conditional && catalogCopies.get(url);
  const response = await fetch(url, {
    cache:'no-store', mode:'same-origin', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(4500),
    ...(prior && {headers:{'If-None-Match':prior.tag}}),
  });
  if (prior && response.status === 304) return prior.data;
  if (!response.ok) throw Error('Catalog unavailable');
  const raw = await response.json();
  if (!Array.isArray(raw?.offers) || (mode && (raw.serverCatalog !== true || (raw.mode && raw.mode !== mode))) ||
      (raw.pendingOffers != null && !Array.isArray(raw.pendingOffers)) ||
      (raw.hotels != null && !Array.isArray(raw.hotels))) throw Error('Invalid catalog');
  const data = raw.hotels ? { ...raw, hotels:catalogHotels(raw.hotels,mode) } : raw;
  if (conditional) {
    const tag = response.headers?.get?.('ETag');
    catalogCopies.delete(url);
    if (tag) {
      catalogCopies.set(url, {tag,data});
      if (catalogCopies.size > 4) catalogCopies.delete(catalogCopies.keys().next().value);
    }
  }
  return data;
}

// Older versions of our server exposed a complete price snapshot and a
// separate hotel directory. The latter's prices are strictly a last resort.
function legacyCatalog() {
  backupCatalog ??= Promise.all([
    readCatalog(catalogPath + '?mode=prices').catch(() => null),
    readCatalog(catalogPath).catch(() => null),
  ]).then(([prices, directory]) => {
    if (!prices && !directory) throw Error('Catalog unavailable');
    const { generatedAt, sources, offers, pendingOffers } = prices || directory;
    return { generatedAt, sources, offers, pendingOffers, hotels:directory?.hotels,
      childAgeOptions:directory?.childAgeOptions || prices?.childAgeOptions };
  }).finally(() => { backupCatalog = undefined; });
  return backupCatalog;
}

function catalogHotels(hotels, mode) {
  const valid = hotels.filter(h => typeof h?.country === 'string' && typeof h.hotel === 'string' &&
    h.hotel.trim() && h.hotel.length <= 120 && !/[<>]/.test(h.hotel));
  if (mode === 'places') return valid;
  return valid.map(({country,hotel,destination,resorts,hotelStars,hotelId,image,images,description}) => ({
      country,hotel,destination,hotelStars,image,description,
      ...(Array.isArray(resorts) && {resorts}),
      ...(hotelId && /^[1-9]\d{0,18}$/.test(String(hotelId)) ? {hotelId:String(hotelId)} : {}),
      images:Array.isArray(images) ? images.filter(src => typeof src === 'string' && src && src.length <= 300).slice(0,5) : [],
    }));
}

async function loadTourFeed(mode = 'tours', params = {}) {
  const query = new URLSearchParams({mode});
  for (const [name, value] of Object.entries(params)) {
    if (name !== 'mode' && value != null) query.set(name, value);
  }
  const url = catalogPath + '?' + query;
  const update = mode === 'places' || mode === 'dates' ? 0 : ++activeCatalog;
  if (!catalogRequests.has(url)) {
    const conditional = (mode === 'page' || mode === 'tours') &&
      Object.keys(params).every(key => publicFilters.has(key));
    const request = readCatalog(url, mode, conditional).catch(legacyCatalog)
      .then(data => ({ ...data, mode }))
      .finally(() => catalogRequests.delete(url));
    catalogRequests.set(url, request);
  }
  const data = await catalogRequests.get(url);
  // A slower previous filter, the calendar and the destination picker must
  // never replace reference data on the current results page.
  if (update && activeCatalog === update) {
    if (data.hotels) hotelDirectory = data.hotels;
    if (data.childAgeOptions) childAgeOptions = data.childAgeOptions;
  }
  return data;
}

// Bishkek, all flights (including non-charter), checked against the public
// Tourvisor destination picker on eltravel.kg/podbor-tura on 29 Dec 2026.
// The directory is useful even before the feed arrives. It does not imply availability.
function tourFeedCountries({ sources } = {}) {
  const names = new Set([
    'Абхазия', 'Азербайджан', 'Вьетнам', 'Грузия', 'Египет', 'Индия', 'Индонезия',
    'Казахстан', 'Катар', 'Китай', 'Маврикий', 'Малайзия', 'Мальдивы', 'ОАЭ', 'Оман',
    'Россия', 'Сейшелы', 'Таиланд', 'Танзания', 'Тунис', 'Турция', 'Узбекистан',
    'Филиппины', 'Шри-Ланка', 'Япония',
  ]);
  for (const source of Array.isArray(sources) ? sources : []) {
    if (typeof source?.id !== 'string' || !source.id.startsWith('tourvisor:')) continue;
    const name = source.id.slice('tourvisor:'.length);
    if (/^\p{L}[\p{L}\p{M} '’.-]{0,74}$/u.test(name)) names.add(name);
  }
  return [...names].sort((a,b) => a.localeCompare(b,'ru'));
}

function tourFeedOffers({ offers, pendingOffers }) {
  const held = new Set(Array.isArray(pendingOffers) ? pendingOffers.map(o => o?.id) : []);
  const first = today(), now = Date.now();
  return offers.filter(o =>
    typeof o?.id === 'string' && /^tourvisor-[0-9a-f]{24}$/.test(o.id) && !held.has(o.id) &&
    typeof o.country === 'string' && o.country.trim() && o.sourceId === 'tourvisor:' + o.country &&
    o.priceBasis === 'two_adults' && o.currency === 'KGS' && Number.isFinite(o.price) && o.price > 0 &&
    Number.isInteger(o.nights) && o.nights > 0 && typeof o.hotel === 'string' && o.hotel.trim() &&
    ['destination', 'room', 'meal'].every(k => o[k] == null || typeof o[k] === 'string') &&
    /^\d{4}-\d{2}-\d{2}$/.test(o.departureDate) && o.departureDate > first &&
    Number.isFinite(Date.parse(o.departureDate)) && iso(new Date(o.departureDate)) === o.departureDate &&
    Date.parse(o.observedAt) <= now && Date.parse(o.expiresAt) > now);
}

const resortName = value => clean(value).replace(/горящий тур$/iu, '').trim();
function tourResorts({ country, destination, resorts }) {
  const names = new Map();
  const places = Array.isArray(resorts) ? resorts : typeof destination === 'string' ? destination.split(',') : [];
  for (const value of places) {
    if (typeof value !== 'string') continue;
    const name = resortName(value);
    const key = name.toLowerCase();
    if (key && key !== clean(country || '').toLowerCase() && !/^(?:\d|до моря)/i.test(name) && !names.has(key)) names.set(key, name);
  }
  return [...names.values()];
}

function tourvisorPhoto(value) {
  const prefix = tourFeedOrigin() + '/data/tourvisor-images/';
  if (typeof value === 'string' && prefix.startsWith('https://tours-feed.stride.kg/'))
    value = value.replace('https://ohayo.stride.kg/data/tourvisor-images/',prefix);
  return typeof value === 'string' && value === value.trim() && value.startsWith(prefix) &&
    /^[a-f0-9]{64}\.jpg$/.test(value.slice(prefix.length)) ? value : '';
}

function tourvisorFlightName(type) {
  return type === 'charter' ? 'Чартерный' : type === 'regular' ? 'Регулярный' : '';
}

function tourvisorPlace({ country, destination }) {
  const parts = typeof destination === 'string' ? destination.split(',').map(resortName) : [];
  const region = parts.filter(part => part && cityKey(part) !== cityKey(country)).join(', ');
  return [country, region].filter(Boolean).join(' · ');
}

const tourvisorMealLabels = new Map(Object.entries({
  'Без питания': ['ro', 'ob', 'без питания', 'ro - без питания', 'ob - без питания'],
  'Завтраки': ['bb', 'завтрак', 'завтраки', 'только завтрак', 'bb - только завтрак'],
  'Завтрак и ужин': ['hb', 'завтрак, ужин', 'завтрак и ужин', 'hb - завтрак, ужин', 'hb - завтрак и ужин'],
  'Трёхразовое питание': ['fb', 'полный пансион', 'трехразовое питание', 'fb - полный пансион'],
  'Всё включено': ['ai', 'все включено', 'ai - все включено'],
  'Ультра всё включено': ['uai', 'ультра все включено', 'uai - ультра все включено'],
}).flatMap(([label, aliases]) => aliases.map((value) => [value, label])));

const tourStarSuffix = /\s+([1-5])(?:\s*[*★]|\s+stars?)$/i;
function listedStars(offer) {
  if (Number.isInteger(offer.hotelStars) && offer.hotelStars >= 1 && offer.hotelStars <= 5) return offer.hotelStars;
  return Number(clean(offer.hotel || '').match(tourStarSuffix)?.[1] || 0);
}
// Join only presentation fields. A name by itself is ambiguous even within
// one country. Never import a date, rate or availability from this index.
let hotelSource, hotelIndex;
function hotelIdentity(offer) {
  const norm = s => typeof s === 'string' ? clean(s).normalize('NFC').toLowerCase() : '';
  const name = norm(tourHotelName(offer.hotel));
  const area = norm(offer.destination).replace(/горящий тур$/u,'').trim().replace(/[ ,·]+\d[\d ]* *м до моря$/u,'').trim();
  return name && area && offer.country ? JSON.stringify([offer.country,name,area]) : '';
}
function hotelReference(offer) {
  if (!offer?.hotel || !offer.country) return;
  if (hotelSource !== hotelDirectory) {
    hotelSource = hotelDirectory;
    hotelIndex = new Map();
    for (const hotel of hotelDirectory) {
      const id = hotelIdentity(hotel);
      if (id) hotelIndex.set(id,hotelIndex.has(id) ? null : hotel);
    }
  }
  const match = hotelIndex.get(hotelIdentity(offer));
  if (!match || (match.hotelId && offer.hotelId && String(match.hotelId) !== String(offer.hotelId))) return;
  const a = listedStars(offer), b = listedStars(match);
  if (a && b && a !== b) return;
  return match;
}
function tourvisorHotelStars(offer) {
  return listedStars(offer) || listedStars(hotelReference(offer) || {});
}
function tourHotelDescription({ hotelDescription, description }) {
  for (const value of [hotelDescription, description]) {
    if (typeof value !== 'string') continue;
    const text = clean(value);
    if (!text || /^описание отеля временно отсутствует(?:\. вед[её]тся добавление информации)?\.?$/iu.test(text) ||
        /^пока без подробностей об отеле, но вы можете ознакомиться с условиями поездки\.?$/iu.test(text)) continue;
    return text;
  }
  return '';
}
function hotelImageURLs(offer) {
  const result = new Set();
  for (const src of [offer.image, ...(Array.isArray(offer.images) ? offer.images.slice(0,12) : [])]) {
    if (typeof src !== 'string' || src.length > 300) continue;
    const safe = tourvisorPhoto(src) || (!/\/(?:reg-|hotel_(?:country|region)_)/i.test(src) &&
      /^https:\/\/static\.tourvisor\.ru\/hotel_pics\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(src) && src);
    if (safe) result.add(safe);
  }
  return [...result];
}
function hotelPhotosFor(offer) {
  const entry = hotelReference(offer);
  const own = hotelImageURLs(offer);
  return entry && entry !== offer ? [...new Set(own.concat(hotelImageURLs(entry)))] : own;
}

function tourvisorMealName(offer) {
  const supplied = typeof offer.mealPlan === 'string' ? clean(offer.mealPlan) : '';
  if (supplied) return supplied;
  const raw = typeof offer.meal === 'string' ? clean(offer.meal) : '';
  return tourvisorMealLabels.get(raw.toLowerCase().replaceAll('ё', 'е')) || raw;
}

const cityKey = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]/gu, '');

// Only these local sprite IDs may appear in a use reference. An unknown
// destination keeps the normal icon even when its label came from the feed.
const placeFlags = new Map([
  ['ab', 'Абхазия'], ['az', 'Азербайджан'], ['vn', 'Вьетнам'], ['ge', 'Грузия'],
  ['eg', 'Египет'], ['in', 'Индия'], ['id', 'Индонезия'], ['kz', 'Казахстан', 'Алматы'],
  ['qa', 'Катар'], ['cn', 'Китай'], ['mu', 'Маврикий'], ['my', 'Малайзия'],
  ['mv', 'Мальдивы'], ['ae', 'ОАЭ', 'Дубай'], ['om', 'Оман'], ['ru', 'Россия', 'Москва'],
  ['sc', 'Сейшелы'], ['th', 'Таиланд', 'Пхукет'], ['tz', 'Танзания'], ['tn', 'Тунис'],
  ['tr', 'Турция', 'Стамбул', 'Анталья'], ['uz', 'Узбекистан', 'Ташкент'],
  ['ph', 'Филиппины'], ['lk', 'Шри-Ланка'], ['jp', 'Япония'],
  ['kg', 'Кыргызстан', 'Бишкек', 'Ош'], ['us', 'США', 'Виза в США'],
].flatMap(([id, ...names]) => names.map(name => [cityKey(name), id])));
function flagSource(name) {
  const code = typeof name === 'string' && placeFlags.get(cityKey(name));
  return code ? '/assets/country-flags.svg#' + code : '';
}
function countryFlag(name) {
  const src = flagSource(name);
  return src ? '<svg class="country-flag" aria-hidden="true"><use href="' + src + '"/></svg>' : '';
}
function setPlaceIcon(control, name, fallback) {
  const svg = control.firstElementChild;
  const src = flagSource(name);
  svg.setAttribute('class', src ? 'country-flag' : 'icon');
  svg.querySelector('use').setAttribute('href', src || '#i-' + fallback);
}

const clean = (text) =>
  text
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069]/g, '')
    .trim()
    .replace(/\s+/g, ' ');

// The catalogue, detail and share links carry only the group size and city.
const validDepartureCity = city => /^[\p{L}][\p{L}\p{M} '‘’–.,()-]{0,49}$/u.test(city);
const tourPartyLimits = Object.freeze({ adults: 6, kids: 3 });
const tourPartyHint = 'До 6 взрослых и до 3 детей.';
function tourPartyAllowed({ adults, kids }) {
  return Number.isInteger(adults) && adults >= 1 && adults <= tourPartyLimits.adults &&
    Number.isInteger(kids) && kids >= 0 && kids <= tourPartyLimits.kids;
}
function tourPartyParams({ origin, adults, kids }) {
  const params = new URLSearchParams();
  if (origin && origin !== 'Бишкек') params.set('origin', origin);
  if (adults && adults !== 2) params.set('adults', adults);
  if (kids) params.set('kids', kids);
  return params;
}
function tourParty(params) {
  const count = (key, min, fallback) => {
    const value = params.get(key);
    // Preserve legacy counts until the traveller explicitly changes them.
    if (!/^\d+$/.test(value)) return fallback;
    return Number.isSafeInteger(+value) && +value >= min ? +value : value;
  };
  const city = clean(params.get('origin') || '');
  const origin = departureCities.find(c => cityKey(c) === cityKey(city)) ||
    (validDepartureCity(city) ? city : 'Бишкек');
  const adults = count('adults', 1, 2);
  const kids = count('kids', 0, 0);
  const group = { origin, adults, kids, ages: '', standard: origin === 'Бишкек' && adults === 2 && !kids };
  // Only restore ages while moving between pages within this tab.
  if (kids && params.get('returnTo') !== 'selection') {
    try {
      const id = params.get('id');
      if (id?.startsWith('quote-')) {
        const saved = offerAgeMap().get(id + '|' + tourPartyParams(group));
        if (saved) group.ages = childAgeValues(saved.ages, kids)?.join(', ') || '';
        return group;
      }
      const draft = JSON.parse(sessionStorage.getItem('skyticket.trip.ages'));
      if (draft && draft.key === String(tourPartyParams(group)) && draft.until > Date.now()) {
        group.ages = childAgeValues(draft.ages, kids)?.join(', ') || '';
      }
    } catch { /* A private window can disable storage. */ }
  }
  return group;
}
// Legacy drafts may contain "4 и 7 лет". Only parse a complete, well-formed list.
// Never strip non-digits from a value such as "1а5" and turn it into an age.
function childAgeValues(value, kids) {
  if (!kids) return [];
  if (typeof value !== 'string' || value.length > 400) return null;
  const raw = value.trim();
  if (!/^\d{1,2}(?:(?:\s*[,;и]\s*|\s+)\d{1,2})*(?:\s*(?:лет|года?|г\.?))?$/iu.test(raw)) return null;
  const values = raw.match(/\d+/g).map(Number);
  return values.length === kids && values.every(age => age < 18) ? values : null;
}
const offerAgesKey = 'skyticket.trip.offerAges';
function offerAgeMap() {
  const items = JSON.parse(sessionStorage.getItem(offerAgesKey) || '[]');
  const now = Date.now();
  return new Map(items.filter(([,item]) => item?.until > now));
}
// A family can change ages without changing the head count. Never apply the
// current search draft to an older quote or expose child ages in a shared URL.
function rememberOfferAges(group, offers) {
  if (!group.kids || !offers.length) return;
  const ages = childAgeValues(group.ages, group.kids)?.join(', ');
  if (!ages) return;
  try {
    const saved = offerAgeMap();
    const suffix = '|' + tourPartyParams(group);
    const until = Date.now() + 30 * 60_000;
    for (const {id} of offers) {
      if (!/^quote-[1-9]\d{0,18}$/.test(id)) continue;
      const key = id + suffix;
      const old = saved.get(key);
      saved.delete(key);
      saved.set(key, { ages: old && old.ages !== ages ? '' : ages, until });
    }
    sessionStorage.setItem(offerAgesKey, JSON.stringify([...saved].slice(-1024)));
  } catch { /* If storage is unavailable, omit ages from the detail draft. */ }
}
function rememberTourAges(group) {
  const name = 'skyticket.trip.ages';
  const ages = childAgeValues(group.ages, group.kids)?.join(', ');
  try {
    if (!ages) sessionStorage.removeItem(name);
    else sessionStorage.setItem(name, JSON.stringify({
      key: String(tourPartyParams(group)), ages, until: Date.now() + 30 * 60_000,
    }));
  } catch { /* The current form still works without storage. */ }
}

let childAgeSequence = 0;
function childAgeFields(box, kids, initial, onDone) {
  const id = 'child-ages-' + ++childAgeSequence;
  box.classList.add('child-ages');
  box.innerHTML = '<legend></legend><div class="age-fields"></div>' +
    '<small></small><div class="age-error" role="alert"></div>';
  const legend = box.querySelector('legend');
  const fields = box.querySelector('.age-fields');
  const hint = box.querySelector('small');
  const error = box.querySelector('.age-error');
  hint.id = id + '-hint';
  error.id = id + '-error';
  const inputs = [];
  let when;
  function setTour(isTour) {
    when = isTour ? 'вылета' : 'заезда';
    hint.textContent = isTour
      ? 'До года укажите 0. Для детей 16–17 лет цену уточнит менеджер.'
      : 'Если ребёнку меньше года, укажите 0.';
    resize(inputs.length);
    if (inputs.length === 1) inputs[0].setAttribute('aria-label', legend.textContent);
  }
  const invalid = 'Укажите возраст цифрами от 0 до 17.';

  function warn(input, message = '') {
    for (const field of inputs) field.removeAttribute('aria-invalid');
    if (message) input.setAttribute('aria-invalid', 'true');
    error.textContent = message;
  }
  function add() {
    const n = inputs.length + 1;
    const label = document.createElement('label');
    label.innerHTML = '<span></span><input name="ages" type="text" inputmode="numeric" autocomplete="off">';
    label.firstChild.textContent = 'Ребёнок ' + n;
    const field = label.querySelector('input');
    field.setAttribute('aria-describedby', hint.id + ' ' + error.id);
    let last = '';
    // Reject mixed pastes before the browser can trim them to a numeric prefix.
    function reject(event) {
      event.preventDefault();
      warn(field, invalid);
    }
    field.onpaste = e => {
      if (!/^\d{1,2}$/.test(e.clipboardData?.getData('text/plain') || '')) reject(e);
    };
    field.onbeforeinput = e => {
      if (!e.inputType.startsWith('insert') || e.data == null) return;
      const next = field.value.slice(0, field.selectionStart) + e.data + field.value.slice(field.selectionEnd);
      if (!/^\d{0,2}$/.test(next)) reject(e);
    };
    field.oninput = () => {
      if (!/^\d{0,2}$/.test(field.value)) {
        field.value = last;
        warn(field, invalid);
        return;
      }
      last = field.value;
      warn(field, Number(last) >= 18 ? invalid : '');
    };
    field.onkeydown = e => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      if (inputs[n]) inputs[n].focus();
      else onDone();
    };
    inputs.push(field);
    fields.append(label);
  }
  function resize(count) {
    if (!Number.isInteger(count) || count < 0 || count > 99) return;
    box.hidden = !count;
    legend.textContent = (count === 1 ? 'Возраст ребёнка' : 'Возраст детей') + ' на дату ' + when;
    if (inputs.length === count) return;
    while (inputs.length > count) inputs.pop().parentElement.remove();
    while (inputs.length < count) add();
    inputs.forEach((field, index) => {
      field.parentElement.firstChild.hidden = count === 1;
      field.placeholder = count === 1 ? 'Полных лет' : 'Лет';
      field.setAttribute('aria-label', count === 1 ? legend.textContent : 'Возраст ребёнка ' + (index + 1));
      field.enterKeyHint = index < count - 1 ? 'next' : 'done';
    });
    warn();
  }
  function read() {
    const values = inputs.map(input => input.value);
    // A customer can request a quote without ages. Never silently omit a child
    // when only some members of a family have been entered.
    if (values.every(value => !value)) return '';
    const index = values.findIndex(value => !/^\d{1,2}$/.test(value) || Number(value) >= 18);
    if (index < 0) return values.map(Number).join(', ');
    warn(inputs[index], values[index] ? invalid : 'Укажите возраст ребёнка ' + (index + 1) + '.');
    inputs[index].focus();
    return null;
  }
  setTour(box.dataset.childAges !== 'stay');
  resize(kids);
  childAgeValues(initial, kids)?.forEach((age, index) => {
    inputs[index].value = age;
    inputs[index].oninput();
  });
  return { resize, read, setTour };
}

// Shared by the tour planner and hotel enquiry form. A change of mode never
// silently reduces the party selected for an accommodation-only enquiry.
function partyInputs(form, initial, ages) {
  const { adults, kids } = form.elements;
  const hint = form.querySelector('[data-party-limit]');
  const submit = form.querySelector('[type=submit]');
  const tour = () => !form.elements.mode || form.elements.mode.value === 'tour';
  const counters = [adults, kids].map(field => {
    field.value = initial[field.name];
    const [less, more] = field.parentElement.querySelectorAll('button');
    const min = Number(field.min);
    const change = amount => {
      const current = field.valueAsNumber;
      const next = Number.isInteger(current) ? Math.max(min, current + amount) : min;
      if (next >= min && (amount < 0 || next <= Number(field.max))) field.value = next;
      sync();
    };
    less.onclick = () => change(-1);
    more.onclick = () => change(1);
    field.oninput = sync;
    return () => {
      field.max = tour() ? tourPartyLimits[field.name] : 99;
      const n = field.valueAsNumber;
      const valid = /^\d+$/.test(field.value) && Number.isInteger(n) && n >= min && n <= Number(field.max);
      field.setCustomValidity(valid ? '' : 'Введите целое число от ' + min + ' до ' + field.max + '.');
      field.setAttribute('aria-invalid', String(!valid));
      less.disabled = !Number.isInteger(n) || n <= min;
      more.disabled = n >= Number(field.max);
      if (field === kids) {
        if (valid) ages.resize(n);
        else form.querySelector('[data-child-ages]').hidden = true;
      }
      return valid;
    };
  });
  function sync() {
    const valid = counters.map(update => update()).every(Boolean);
    hint.hidden = !tour() && valid;
    hint.textContent = (valid ? '' : 'Измените состав. ') + (tour() ? tourPartyHint : 'До 99 взрослых и до 99 детей.');
    hint.classList.toggle('is-invalid', !valid);
    submit.disabled = !valid;
    return valid;
  }
  sync();
  return sync;
}

// The directory remains usable before the feed arrives and without a connection.
// A resort belongs to its country. Equal names in different countries stay separate.
const tourHotelName = name => clean(name || '').replace(tourStarSuffix, '');
function bookingPlaces(feed, rows = feed ? tourFeedOffers(feed) : [], countries = tourFeedCountries(feed)) {
  const names = new Set(countries);
  for (const row of rows) {
    if (typeof row.country === 'string' && /^\p{L}[\p{L}\p{M} '’.-]{0,74}$/u.test(row.country)) names.add(row.country);
  }
  const resorts = new Map();
  const hotels = new Map();
  function add(country, hotel, cities) {
    if (!names.has(country)) return;
    for (const name of cities) {
      const key = country + '/' + cityKey(name);
      if (!resorts.has(key)) resorts.set(key, { label: name, country, resort: name });
    }
    const label = tourHotelName(hotel);
    if (!label || label.length > 120 || /[<>]/.test(label)) return;
    const key = country + '/' + cityKey(label);
    if (!hotels.has(key)) hotels.set(key, { label, hotel:label, country, city:cities[0] || '', match:cityKey(label) });
  }
  for (const offer of rows) add(offer.country, offer.hotel, tourResorts(offer));
  const entries = feed?.mode === 'places' ? feed.hotels || [] : reserveHotels();
  for (const offer of entries) add(offer.country, offer.hotel, tourResorts(offer));
  if (typeof skyTicketHotels !== 'undefined') {
    for (const item of skyTicketHotels) add(item.country, item.name, item.resort ? [item.resort] : []);
  }
  return {
    countries: [...names].sort((a,b) => a.localeCompare(b, 'ru')),
    resorts: [...resorts.values()].sort((a, b) => a.label.localeCompare(b.label, 'ru')),
    hotels: [...hotels.values()].sort((a, b) => a.label.localeCompare(b.label, 'ru')),
  };
}

function matchingPlaces(places, query) {
  if (!query) return [];
  const resorts = places.resorts.filter(place => cityKey(place.label).includes(query))
    .map(place => ({ ...place, group: 'Курорты и города', symbol: 'pin' }));
  if (query.length < 2) return resorts;
  const rank = item => item.match === query ? 0 : item.match.startsWith(query) ? 1 : 2;
  const hotels = places.hotels.filter(item => item.match.includes(query))
    .sort((a,b) => rank(a) - rank(b)).slice(0, 30)
    .map(place => ({ ...place, group: 'Отели', symbol: 'pin' }));
  return resorts.concat(hotels);
}

function addPlaceCaption(button, place) {
  const info = document.createElement('small');
  info.textContent = [place.city, place.country].filter(Boolean).join(' · ');
  button.querySelector('span').append(info);
}

function bookingOptions(mode, places, value) {
  const query = cityKey(value);
  const match = label => cityKey(label).includes(query);
  const common = mode === 'tour' ? ['Пока выбираю'] : services[mode].choices;
  const group = mode === 'air' ? 'Города' : mode === 'visa' ? 'Визы' : '';
  const options = common.filter(match).map(label => ({ label, group, symbol: mode === 'visa' ? 'passport' : 'pin' }));
  for (const country of places.countries) {
    if (match(country)) options.push({ label: country, group: 'Страны', country, symbol: 'globe' });
  }
  if (mode === 'tour') options.push(...matchingPlaces(places, query));
  return options;
}

function buildMessage(mode, s) {
  const lines = ['Здравствуйте, SkyTicket!', services[mode].intro];
  if (mode === 'visa') {
    lines.push(services.visa.choices.includes(s.dest) ? s.dest : 'Страна поездки — ' + s.dest);
    if (s.goal) lines.push('Цель поездки — ' + s.goal);
  } else {
    const destination = s.resort && s.country ? s.resort + ', ' + s.country : s.dest;
    lines.push('Откуда — ' + s.origin, 'Куда — ' + (destination || 'Пока выбираю'));
    if (mode === 'air' && s.country) lines.push('Помогите выбрать город прилёта.');
  }
  if (s.start) {
    const oneWay = mode === 'air' && !s.end;
    lines.push((s.end ? 'Даты — ' : 'Дата — ') + displayRange(s, true) + (oneWay ? ' (в одну сторону)' : ''));
  } else {
    lines.push('Даты пока гибкие.');
  }
  lines.push(party(s));
  if (mode === 'tour' && s.kids && s.ages) lines.push('Возраст детей — ' + s.ages);
  if (mode !== 'visa') lines.push('Подскажите варианты и итоговую стоимость на всех.');
  return lines.join('\n');
}

function initBooking(book) {
  const form = book.querySelector('#request');
  const fields = book.querySelector('#inputs');
  const tabs = book.querySelectorAll('.services button[data-mode]');
  const submit = form.querySelector('.submit');
  const state = {
    tour: { origin: 'Бишкек', adults: 2, kids: 0 },
    air: { origin: 'Бишкек', adults: 1, kids: 0 },
    visa: { adults: 1, kids: 0 },
  };
  let mode = book.dataset.mode;
  state[mode].dest = book.dataset.default || '';
  const recipient = book.dataset.whatsapp || document.querySelector('a.chat')?.pathname.slice(1);

  const dialog = document.createElement('dialog');
  dialog.className = 'sheet';
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  book.append(dialog);
  const find = (selector) => dialog.querySelector(selector);
  dialog.onclick = (event) => {
    if (event.target === dialog) dialog.close();
  };

  function show(title, body) {
    // Markup comes only from templates below. User text is always assigned
    // through .value or .textContent, never interpolated into HTML.
    dialog.innerHTML = `<div class="dialog-body">
      <div class="dialog-head">
        <h2 id="dialog-title"></h2>
        <button class="dismiss" type="button" aria-label="Закрыть">${icon('close')}</button>
      </div>${body}</div>`;
    find('h2').textContent = title;
    find('.dismiss').onclick = () => dialog.close();
    if (!dialog.open) dialog.showModal();
    else find('.dismiss').focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }

  // Reuse the same buttons after each edit to preserve keyboard focus.
  function render() {
    const s = state[mode];
    const meta = services[mode];
    const visa = mode === 'visa';
    const descriptors = [
      visa
        ? ['dest', 'passport', 'Страна или виза', s.dest, meta.dest]
        : ['origin', 'pin', 'Откуда', s.origin, 'Город вылета'],
      visa
        ? ['goal', 'globe', 'Цель поездки', s.goal, 'Выберите цель']
        : ['dest', 'globe', 'Куда', s.resort ? s.resort + ', ' + s.country : s.dest, meta.dest],
      ['dates', 'cal', meta.dates, displayRange(s), visa ? 'Выбрать дату' : 'Выбрать даты'],
      ['guests', 'users', meta.guests, party(s)],
    ];
    if (!fields.childElementCount) {
      fields.innerHTML = descriptors
        .map(
          () => `<button type="button" class="field" aria-haspopup="dialog">
        ${icon('pin')}<span><small></small><strong></strong></span></button>`,
        )
        .join('');
    }
    descriptors.forEach(([key, symbol, title, value, placeholder], index) => {
      const button = fields.children[index];
      button.disabled = false;
      button.dataset.key = key;
      const place = key === 'dest' ? s.country || value : key === 'origin' ? value : '';
      setPlaceIcon(button, place, symbol);
      button.querySelector('small').textContent = title;
      const label = button.querySelector('strong');
      label.textContent = value || placeholder;
      label.classList.toggle('placeholder', !value);
      button.onclick = () => edit(key);
    });
    submit.disabled = false;
    const browseTours = mode === 'tour';
    submit.querySelector('span').textContent = browseTours ? 'Найти туры' : meta.action;
    submit.classList.toggle('whatsapp', !browseTours);
    submit.querySelector('use').setAttribute('href', browseTours ? '#i-search' : '#i-whatsapp');
    book.querySelector('#how').textContent = browseTours
      ? 'Выберите страну или найдите курорт и отель по названию.'
      : 'Проверьте заявку перед отправкой в WhatsApp.';
    tabs.forEach((tab) => tab.setAttribute('aria-pressed', String(tab.dataset.mode === mode)));
    const options = book.querySelector('[data-tour-options]');
    if (options) options.hidden = mode !== 'tour';
    if (mode === 'tour' && typeof window !== 'undefined') {
      window.currentTrip = () => ({ ...state.tour });
      window.refreshStayLinks?.();
      window.refreshPlannerLinks?.();
    }
  }

  function commit(changes) {
    Object.assign(state[mode], changes);
    render();
    dialog.close();
  }

  let places;
  let loadingPlaces;
  function edit(key, next = false) {
    if (key === 'dates') return calendar(mode, state[mode], show, find, commit);
    if (key === 'guests') return editGuests();
    const s = state[mode];
    const origin = key === 'origin';
    const goal = key === 'goal';
    const destination = key === 'dest';
    const visa = mode === 'visa';
    const title = origin ? 'Откуда летим?' : goal ? 'Цель поездки' : visa ? 'Куда едете?' : 'Куда летим?';
    const placeholder = origin ? 'Город вылета' : visa ? 'Страна или виза' : services[mode].dest;
    const formMarkup = goal ? '' : `<form class="entry" novalidate>
      <input type="search" maxlength="${mode === 'tour' ? (origin ? 50 : 120) : 70}" required aria-label="${placeholder}" placeholder="${placeholder}"
        aria-describedby="place-error" autocomplete="off" autocapitalize="words">
      <button class="btn" type="submit">Выбрать</button></form>`;
    show(title, formMarkup +
      '<p class="entry-error" id="place-error" role="alert"></p>' +
      '<div class="choices booking-places"></div><p class="booking-hint" role="status"></p>');

    const input = find('.entry input');
    const error = find('#place-error');
    const list = find('.choices');
    if (destination) list.classList.add('destination-list');
    const hint = find('.booking-hint');
    let directory = destination && (places || bookingPlaces());
    let options, offline = false, query = '';
    function choose(option) {
      const value = clean(option.label);
      if (input) {
        const opposite = origin ? s.dest : s.origin;
        if (!/\p{L}/u.test(value) || /[<>]/.test(value) || (mode === 'tour' && origin && !validDepartureCity(value))) {
          error.textContent = origin ? 'Введите город вылета.' : 'Введите название направления.';
        } else if (opposite && cityKey(value) === cityKey(opposite)) {
          error.textContent = 'Укажите разные города вылета и прилёта.';
        } else {
          error.textContent = '';
        }
        if (error.textContent) {
          input.setAttribute('aria-invalid', 'true');
          input.focus();
          return;
        }
      }
      commit(destination ? { dest: value, country: option.country || '', resort: option.resort || '',
        q: option.hotel || '', exactHotel: !!option.hotel } : { [key]: value });
      if (next) form.requestSubmit();
    }

    function draw() {
      const current = list.contains(document.activeElement) && document.activeElement.textContent;
      const scroll = list.scrollTop;
      const items = origin ? departureCities : ['Туризм', 'В гости', 'Деловая поездка', 'Другая цель'];
      options = destination ? bookingOptions(mode, directory, query) : items
        .filter(name => cityKey(name).includes(cityKey(query)))
        .map(label => ({ label, symbol: goal ? 'globe' : 'pin' }));
      list.replaceChildren();
      let lastGroup, previous;
      for (const option of options) {
        if (option.group && option.group !== lastGroup) {
          const heading = document.createElement('h3');
          heading.textContent = option.group === 'Страны' && !query ? 'Страны · ' + directory.countries.length : option.group;
          list.append(heading);
          lastGroup = option.group;
        }
        const button = document.createElement('button');
        button.type = 'button';
        const selected = option.label === s[key] && (!destination || !s.country || option.country === s.country);
        button.setAttribute('aria-pressed', String(selected));
        const flag = goal ? '' : countryFlag(option.country || option.label);
        button.innerHTML = (flag || icon(option.symbol)) + '<span></span>' + (selected ? icon('check') : '');
        button.querySelector('span').textContent = option.label;
        if (option.resort || option.hotel) addPlaceCaption(button, option);
        button.onclick = () => choose(option);
        if (current && button.textContent === current) previous = button;
        list.append(button);
      }
      list.scrollTop = scroll;
      previous?.focus({ preventScroll: true });
      hint.textContent = !options.length ? 'Совпадений нет. Можно ввести название вручную.' :
        offline && mode === 'tour' ? 'Каталог временно недоступен. Можно ввести название вручную.' :
        options.filter(option => option.hotel).length === 30 ? 'Уточните название, чтобы сузить список отелей.' : '';
    }
    draw();
    list.onkeydown = event => {
      const buttons = [...list.querySelectorAll('button')];
      const index = buttons.indexOf(event.target);
      const target = { ArrowDown: buttons[index + 1], ArrowUp: buttons[index - 1] || input,
        Home: buttons[0], End: buttons.at(-1) }[event.key];
      if (target) {
        event.preventDefault();
        target.focus();
      }
    };
    if (input) {
      input.value = s[key] || '';
      input.onfocus = () => input.select();
      input.oninput = () => {
        error.textContent = '';
        input.removeAttribute('aria-invalid');
        query = input.value;
        list.scrollTop = 0;
        draw();
      };
      input.onkeydown = event => {
        if (event.key === 'ArrowDown' && list.querySelector('button')) {
          event.preventDefault();
          list.querySelector('button').focus();
        }
      };
      if (matchMedia('(pointer: fine)').matches) {
        input.focus();
      }
      find('.entry').onsubmit = event => {
        event.preventDefault();
        if (/[<>]/.test(input.value)) return choose({ label: input.value });
        const term = cityKey(input.value);
        const exact = options.filter(o => term && cityKey(o.label) === term);
        if (destination && s.dest === input.value && (s.resort || s.exactHotel))
          return choose({ label: s.dest, country: s.country, resort: s.resort, hotel: s.q });
        if (exact.length > 1) {
          error.textContent = 'Выберите нужный вариант из списка.';
          list.querySelector('button')?.focus();
          return;
        }
        const prefix = destination && term.length >= 2 && options.length === 1 &&
          cityKey(options[0].label).startsWith(term) ? options[0] : null;
        choose(exact[0] || prefix || { label: input.value });
      };
    }
    if (destination && !places) {
      loadingPlaces ??= loadTourFeed('places').then(bookingPlaces).then(data => { places = data; })
        .catch(() => { loadingPlaces = undefined; });
      loadingPlaces.then(() => {
        if (!dialog.open || !list.isConnected) return;
        if (places) directory = places;
        else offline = true;
        draw();
      });
    }
  }

  function editGuests() {
    const s = state[mode];
    const draft = { adults: s.adults, kids: s.kids };
    const labels = [
      ['adults', 'Взрослые', 1],
      ['kids', 'Дети', 0],
    ];
    show(
      services[mode].guests,
      labels
        .map(
          ([, label]) => `
      <div class="counter"><span>${label}</span><div>
        <button aria-label="Уменьшить — ${label}">${icon('minus')}</button>
        <b aria-live="polite"></b>
        <button aria-label="Увеличить — ${label}">${icon('plus')}</button>
      </div></div>`,
        )
        .join('') + (mode === 'tour' ? '<div data-party-limit>' + tourPartyHint +
          '</div><fieldset data-child-ages hidden></fieldset>' : '') +
          '<button class="btn done">Готово</button>',
    );
    const box = find('[data-child-ages]');
    const ages = box && childAgeFields(box, s.kids, s.ages, () => find('.done').click());
    dialog.querySelectorAll('.counter').forEach((counter, i) => {
      const [key, , min] = labels[i];
      const [minus, plus] = counter.querySelectorAll('button');
      const max = mode === 'tour' ? tourPartyLimits[key] : 99;
      function change(amount) {
        draft[key] = Math.max(min, Math.min(max, draft[key] + amount));
        minus.disabled = draft[key] === min;
        plus.disabled = draft[key] === max;
        counter.querySelector('b').textContent = draft[key];
        if (ages && key === 'kids') ages.resize(draft.kids);
      }
      minus.onclick = () => change(-1);
      plus.onclick = () => change(1);
      change(0);
    });
    find('.done').onclick = () => {
      if (ages) {
        draft.ages = ages.read();
        if (draft.ages === null) return;
      }
      commit(draft);
    };
  }

  function review() {
    const s = state[mode];
    const original = buildMessage(mode, s);
    const budgetField =
      mode === 'visa'
        ? ''
        : `<label>Бюджет на всех, если известен
      <input class="msg" name="budget" maxlength="60" placeholder="Например, 150 000 сом" autocomplete="off">
    </label>`;
    show(
      'Заявка в WhatsApp',
      `<p class="hint" id="wa-hint">Проверьте текст. ${services[mode].hint}</p>
      <textarea class="msg" aria-label="Текст сообщения" aria-describedby="wa-hint" rows="7" maxlength="1200"></textarea>
      ${budgetField}
      <p class="entry-error" role="alert"></p>
      <a class="btn done whatsapp" target="_blank" rel="noopener noreferrer">${icon('whatsapp')}Открыть WhatsApp</a>`,
    );
    const body = find('textarea');
    const budget = find('[name="budget"]');
    const link = find('.done');
    const error = find('.entry-error');

    // Keep edits in this page only. Never reuse an old route for new parameters.
    body.value = s.original === original ? s.draft : original;
    if (budget) budget.value = s.budget || '';
    function sync() {
      s.original = original;
      s.draft = body.value;
      s.budget = clean(budget?.value || '');
      const message = body.value.trim();
      let warning = '';
      if (!/^\d{8,15}$/.test(recipient))
        warning = 'Не удалось определить номер. Свяжитесь с нами через раздел «Контакты».';
      else if (!message) warning = 'Введите текст сообщения.';
      error.textContent = warning;
      body.setAttribute('aria-invalid', String(!message));
      link.setAttribute('aria-disabled', String(Boolean(warning)));
      if (warning) {
        link.removeAttribute('href');
        return;
      }
      const text = message + (s.budget ? '\nБюджет на всех — ' + s.budget : '');
      const url = new URL('https://wa.me/' + recipient);
      url.searchParams.set('text', text);
      link.href = url.href.replaceAll('+', '%20');
    }
    body.oninput = sync;
    if (budget) budget.oninput = sync;
    if (mode === 'tour' && typeof window !== 'undefined' && window.stayURL) {
      const browse = document.createElement('a');
      browse.className = 'link stay-choose';
      browse.textContent = 'Сначала посмотреть отели';
      browse.href = window.stayURL('/oteli/', true);
      find('.dialog-body').append(browse);
    }
    sync();
  }

  tabs.forEach((tab) => {
    tab.onclick = () => {
      mode = tab.dataset.mode;
      render();
    };
  });
  document.querySelectorAll('.route[data-city]').forEach((button) => {
    button.onclick = () => {
      mode = 'air';
      state.air.origin = 'Бишкек';
      state.air.dest = button.dataset.city;
      state.air.country = '';
      render();
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      book.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
      fields.querySelector('[data-key="dates"]').focus({ preventScroll: true });
    };
  });
  book.querySelector('[data-direct]').onclick = () => review();
  form.onsubmit = (event) => {
    event.preventDefault();
    const s = state[mode];
    if (mode === 'tour' && window.plannerLink) {
      if (!tourPartyAllowed(s)) return edit('guests');
      if (s.start && s.start < firstTourDay()) return edit('dates');
      rememberTourAges(s);
      location.assign(window.plannerLink(s));
      return;
    }
    if (!s.dest || (s.origin && cityKey(s.origin) === cityKey(s.dest))) return edit('dest', true);
    if (s.start && s.start < today()) return edit('dates');
    review();
  };
  render();
}

function calendar(mode, saved, show, find, commit) {
  // In the catalogue the two dates delimit possible departures, not a stay.
  const departure = mode === 'departure';
  const stay = mode === 'stay';
  const visa = mode === 'visa';
  const air = mode === 'air';
  const tour = mode === 'tour' || departure;
  const currentDay = today();
  const firstDay = tour ? firstTourDay() : currentDay;
  const expired = saved.start && saved.start < firstDay;
  let start = expired ? null : saved.start;
  let end = expired ? null : saved.end;
  let cursor = end || start || firstDay;
  let month = cursor.slice(0, 7);
  const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

  show(
    departure ? 'Даты вылета' : stay ? 'Даты проживания' : services[mode].dates,
    `<p class="hint" aria-live="polite"></p>
    <div class="month">
      <button type="button" aria-label="Предыдущий месяц">${icon('left')}</button>
      <b aria-live="polite"></b>
      <button type="button" aria-label="Следующий месяц">${icon('right')}</button>
    </div>
    <div class="days" role="group" aria-label="Календарь"></div>
    <div class="actions"><button type="button" class="clear"${departure ? ' data-flex' : ''}>${departure ? 'Даты гибкие' : 'Сбросить'}</button><button type="button" class="done btn">Готово</button></div>`,
  );
  const previous = find('.month button:first-child');
  const next = find('.month button:last-child');
  const grid = find('.days');
  const done = find('.done');
  const hint = find('.hint');

  function select(day) {
    cursor = day;
    if (visa || !start || end || day < start || (!air && day === start)) {
      start = day;
      end = null;
    } else {
      end = day;
    }
    draw(true);
  }
  function draw(focus = false) {
    const first = new Date(month + '-01');
    const offset = (first.getUTCDay() + 6) % 7;
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    find('.month b').textContent = monthName.format(first);
    previous.disabled = month <= firstDay.slice(0, 7);
    if (departure) {
      hint.textContent = !start ? 'Выберите один день или период для вылета.' :
        end ? displayRange({ start, end }, true) : displayDate(start, true) + ' · Можно выбрать конец периода.';
    } else if (!start) {
      hint.textContent = visa ? 'Когда планируете поездку?' : stay ? 'Выберите дату заезда.' : 'Выберите дату вылета.';
      if (expired) hint.textContent = 'Прежняя дата уже прошла. ' + hint.textContent;
    } else {
      hint.textContent = displayRange({ start, end }, true);
      if (!visa && !end)
        hint.textContent += air
          ? ' · Выберите дату возвращения или нажмите «В одну сторону».'
          : stay ? ' · Выберите дату выезда.' : ' · Выберите дату возвращения.';
    }
    grid.innerHTML =
      days.map((name) => `<span aria-hidden="true">${name}</span>`).join('') +
      '<span aria-hidden="true"></span>'.repeat(offset);
    let active;
    for (let n = 1; n <= last.getUTCDate(); n++) {
      const day = month + '-' + String(n).padStart(2, '0');
      const button = document.createElement('button');
      const selected = day === start || day === end;
      button.type = 'button';
      button.textContent = n;
      button.disabled = day < firstDay;
      button.setAttribute('aria-label', displayDate(day, true));
      button.setAttribute('aria-pressed', String(selected));
      if (day === currentDay) button.setAttribute('aria-current', 'date');
      if (selected) button.className = 'selected';
      else if (end && day > start && day < end) button.className = 'range';
      button.tabIndex = day === cursor ? 0 : -1;
      if (day === cursor) active = button;
      button.onclick = () => select(day);
      grid.append(button);
    }
    done.textContent = air && start && !end ? 'В одну сторону' : 'Готово';
    done.disabled = Boolean((mode === 'tour' || stay) && start && !end);
    if (focus) active?.focus({ preventScroll: true });
  }
  function moveMonth(delta, focus = false) {
    const current = new Date(cursor);
    const year = current.getUTCFullYear();
    const target = current.getUTCMonth() + delta;
    const limit = new Date(Date.UTC(year, target + 1, 0)).getUTCDate();
    const date = iso(new Date(Date.UTC(year, target, Math.min(current.getUTCDate(), limit))));
    cursor = date < firstDay ? firstDay : date;
    month = cursor.slice(0, 7);
    draw(focus);
  }

  grid.onkeydown = (event) => {
    const { key } = event;
    if (key === 'PageUp' || key === 'PageDown') {
      event.preventDefault();
      return moveMonth(key === 'PageUp' ? -1 : 1, true);
    }
    const day = new Date(cursor);
    const weekday = (day.getUTCDay() + 6) % 7;
    const delta = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowDown: 7,
      ArrowUp: -7,
      Home: -weekday,
      End: 6 - weekday,
    }[key];
    if (typeof delta !== 'number') return;
    event.preventDefault();
    day.setUTCDate(day.getUTCDate() + delta);
    cursor = iso(day) < firstDay ? firstDay : iso(day);
    month = cursor.slice(0, 7);
    draw(true);
  };
  previous.onclick = () => moveMonth(-1);
  next.onclick = () => moveMonth(1);
  find('.clear').onclick = () => {
    if (departure) return commit({ start: null, end: null });
    start = end = null;
    cursor = firstDay;
    month = cursor.slice(0, 7);
    draw();
  };
  done.onclick = () => {
    if (start && start < (tour ? firstTourDay() : today())) {
      hint.textContent = tour ? 'Выберите вылет начиная с завтрашнего дня.' : 'Дата уже прошла. Выберите другую дату.';
      return;
    }
    commit({ start, end });
  };
  draw();
  return function setRange(from, to) {
    start = from;
    end = to;
    cursor = start;
    month = start.slice(0, 7);
    draw();
  };
}

init();
