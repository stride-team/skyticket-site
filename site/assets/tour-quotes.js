// A party quote is a provider-calculated total for the exact query.
// Never use the two-adult feed as a source for this price.
function tourQuotePhoto(value) {
  return typeof value === 'string' && value.length <= 300 && !/\/reg-/i.test(value) &&
    /^https:\/\/static\.tourvisor\.ru\/hotel_pics\/(?!reg-)[a-z0-9_/-]+\.(?:jpg|jpeg|webp|png)$/i.test(value) ? value : '';
}

const tourQuotes = (() => {
  const api = '/api/tour-prices';
  const numericId = /^[1-9]\d{0,18}$/;
  const text = value => typeof value === 'string' ? clean(value) : '';
  const condition = value => /^(?:н\s*\/\s*д|нет данных|неизвестно|не указано|n\/?a|unknown|[-–—])$/iu.test(text(value)) ? '' : text(value);
  const ageList = group => {
    if (!group.kids) return [];
    const raw = text(group.ages);
    if (!/^\d{1,2}(?:(?:\s*(?:,|;|и)\s*|\s+)\d{1,2})*(?:\s*(?:лет|года?|г\.?))?$/iu.test(raw)) return null;
    const ages = raw.match(/\d+/g).map(Number);
    return ages.length === group.kids && ages.every(age => age <= 15) ? ages : null;
  };

  function criteria(group, plan, country, missingFare = false) {
    const ages = ageList(group);
    if (group.standard && (!country || !missingFare)) return {};
    if (group.adults > 6 || group.kids > 3 || !['Бишкек', 'Алматы', 'Ташкент'].includes(group.origin)) {
      return { reason: 'Для этого состава или города вылета цену и размещение проверит менеджер.' };
    }
    if (!ages) return { reason: 'Для расчёта укажите возраст каждого ребёнка до 16 лет на дату вылета.', action: 'guests' };
    const query = { adults: group.adults, ages, departureCity: group.origin };
    if (plan.from) {
      if (plan.to <= today() || plan.from < today() || Date.parse(plan.to) - Date.parse(plan.from) > 20 * 86400000)
        return { reason: 'Для расчёта выберите будущие даты вылета в пределах 21 дня.', action: 'dates' };
      query.dateFrom = plan.from;
      query.dateTo = plan.to;
    }
    if (plan.min !== 1 || plan.max !== 365) {
      if (plan.min > 28 || (plan.max !== 365 && (plan.max > 28 || plan.max - plan.min > 10)))
        return { reason: 'Онлайн можно выбрать от 1 до 28 ночей с разницей до 10 ночей.', action: 'nights' };
      query.nightsMin = plan.min;
      if (plan.max !== 365) query.nightsMax = plan.max;
    }
    return { queries: (country ? [country] : ['ОАЭ', 'Египет']).map(name =>
      ({ ...query, country: name, ...(!country && { explore: true }) })) };
  }

  function normalize(raw, country, expiresAt, id, detail = false) {
    const hotel = text(raw?.title);
    if (raw?.expiresAt != null) {
      const rowExpiry = typeof raw.expiresAt === 'string' ? Date.parse(raw.expiresAt) : raw.expiresAt;
      if (!Number.isSafeInteger(rowExpiry) || !Number.isSafeInteger(expiresAt)) return null;
      expiresAt = Math.min(expiresAt, rowExpiry);
    }
    if (!hotel || !text(country) || !/^quote-[1-9]\d{0,18}$/.test(id) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(raw.date) || !Number.isFinite(Date.parse(raw.date)) ||
        iso(new Date(raw.date)) !== raw.date || raw.date <= today() ||
        !Number.isInteger(raw.nights) || raw.nights < 1 || raw.nights > 28 ||
        !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now() || expiresAt > 8640000000000000) return null;
    if (raw.currency != null && raw.currency !== 'KGS') return null;
    const price = Number.isSafeInteger(raw.price) && raw.price > 0 && raw.status !== 'sold' ? raw.price : null;
    if (!detail && !price) return null;
    const images = [...new Set([raw.image, ...(Array.isArray(raw.images) ? raw.images : [])]
      .map(tourQuotePhoto).filter(Boolean))].slice(0, 24);
    return {
      id, hotel, price, currency: 'KGS', priceBasis: 'party', country: text(country),
      destination: text(detail ? raw.destination : raw.resort), departureDate: raw.date, nights: raw.nights,
      room: text(raw.room), meal: text(raw.meal), flight: text(raw.flight), operator: text(raw.operator),
      hotelRating: Number.isFinite(raw.rating) ? raw.rating : 0, hotelStars: raw.stars,
      description: text(raw.description), program: condition(raw.program), services: condition(raw.services),
      baggage: condition(raw.baggage), transfer: condition(raw.transfer), insurance: condition(raw.insurance),
      flights: Array.isArray(raw.flights) ? raw.flights.map(condition).filter(Boolean) : [],
      image: images[0] || '', images,
      observedAt: new Date().toISOString(), expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  function pause(ms, signal) {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const cancel = () => { clearTimeout(timer); reject(signal.reason); };
      const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); resolve(); }, ms);
      signal.addEventListener('abort', cancel, { once: true });
    });
  }

  async function run(query, external, progress) {
    const timeout = AbortSignal.timeout(query.tourId ? 60000 : 132000);
    const signal = external ? AbortSignal.any([external, timeout]) : timeout;
    let url = api;
    let retries = 0, pollErrors = 0;
    while (true) {
      signal.throwIfAborted();
      let response;
      try {
        response = await fetch(url, {
          ...(url === api && { method: 'POST', body: JSON.stringify(query), headers: { 'Content-Type': 'application/json' } }),
          cache: 'no-store', credentials: 'omit', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        });
        if (url !== api && [502,503,504].includes(response.status)) throw Error('Temporary status error');
      } catch (error) {
        // A lost status response must never launch a second provider search.
        if (signal.aborted || url === api || pollErrors >= 2) throw error;
        await pause(700 * 2 ** pollErrors++, signal);
        continue;
      }
      const job = await response.json();
      if (response.status === 503 && job?.error === 'busy' && retries++ < 2) {
        await pause(5000, signal);
        continue;
      }
      if (job?.providerUnavailable) throw Object.assign(Error('Provider unavailable'), {
        retryAfter: Number.isSafeInteger(job.retryAfter) ? Math.min(900, Math.max(0, job.retryAfter)) : 0,
      });
      if (!response.ok || !/^[0-9a-f]{32}$/.test(job?.id) || (url !== api && url !== api + '/' + job.id) ||
          !['queued', 'running', 'partial', 'done'].includes(job.state)) throw Error('Quote unavailable');
      if (job.state === 'done') return job;
      if (job.state === 'partial') progress?.(job);
      await pause(job.state === 'partial' ? 1350 : 500, signal);
      url = api + '/' + job.id;
    }
  }

  function sameAges(actual, expected) {
    if (!Array.isArray(actual) || !Array.isArray(expected) || actual.length !== expected.length) return false;
    const ascending = (a,b) => a - b;
    const sorted = [...expected].sort(ascending);
    return [...actual].sort(ascending).every((age, index) => age === sorted[index]);
  }

  async function search(query, signal, progress) {
    function offers(job) {
      if (!Array.isArray(job.offers)) return [];
      const expiry = job.expiresAt ?? (job.state === 'partial' ? Date.now() + 30000 : undefined);
      const seen = new Set();
      return job.offers.filter(row => typeof row?.tourId === 'string' && numericId.test(row.tourId) &&
          (row.country == null || row.country === query.country) &&
          (row.adults == null || row.adults === query.adults) &&
          (row.children == null || row.children === query.ages?.length) &&
          (row.ages === undefined || sameAges(row.ages, query.ages)) &&
          (row.departureCity == null || row.departureCity === query.departureCity) &&
          (!query.dateFrom || row.date >= query.dateFrom) && (!query.dateTo || row.date <= query.dateTo) &&
          (!query.nightsMin || row.nights >= query.nightsMin) && (!query.nightsMax || row.nights <= query.nightsMax))
        .map(row => normalize(row, query.country, expiry, 'quote-' + row.tourId))
        .filter(offer => {
          if (!offer || seen.has(offer.id)) return false;
          seen.add(offer.id);
          return true;
        });
    }
    return offers(await run(query, signal, job => progress?.(offers(job))));
  }

  async function detail(id, group, signal) {
    if (!/^quote-[1-9]\d{0,18}$/.test(id)) throw Error('Invalid offer');
    const job = await run({ tourId: id.slice(6) }, signal);
    const row = job.detail;
    if (!row || row.status === 'sold' || row.adults !== group.adults || row.children !== group.kids ||
        (row.ages !== undefined && group.ages && !sameAges(row.ages, ageList(group))) ||
        cityKey(text(row.departureCity)) !== cityKey(group.origin)) throw Error('Party or availability changed');
    const offer = normalize(row, row.country, job.expiresAt, id, true);
    if (!offer) throw Error('Expired offer');
    return offer;
  }
  return { criteria, search, detail };
})();
