// A party quote is a provider-calculated total for the exact query.
// Never use the two-adult feed as a source for this price.
function tourQuotePhoto(value) {
  return typeof value === 'string' && value.length <= 300 &&
    /^https:\/\/static\.tourvisor\.ru\/hotel_pics\/(?!reg-)[a-z0-9_/-]+\.(?:jpg|jpeg|webp|png)$/i.test(value) ? value : '';
}

const tourQuotes = (() => {
  const api = '/api/tour-prices';
  const numericId = /^[1-9]\d{0,18}$/;
  const text = value => typeof value === 'string' ? clean(value) : '';
  const ageList = group => {
    if (!group.kids) return [];
    const raw = text(group.ages);
    if (!/^\d{1,2}(?:(?:\s*(?:,|;|и)\s*|\s+)\d{1,2})*(?:\s*(?:лет|года?|г\.?))?$/iu.test(raw)) return null;
    const ages = raw.match(/\d+/g).map(Number);
    return ages.length === group.kids && ages.every(age => age <= 15) ? ages : null;
  };

  function criteria(group, plan, country) {
    const ages = ageList(group);
    if (group.standard) return {};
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
    if (!hotel || !text(country) || !/^quote-[1-9]\d{0,18}$/.test(id) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(raw.date) || !Number.isFinite(Date.parse(raw.date)) ||
        iso(new Date(raw.date)) !== raw.date || raw.date <= today() ||
        !Number.isInteger(raw.nights) || raw.nights < 1 || raw.nights > 28 ||
        !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now() || expiresAt > 8640000000000000) return null;
    const price = Number.isSafeInteger(raw.price) && raw.price > 0 && raw.status !== 'sold' ? raw.price : null;
    if (!detail && !price) return null;
    return {
      id, hotel, price, currency: 'KGS', priceBasis: 'party', country: text(country),
      destination: text(detail ? raw.destination : raw.resort), departureDate: raw.date, nights: raw.nights,
      room: text(raw.room), meal: text(raw.meal), flight: text(raw.flight), operator: text(raw.operator),
      hotelRating: Number.isFinite(raw.rating) ? raw.rating : 0, hotelStars: raw.stars,
      description: text(raw.description), services: text(raw.services),
      flights: Array.isArray(raw.flights) ? raw.flights.map(text).filter(Boolean) : [],
      image: tourQuotePhoto(raw.image) || tourQuotePhoto(raw.images?.[0]),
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
    let retries = 0;
    while (true) {
      signal.throwIfAborted();
      const response = await fetch(url, {
        ...(url === api && { method: 'POST', body: JSON.stringify(query), headers: { 'Content-Type': 'application/json' } }),
        cache: 'no-store', credentials: 'omit', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      });
      const job = await response.json();
      if (response.status === 503 && job?.error === 'busy' && retries++ < 2) {
        await pause(5000, signal);
        continue;
      }
      if (!response.ok || !/^[0-9a-f]{32}$/.test(job?.id) ||
          !['queued', 'running', 'partial', 'done'].includes(job.state)) throw Error('Quote unavailable');
      if (job.state === 'done') return job;
      if (job.state === 'partial') progress?.(job);
      await pause(job.state === 'partial' ? 1350 : 500, signal);
      url = api + '/' + job.id;
    }
  }

  async function search(query, signal, progress) {
    function offers(job) {
      if (!Array.isArray(job.offers)) return [];
      return job.offers.filter(row => typeof row?.tourId === 'string' && numericId.test(row.tourId))
        .map(row => normalize(row, query.country, job.expiresAt ?? Date.now() + 30000, 'quote-' + row.tourId))
        .filter(Boolean);
    }
    return offers(await run(query, signal, job => progress(offers(job))));
  }

  async function detail(id, group, signal) {
    if (!/^quote-[1-9]\d{0,18}$/.test(id)) throw Error('Invalid offer');
    const job = await run({ tourId: id.slice(6) }, signal);
    const row = job.detail;
    if (!row || row.status === 'sold' || row.adults !== group.adults || row.children !== group.kids ||
        cityKey(text(row.departureCity)) !== cityKey(group.origin)) throw Error('Party or availability changed');
    const offer = normalize(row, row.country, job.expiresAt, id, true);
    if (!offer) throw Error('Expired offer');
    return offer;
  }
  return { criteria, search, detail };
})();
