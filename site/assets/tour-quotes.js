// A party quote is a provider-calculated total for the exact query.
// Never use the two-adult feed as a source for this price.
function tourQuotePhoto(value) {
  return typeof value === 'string' && value.length <= 300 && !/\/(?:reg-|hotel_(?:country|region)_)/i.test(value) &&
    /^https:\/\/static\.tourvisor\.ru\/hotel_pics\/(?!reg-)[a-z0-9_/-]+\.(?:jpg|jpeg|webp|png)$/i.test(value) ? value : '';
}

const tourQuotes = (() => {
  const api = '/api/tour-prices';
  const numericId = /^[1-9]\d{0,18}$/;
  const text = value => typeof value === 'string' ? clean(value) : '';
  const condition = value => /^(?:н\s*\/\s*д|нет данных|неизвестно|не указано|n\/?a|unknown|[-–—])$/iu.test(text(value)) ? '' : text(value);
  const ageList = group => childAgeValues(group.ages, group.kids);

  function criteria(group, plan, country, missingFare = false, destinations = tourFeedCountries()) {
    if (!tourPartyAllowed(group)) {
      return { invalidParty:true, action:'guests', reason:'За один поиск можно выбрать от 1 до 6 взрослых и до 3 детей. Измените состав туристов.' };
    }
    const ages = ageList(group);
    if (group.standard && !missingFare) return {};
    // Older teens require an explicit age option observed in this city's form.
    const available = childAgeOptions[group.origin];
    if (ages?.some(age => age > 15 && (!Array.isArray(available) || !available.includes(age)))) {
      return { manualParty:true, reason:'Для семьи с детьми 16–17 лет стоимость и размещение уточнит менеджер.' };
    }
    if (!['Бишкек', 'Алматы', 'Ташкент'].includes(group.origin)) {
      return { reason: 'Для этого состава или города вылета цену и размещение проверит менеджер.' };
    }
    if (!ages) return { reason: 'Для расчёта укажите возраст каждого ребёнка на дату вылета.', action: 'guests' };
    const query = { adults: group.adults, ages, departureCity: group.origin };
    if (country && group.hotel) query.hotel = tourHotelName(group.hotel);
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
    // Use the whole directory, including sources without a catalogue price.
    // A selected country uses the detailed search instead of the overview.
    return { queries: (country ? [country] : [...new Set(destinations)]).map(name =>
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
    const price = Number.isSafeInteger(raw.price) && raw.price > 0 && raw.status !== 'sold' &&
      !raw.pending && !raw.pricePending && !raw.withdrawn ? raw.price : null;
    if (!detail && !price) return null;
    const images = [...new Set([raw.image, ...(Array.isArray(raw.images) ? raw.images : [])]
      .map(tourQuotePhoto).filter(Boolean))].slice(0, 24);
    return {
      id, hotel, price, currency: 'KGS', priceBasis: 'party', country: text(country),
      destination: text(detail ? raw.destination : raw.resort), departureDate: raw.date, nights: raw.nights,
      ...(Number.isInteger(raw.transitNights) && raw.transitNights>0 && raw.transitNights<raw.nights && {transitNights:raw.transitNights}),
      room: text(raw.room), meal: text(raw.meal), flight: text(raw.flight), operator: text(raw.operator),
      hotelRating: Number.isFinite(raw.rating) ? raw.rating : 0, hotelStars: raw.stars,
      description: tourHotelDescription(raw), program: condition(raw.program), services: condition(raw.services),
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

  function retryPolicy(response, job) {
    const now = Date.now();
    const header = response.headers?.get('Retry-After')?.trim();
    const seconds = /^\d+$/.test(header) ? Number(header) : Math.ceil((Date.parse(header) - now) / 1000);
    const declared = Number.isSafeInteger(job?.retryAfter) && job.retryAfter > 0 ? job.retryAfter : 0;
    const delay = Math.max(declared, Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 0);
    // Only an explicit, timed country refusal allows the other workers to
    // continue. Older servers, malformed scopes and rate limits are global.
    const country = response.status !== 429 && job?.scope === 'country' && declared &&
      (job.providerUnavailable === true || job.cached === true);
    return {
      scope: country ? 'country' : 'provider',
      retryAfter: Math.min(delay, Math.floor((8640000000000000 - now) / 1000)),
    };
  }

  async function run(query, external, progress) {
    const timeout = AbortSignal.timeout(query.tourId ? 60000 : 132000);
    const signal = external ? AbortSignal.any([external, timeout]) : timeout;
    let url = api;
    let retries = 0, pollErrors = 0, revision, received;
    while (true) {
      signal.throwIfAborted();
      // Re-confirm a live snapshot before its 30 second provisional TTL.
      // A cached quote still keeps its original, absolute deadline.
      if (Date.now() - received >= 20000) revision = undefined;
      let response, job, policy;
      try {
        response = await fetch(url, {
          ...(url === api && { method: 'POST', body: JSON.stringify(query), headers: { 'Content-Type': 'application/json' } }),
          ...(revision !== undefined && { headers: { 'X-Sky-Revision': String(revision) } }),
          cache: 'no-store', credentials: 'omit', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        });
        job = await response.json().catch(() => null);
        policy = retryPolicy(response, job);
        if (!job?.providerUnavailable && !policy.retryAfter && url !== api && [502,503,504].includes(response.status))
          throw Error('Temporary status error');
      } catch (error) {
        // A lost status response must never launch a second provider search.
        if (signal.aborted || url === api || pollErrors >= 2) throw error;
        await pause(700 * 2 ** pollErrors++, signal);
        continue;
      }
      if (response.status === 429 || job?.providerUnavailable || ((!response.ok || job?.state === 'failed') && policy.retryAfter) ||
          response.status === 401 || response.status === 403) {
        throw Object.assign(Error('Provider unavailable'), {
          scope: policy.scope, retryAfter: policy.retryAfter || (response.status === 429 ? 5 : 60),
        });
      }
      if (response.status === 503 && job?.error === 'busy' && retries++ < 2) {
        await pause(5000, signal);
        continue;
      }
      if (response.status === 503 && job?.error === 'busy')
        throw Object.assign(Error('Queue busy'), {scope:'provider',retryAfter:5});
      if (!response.ok || !/^[0-9a-f]{32}$/.test(job?.id) || (url !== api && url !== api + '/' + job.id) ||
          !['queued', 'running', 'partial', 'done'].includes(job.state)) throw Error('Quote unavailable');
      if (job.state === 'done') return { ...job, ...policy };
      pollErrors = 0;
      if (job.unchanged) {
        if (job.state !== 'partial' || revision === undefined || job.revision !== revision) throw Error('Invalid snapshot');
      } else if (job.state === 'partial') {
        revision = Number.isSafeInteger(job.revision) && job.revision >= 0 ? job.revision : undefined;
        received = Date.now();
        progress?.(job);
      } else revision = undefined;
      // Revision-aware reads are held until the next batch. Older servers
      // respond immediately to partial reads and still need a polling delay.
      await pause(job.state === 'partial' && revision === undefined ? 1100 : job.state === 'queued' ? 500 : 120, signal);
      url = api + '/' + job.id;
    }
  }

  function sameAges(actual, expected) {
    if (!Array.isArray(actual) || !Array.isArray(expected) || actual.length !== expected.length) return false;
    const ascending = (a,b) => a - b;
    const sorted = [...expected].sort(ascending);
    return [...actual].sort(ascending).every((age, index) => age === sorted[index]);
  }

  function matchingOffers(query, job) {
      if (!Array.isArray(job.offers)) return [];
      const expiry = job.expiresAt ?? (job.state === 'partial' ? Date.now() + 30000 : undefined);
      const seen = new Set();
      return job.offers.filter(row => typeof row?.tourId === 'string' && numericId.test(row.tourId) &&
          (row.country == null || row.country === query.country) &&
          (!query.hotel || (typeof row.title === 'string' && cityKey(tourHotelName(row.title)) === cityKey(query.hotel))) &&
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

  async function reserve(queries, signal, pageSize) {
    const rows = new Map();
    if (!queries.length) return rows;
    const {country, ...shared} = queries[0];
    // The reserve endpoint sends one set of criteria for every destination.
    // Skip this optional preview if any query needs a separate calculation.
    const fields = ['departureCity','adults','dateFrom','dateTo','nightsMin','nightsMax'];
    if (queries.some(q => !q.explore || q.hotel || q.tourId ||
        !sameAges(q.ages, shared.ages) || fields.some(key => q[key] !== shared[key]))) return rows;
    const byCountry = new Map(queries.map(q => [q.country,q]));
    const response = await fetch(api, {
      method:'POST', headers:{'Content-Type':'application/json'}, credentials:'omit', cache:'no-store',
      signal:AbortSignal.any([signal,AbortSignal.timeout(4800)]),
      body:JSON.stringify({...shared,reserveOnly:true,pageSize,countries:[...byCountry.keys()].slice(0,32)}),
    });
    if (!response.ok) {
      if (pageSize) throw Error('Catalogue unavailable');
      return rows;
    }
    const payload = await response.json();
    if (pageSize && (!Array.isArray(payload?.results) || payload.paused || payload.retryAfter))
      throw Error('Catalogue unavailable');
    for (const item of Array.isArray(payload?.results) ? payload.results : []) {
      const query = byCountry.get(item?.country);
      if (!query) continue;
      const valid = matchingOffers(query,item);
      if (valid.length) rows.set(query.country,valid);
    }
    return rows;
  }

  async function search(query, signal, progress, onFinish) {
    const job = await run(query, signal, update => progress?.(matchingOffers(query,update)));
    const cached = job.cached === true;
    const empty = !cached && !job.retryAfter && !job.providerUnavailable && typeof job.complete==='boolean' &&
      Array.isArray(job.offers) && !job.offers.length;
    onFinish?.({ cached, scope:job.scope, retryAfter:job.retryAfter, ...(empty && {emptyWindow:true}),
      incomplete: cached || (!query.explore && job.complete === false) });
    return matchingOffers(query,job);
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
  const directory=(queries,signal)=>reserve(queries,signal,10);
  return { criteria, search, detail, reserve, directory };
})();
