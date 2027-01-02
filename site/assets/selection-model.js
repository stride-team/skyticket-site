// A shared link is a list of references with display fallbacks, never a quote.
const tourSelectionModel = (() => {
  'use strict';
  const limit = 8;
  const prefix = '#v1.';
  const maxLength = 4096;
  const utf8 = new TextEncoder();
  const validId = (id) => typeof id === 'string' && /^(?:tourvisor-[a-f0-9]{24}|quote-[1-9]\d{0,18})$/.test(id);
  const isQuote = item => item.id.startsWith('quote-');
  const isManual = item => /^manual-[a-f0-9]{24}$/.test(item?.id);
  // The same reference hotel may be discussed for different parties.
  const key = ({ id, group }) => group ? [id, group.origin, group.adults, group.kids].join('|') : id;
  const validDay = (day) => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && iso(new Date(day)) === day;

  function label(value, maxBytes) {
    if (typeof value !== 'string' || value.length > maxBytes) return '';
    const text = clean(value);
    if (/[<>\u0000-\u001f\u007f]|:\/\//u.test(text)) return '';
    return utf8.encode(JSON.stringify(text)).length <= maxBytes ? text : '';
  }

  function snapshot(raw) {
    if (!validId(raw?.id) || !validDay(raw.departureDate) ||
        !Number.isInteger(raw.nights) || raw.nights < 1 || raw.nights > 365) return null;
    const hotel = label(raw.hotel, 144);
    const country = label(raw.country, 48);
    if (!hotel || !country) return null;
    const item = {
      id: raw.id,
      hotel,
      country,
      destination: label(raw.destination, 80),
      hotelStars: tourvisorHotelStars(raw),
      departureDate: raw.departureDate,
      nights: raw.nights,
      image: isQuote(raw) ? '' : tourvisorPhoto(raw.image),
    };
    if (raw.group !== undefined) {
      const { adults, kids, origin } = raw.group || {};
      if (!Number.isInteger(adults) || adults < 1 || adults > 99 ||
          !Number.isInteger(kids) || kids < 0 || kids > 99 ||
          typeof origin !== 'string' || origin !== clean(origin) || !validDepartureCity(origin)) return null;
      if (adults !== 2 || kids || origin !== 'Бишкек') item.group = { adults, kids, origin };
    }
    return item;
  }

  function base64(bytes) {
    return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  }
  function bytes(value) {
    if (typeof value !== 'string' || !/^[\w-]+$/.test(value)) throw new Error('Invalid encoding');
    const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/'));
    const result = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    if (base64(result) !== value) throw new Error('Invalid encoding');
    return result;
  }

  // Legacy keys pack a 12-byte feed ID and optional 32-byte photo hash.
  // A quote uses a distinct 20-character key so its full decimal ID survives.
  // Keep binary keys separate from the UTF-8 labels to avoid encoding them twice.
  // v1 keeps catalogue references. v2 adds explicit operator offers.
  // Neither format includes any customer details, quote job or child's age.
  function encode(items) {
    if (!Array.isArray(items) || !items.length || items.length > limit) return '';
    if (items.some(isManual)) {
      const safe = selectionItems(items);
      if (!safe.length) return '';
      const rows = safe.map(item => {
        const {id,hotel,country,destination,hotelStars,departureDate,nights,group} = item;
        return [id,hotel,country,destination,hotelStars,departureDate,nights,
          group ? [group.origin,group.adults,group.kids] : null,
          ...(!isManual(item) ? [] : [item.transitNights || 0,item.room || '',item.placement || '',
            item.meal || '',item.price,item.currency]),
          hotelImageURLs(item).slice(0,12).map(packPhoto)];
      });
      const body = utf8.encode(JSON.stringify(rows));
      return body.length <= 48000 ? '#v2.' + base64(body) : '';
    }
    const keys = [];
    const rows = [];
    const seen = new Set();
    for (const raw of items) {
      const item = snapshot(raw);
      if (!item) return '';
      if (seen.has(key(item))) continue;
      seen.add(key(item));
      if (isQuote(item)) {
        keys.push('q' + item.id.slice(6).padStart(19, '0'));
      } else {
        const hex = item.id.slice('tourvisor-'.length) + item.image.slice(-68, -4);
        keys.push(base64(hex.match(/../g).map((pair) => parseInt(pair, 16))));
      }
      const row = [item.hotel, item.country, item.destination, item.hotelStars, item.departureDate, item.nights];
      if (item.group) row.push(item.group.adults, item.group.kids, item.group.origin);
      rows.push(row);
    }
    const pack = () => prefix + keys.join('.') + '.' + base64(utf8.encode(JSON.stringify(rows)));
    let hash = pack();
    // Fallback photos and resort names can be recovered from the provider.
    // Never truncate a party, a travel date or an ID to fit the link.
    if (hash.length > maxLength) {
      keys.forEach((value, i) => { if (value.length === 59) keys[i] = value.slice(0, 16); });
      for (const row of rows) row[2] = '';
      hash = pack();
    }
    return hash.length <= maxLength ? hash : '';
  }

  const staticPhotos = 'https://static.tourvisor.ru/hotel_pics/';
  function packPhoto(url) {
    if (url.startsWith(staticPhotos)) return 't' + url.slice(staticPhotos.length);
    return 'f' + base64(url.slice(-68,-4).match(/../g).map(pair => parseInt(pair,16)));
  }
  function unpackPhoto(value) {
    if (typeof value !== 'string' || value.length > 300) throw Error('Invalid photo');
    if (value[0] === 't') return staticPhotos + value.slice(1);
    const digest = bytes(value.slice(1));
    if (value[0] !== 'f' || digest.length !== 32) throw Error('Invalid photo');
    return tourFeedOrigin() + '/data/tourvisor-images/' +
      Array.from(digest, n => n.toString(16).padStart(2,'0')).join('') + '.jpg';
  }
  function decode(hash) {
    if (typeof hash === 'string' && hash.startsWith('#v2.') && hash.length <= 65540) {
      try {
        const rows = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes(hash.slice(4))));
        if (!Array.isArray(rows) || rows.length > limit || !rows.some(row => isManual({id:row[0]}))) return [];
        return selectionItems(rows.map(row => {
          const [id,hotel,country,destination,hotelStars,departureDate,nights,party] = row;
          const manual = isManual({id});
          if (!Array.isArray(row) || row.length !== (manual ? 15 : 9)) throw Error('Invalid tour');
          const photos = row.at(-1);
          if (!Array.isArray(photos) || photos.length > 12) throw Error('Invalid gallery');
          const item = {id,hotel,country,destination,hotelStars,departureDate,nights,images:photos.map(unpackPhoto)};
          if (party !== null) {
            if (!Array.isArray(party) || party.length !== 3) throw Error('Invalid party');
            item.group = {origin:party[0],adults:party[1],kids:party[2]};
          }
          if (manual) Object.assign(item,{transitNights:row[8],room:row[9],placement:row[10],
            meal:row[11],price:row[12],currency:row[13]});
          return item;
        }));
      } catch { return []; }
    }
    if (typeof hash !== 'string' || !hash.startsWith(prefix) || hash.length > maxLength) return [];
    try {
      const keys = hash.slice(prefix.length).split('.');
      const body = keys.pop();
      if (!keys.length || keys.length > limit) return [];
      const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes(body));
      const rows = JSON.parse(json);
      if (!Array.isArray(rows) || rows.length !== keys.length) return [];
      const unique = new Map();
      for (const [index, row] of rows.entries()) {
        if (!Array.isArray(row) || (row.length !== 6 && row.length !== 9)) return [];
        const [hotel, country, destination, hotelStars, departureDate, nights, adults, kids, origin] = row;
        const group = row.length === 9 ? { adults, kids, origin } : undefined;
        if (!Number.isInteger(hotelStars) || hotelStars < 0 || hotelStars > 5 || typeof destination !== 'string') return [];
        let id, image = '';
        if (/^q\d{19}$/.test(keys[index])) {
          id = 'quote-' + keys[index].slice(1).replace(/^0+/, '');
        } else {
          const packed = bytes(keys[index]);
          if (packed.length !== 12 && packed.length !== 44) return [];
          const hex = Array.from(packed, (byte) => byte.toString(16).padStart(2, '0')).join('');
          id = 'tourvisor-' + hex.slice(0, 24);
          if (packed.length === 44) image = tourFeedOrigin() + '/data/tourvisor-images/' + hex.slice(24) + '.jpg';
        }
        const item = snapshot({ id, hotel, country, destination, hotelStars, departureDate, nights, image, group });
        if (!item || item.hotel !== hotel || item.country !== country || item.destination !== destination) return [];
        if (!unique.has(key(item))) unique.set(key(item), item);
      }
      return [...unique.values()];
    } catch {
      return [];
    }
  }

  function resolve(items, feed, quotes = new Map()) {
    const first = today();
    const now = Date.now();
    const online = Array.isArray(feed?.offers);
    const offers = new Map();
    const pending = new Map();
    if (online) {
      const wanted = new Set(items.map((item) => item.id));
      for (const offer of feed.offers) if (wanted.has(offer?.id)) offers.set(offer.id, offer);
      if (Array.isArray(feed.pendingOffers)) {
        for (const offer of feed.pendingOffers) if (wanted.has(offer?.id)) pending.set(offer.id, offer);
      }
    }
    return items.map((item) => {
      const unavailable = (status) => ({ item, offer: null, status });
      if (item.departureDate <= first) return unavailable('past');
      if (isManual(item)) return {item, offer:item, status:'manual'};
      if (isQuote(item)) {
        if (!quotes.has(key(item))) return unavailable('checking');
        const offer = quotes.get(key(item));
        if (!offer || offer.id !== item.id || offer.priceBasis !== 'party' ||
            offer.departureDate !== item.departureDate || offer.nights !== item.nights ||
            !(Date.parse(offer.expiresAt) > now) || !snapshot(offer)) return unavailable('pending');
        if (offer.price == null) return { item, offer, status: 'pending' };
        if (!Number.isFinite(offer.price) || offer.price <= 0) return unavailable('pending');
        return { item, offer, status: 'live' };
      }
      if (!online) return unavailable(item.group ? 'pending' : 'offline');
      const held = pending.has(item.id);
      const offer = held ? pending.get(item.id) : offers.get(item.id);
      if (!offer || offer.departureDate !== item.departureDate || !snapshot(offer) ||
          offer.sourceId !== 'tourvisor:' + offer.country || offer.currency !== 'KGS' ||
          !['destination', 'room', 'meal'].every((field) => offer[field] == null || typeof offer[field] === 'string') ||
          typeof offer.observedAt !== 'string' || typeof offer.expiresAt !== 'string' ||
          offer.priceBasis !== 'two_adults' || !(Date.parse(offer.observedAt) <= now) ||
          !(Date.parse(offer.expiresAt) > now)) return unavailable('missing');
      if (held || item.group) return { item, offer: offer.price == null ? offer : { ...offer, price: null }, status: 'pending' };
      if (!Number.isFinite(offer.price) || offer.price <= 0) return unavailable('missing');
      return { item, offer, status: 'live' };
    });
  }

  // The provider's total includes nights spent travelling.
  function nightLabel({ nights, transitNights }) {
    if (!Number.isInteger(nights) || nights < 1) return '';
    const split = Number.isInteger(transitNights) && transitNights > 0 && transitNights < nights;
    const count = split ? (nights - transitNights) + '+' + transitNights : nights;
    return count + ' ' + ({ one: 'ночь', few: 'ночи', many: 'ночей' })[plural.select(nights)];
  }

  const line = value => typeof value === 'string' ? clean(value) : '';
  const mealCodes = new Map([
    ['Без питания', 'RO'], ['Завтраки', 'BB'], ['Завтрак и ужин', 'HB'],
    ['Трёхразовое питание', 'FB'], ['Всё включено', 'AI'], ['Ультра всё включено', 'UAI'],
  ]);
  function mealLabel(data) {
    const meal = line(data.meal) || line(data.mealPlan);
    if (!meal) return '';
    if (/^(?:ro|ob|bb|hb|fb|ai|uai)$/i.test(meal)) return meal.toUpperCase();
    // Do not shorten variants such as FB+, Soft AI or a plan with treatment.
    return mealCodes.get(tourvisorMealName({ meal })) || meal;
  }

  const amount = new Intl.NumberFormat('ru-RU', { useGrouping: true, maximumFractionDigits: 2 });
  function message(rows, url, emoji = true) {
    const first = today();
    const now = Date.now();
    const icon = symbol => emoji ? symbol + ' ' : '';
    const blocks = rows.map(({ item, offer, status }) => {
      const data = { ...item, ...offer };
      const origin = line(item.group?.origin) || 'Бишкек';
      const country = line(data.country);
      const destination = line(offer?.resort) || line(data.destination);
      const place = [country, ...tourResorts({ country, destination })].filter(Boolean).join(', ');
      const day = validDay(data.departureDate) ? data.departureDate : '';
      const date = day && day.slice(8) + '.' + day.slice(5, 7);
      const nights = nightLabel(data);
      const hotel = line(data.hotel);
      const stars = hotel && tourvisorHotelStars(data);
      const name = stars && !/\s[1-5]\s*[*★]\s*\([^)]*\)$/u.test(hotel)
        ? tourHotelName(hotel) + ' ' + stars + '*' : hotel;
      const room = line(data.room);
      const placement = line(data.placement);
      const accommodation = placement && !room.toLowerCase().endsWith('/ ' + placement.toLowerCase())
        ? [room, placement].filter(Boolean).join(' / ') : room;
      const meal = mealLabel(data);
      const past = status === 'past' || (day && day <= first);
      const verified = status === 'live' && Date.parse(offer?.expiresAt) > now && offer.currency === 'KGS';
      const manual = status === 'manual' && ['KGS', 'USD'].includes(offer?.currency);
      const priced = (verified || manual) && Number.isFinite(offer.price) && offer.price > 0;
      const price = past ? 'Дата вылета прошла' :
        priced ? amount.format(offer.price) + ' ' + offer.currency : 'Цена по запросу';
      return [
        place && icon('✈️') + origin + ' → ' + place,
        [date && icon('📅') + date, nights && icon('🌙') + nights].filter(Boolean).join(' на '),
        name && icon('🌴') + name,
        accommodation && icon('🛌') + accommodation,
        meal && icon('🍽️') + meal,
        icon('🔥') + price,
      ].filter(Boolean).join('\n');
    });
    if (blocks.length && url) blocks.push('Подробнее здесь: ' + url);
    return blocks.join('\n\n');
  }

  // Project only public fields. A manager's price never becomes a live quote.
  function selectionItem(raw) {
    if (!raw || typeof raw.id !== 'string') return null;
    const manual = isManual(raw);
    const text = (value, size) => {
      if (typeof value !== 'string' || value.length > size || /[<>\u0000-\u001f\u007f]|:\/\//u.test(value)) return '';
      return clean(value);
    };
    let item;
    if (!manual) {
      item = snapshot(raw);
      if (!item) return null;
    } else {
      const { id, departureDate, nights, price, currency, group } = raw;
      const hotel = text(raw.hotel, 144), country = text(raw.country, 48);
      if (!hotel || !country || !validDay(departureDate) || !Number.isInteger(nights) ||
          nights < 1 || nights > 365 || !['USD','KGS'].includes(currency) ||
          !Number.isSafeInteger(price) || price < 1 || price > 100000000 ||
          !Number.isInteger(group?.adults) || group.adults < 1 || group.adults > 6 ||
          !Number.isInteger(group?.kids) || group.kids < 0 || group.kids > 3 ||
          !['Бишкек','Алматы','Ташкент'].includes(group.origin)) return null;
      const hotelStars = Number.isInteger(raw.hotelStars) && raw.hotelStars >= 1 && raw.hotelStars <= 5 ? raw.hotelStars : 0;
      item = {id, hotel, country, destination:text(raw.destination,150), hotelStars, departureDate, nights, price, currency,
        group:{origin:group.origin, adults:group.adults, kids:group.kids}};
    }
    const photos = hotelImageURLs(raw).slice(0,12);
    item.image = photos[0] || '';
    if (photos.length > 1) item.images = photos.slice(1);
    for (const [field,size] of [['room',180],['placement',100],['meal',100]]) {
      const value = text(raw[field],size);
      if (value) item[field] = value;
    }
    if (Number.isInteger(raw.transitNights) && raw.transitNights > 0 && raw.transitNights < item.nights)
      item.transitNights = raw.transitNights;
    return item;
  }
  function selectionItems(rows) {
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > limit) return [];
    const safe = rows.map(selectionItem);
    return safe.every(Boolean) && new Set(safe.map(key)).size === safe.length &&
      utf8.encode(JSON.stringify(safe)).length <= 48000 ? safe : [];
  }

  return { limit, isQuote, isManual, key, snapshot, encode, decode, resolve, nightLabel, message, selectionItems };
})();
