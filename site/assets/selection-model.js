// A shared link is a list of references with display fallbacks, never a quote.
const tourSelectionModel = (() => {
  'use strict';
  const limit = 8;
  const prefix = '#v1.';
  const maxLength = 4096;
  const utf8 = new TextEncoder();
  const validId = (id) => typeof id === 'string' && /^(?:tourvisor-[a-f0-9]{24}|quote-[1-9]\d{0,18})$/.test(id);
  const isQuote = item => item.id.startsWith('quote-');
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
  // No URL, price, operator notes or customer information travels in this list.
  function encode(items) {
    if (!Array.isArray(items) || !items.length || items.length > limit) return '';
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

  function decode(hash) {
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

  return { limit, isQuote, key, snapshot, encode, decode, resolve };
})();
