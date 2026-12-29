(() => {
  'use strict';
  const planner = document.querySelector('[data-planner]');
  const atlas = document.querySelector('[data-countries]');
  if (!planner && !atlas) return;

  const now = today();
  const start = new Date(now);
  const year = start.getUTCFullYear(), first = start.getUTCMonth();
  const season = n => Math.floor(((n + 1) % 12) / 3);
  const params = new URLSearchParams(location.search);
  const monthDate = (offset, day = 1) => new Date(Date.UTC(year, first + offset, day));
  const period = Array.from({ length: 18 }, (_, offset) => iso(monthDate(offset)).slice(0, 7));
  const byName = (a, b) => a.localeCompare(b, 'ru');
  const key = value => (value || '').toLowerCase().replaceAll('ё', 'е').replace(/[^\p{L}\d]/gu, '');
  const match = (names, value) => value && names.find(name => key(name) === key(value));
  const href = (path, values) => path + '?' + new URLSearchParams(values);

  // The five editorial guides remain available offline. The feed supplies only
  // destinations, resort names and actual departures, never seasonal advice.
  function directory(feed) {
    const places = new Map();
    function add(name) {
      if (!places.has(name)) places.set(name, { name, dates: new Set(), resorts: new Map() });
      return places.get(name);
    }
    for (const name of tourFeedCountries(feed)) add(name);
    for (const offer of tourFeedOffers(feed)) {
      const place = add(offer.country);
      place.dates.add(offer.departureDate);
      for (const resort of tourResorts(offer)) {
        if (!place.resorts.has(resort)) place.resorts.set(resort, new Set());
        place.resorts.get(resort).add(offer.departureDate);
      }
      if (!place.photo && tourvisorPhoto(offer.image)) {
        place.photo = offer.image;
        place.hotel = offer.hotel;
      }
    }
    return places;
  }

  function fetchPlaces(render) {
    if (typeof fetch !== 'function') return;
    let observer, requested = false;
    function load() {
      if (requested) return;
      requested = true;
      observer?.disconnect();
      loadTourFeed('dates').then(directory).then(render, () => render(null));
    }
    // The embedded calendar is below the fold on the homepage.
    if (document.querySelector('[data-sc-open]') && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) load();
      }, { rootMargin: '200px' });
      observer.observe(planner);
      planner.addEventListener('focusin', load, { once: true });
    } else load();
  }

  if (atlas) {
    const filter = atlas.querySelector('input');
    const empty = atlas.querySelector('.sc-empty');
    const grid = atlas.querySelector('.sc-atlas');
    const more = atlas.querySelector('.sc-requests');
    const status = atlas.querySelector('.sc-source');
    const cards = [...atlas.querySelectorAll('[data-nation]')];
    const tabs = [...atlas.querySelectorAll('[data-season]')];
    const requests = [];
    const recommendations = new Map();
    const seasonKeys = ['winter', 'spring', 'summer', 'autumn'];
    let current = seasonKeys.indexOf(params.get('season'));
    for (const card of cards) {
      recommendations.set(card, JSON.parse(card.dataset.picks));
      card.querySelector('h2 a').insertAdjacentHTML('afterbegin', countryFlag(card.dataset.nation));
    }
    let directoryReady = false;
    const calendarLinks = [...atlas.querySelectorAll('a[href^="/kalendar-turov/"]')];
    let places = new Map();

    function addLink(parent, name, country) {
      const link = document.createElement('a');
      link.href = href('/kalendar-turov/', country ? { country, resort: name } : { country: name });
      link.textContent = name;
      if (!country) link.insertAdjacentHTML('afterbegin', countryFlag(name));
      parent.append(link);
      calendarLinks.push(link);
      return link;
    }
    function addCard(place) {
      const card = document.createElement('article');
      card.dataset.nation = place.name;
      card.innerHTML = '<a class="sc-picture"></a><div><h2><a></a></h2><div class="sc-locations"></div>' +
        '<div class="sc-links"><a class="link">' + icon('cal') + ' Даты вылета</a>' +
        '<a class="link">' + icon('plane') + ' Найти туры</a></div></div>';
      const [picture, heading, dates, tours] = card.querySelectorAll('a');
      const country = { country: place.name };
      const calendar = href('/kalendar-turov/', country);
      heading.textContent = place.name;
      heading.insertAdjacentHTML('afterbegin', countryFlag(place.name));
      heading.insertAdjacentHTML('beforeend', ' ' + icon('right'));
      picture.setAttribute('aria-label', 'Календарь вылетов · ' + place.name);
      picture.href = heading.href = dates.href = calendar;
      calendarLinks.push(picture, heading, dates);
      tours.href = href('/goryashchie-tury/', country);
      picture.innerHTML = icon('globe');
      if (place.photo) {
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        img.alt = place.hotel;
        const caption = document.createElement('small');
        caption.textContent = place.hotel;
        caption.hidden = true;
        img.onload = () => { caption.hidden = false; };
        img.onerror = () => { img.remove(); caption.remove(); };
        img.src = place.photo;
        picture.append(img, caption);
      }
      cards.push(card);
      grid.append(card);
    }
    function addDetails(card, place) {
      const summary = document.createElement('p');
      summary.className = 'sc-summary';
      card.querySelector('.sc-links').before(summary);
      if (!place?.dates.size) return;
      const locations = card.querySelector('.sc-locations');
      const existing = [...locations.querySelectorAll('a')].map(a => a.textContent);
      const resorts = [...place.resorts.keys()].sort((a, b) =>
        place.resorts.get(b).size - place.resorts.get(a).size || byName(a, b));
      for (const resort of resorts) {
        if (!match(existing, resort)) {
          addLink(locations, resort, place.name);
          existing.push(resort);
        }
      }
      if (existing.length > 5) {
        const expand = document.createElement('button');
        expand.className = 'link';
        expand.type = 'button';
        expand.setAttribute('aria-expanded', 'false');
        expand.onclick = () => {
          expand.setAttribute('aria-expanded', String(expand.getAttribute('aria-expanded') !== 'true'));
          update();
        };
        locations.append(expand);
      }
    }
    function update() {
      const term = filter.value.trim();
      const words = term.split(/\s+/).map(key).filter(Boolean);
      const matches = label => words.every(word => key(label).includes(word));
      for (const card of cards) {
        const name = card.dataset.nation;
        const resorts = [...card.querySelectorAll('.sc-locations a')];
        const expand = card.querySelector('.sc-locations button');
        const filtered = !matches(name);
        const expanded = expand?.getAttribute('aria-expanded') === 'true';
        let count = 0;
        for (const link of resorts) {
          const eligible = !link.hasAttribute('data-offseason') && (!filtered || matches(name + ' ' + link.textContent));
          link.hidden = !eligible || (!filtered && !expanded && count >= 5);
          if (eligible) count++;
        }
        if (expand) {
          expand.hidden = filtered || count <= 5;
          expand.textContent = expanded ? 'Свернуть' : 'Ещё ' + Math.max(0, count - 5);
        }
        card.hidden = card.hasAttribute('data-offseason') || (filtered && !count);
      }
      for (const link of requests) link.hidden = current !== -1 || !matches(link.textContent);
      more.hidden = !requests.some(link => !link.hidden);
      const count = cards.filter(el => !el.hidden).length + requests.filter(el => !el.hidden).length;
      empty.hidden = Boolean(count) || !directoryReady;
      if (directoryReady) {
        const suffix = places.size ? '' : ' Даты вылета сейчас недоступны.';
        status.textContent = (current === -1 ? 'Направлений в списке' : 'Направлений на сезон') + ' — ' + count + '.' + suffix;
      }
      empty.querySelector('p').textContent = current === -1
        ? 'Такого направления в списке пока нет. Можно запросить индивидуальный подбор.'
        : 'По этому запросу нет рекомендаций на выбранный сезон. Посмотрите другие сезоны.';
      empty.querySelector('button').textContent = current === -1 ? 'Показать все страны' : 'Искать во всех сезонах';
      const search = empty.querySelector('a');
      if (search) search.href = term ? href('/goryashchie-tury/', { destination: term.slice(0, 75) }) : '/goryashchie-tury/';
    }

    function select(id) {
      current = id;
      const all = id === -1;
      for (const tab of tabs) tab.setAttribute('aria-pressed', String(+tab.dataset.season === id));
      for (const tip of atlas.querySelectorAll('[data-tip]')) tip.hidden = +tip.dataset.tip !== id;
      const months = period.filter((_, n) => all || season(first + n) === id);
      const departure = dates => [...(dates || [])].sort().find(day => months.includes(day.slice(0, 7)));
      // Keep recommendations and published dates independent. When a guide has
      // no picks for this season, do not turn a generic fare into travel advice.
      for (const card of cards) {
        const place = places.get(card.dataset.nation);
        const picks = recommendations.get(card)?.[id];
        const day = departure(place?.dates);
        card.toggleAttribute('data-offseason', !all && !(picks ? picks.length : day));
        for (const link of card.querySelectorAll('.sc-locations a')) {
          const resort = link.textContent;
          const relevant = all || (picks ? match(picks, resort) : departure(place?.resorts.get(resort)));
          link.toggleAttribute('data-offseason', !relevant);
        }
        const summary = card.querySelector('.sc-summary');
        if (summary) summary.textContent = day
          ? 'Ближайший вылет из Бишкека — ' + displayDate(day, true)
          : all ? 'Даты вылета уточнит менеджер.' : 'На этот сезон дат в каталоге пока нет.';
        const tour = card.querySelector('.sc-links a[href^="/goryashchie-tury/"]');
        if (tour) {
          const values = {country:card.dataset.nation};
          if (!all && day) values.from = values.to = day;
          tour.hidden = !all && !day;
          tour.href = href('/goryashchie-tury/', values);
        }
      }
      for (const link of calendarLinks) {
        const url = new URL(link.href);
        const name = url.searchParams.get('country');
        const place = places.get(name);
        const resort = url.searchParams.get('resort');
        const day = departure(resort ? place?.resorts.get(resort) : place?.dates);
        const november = (name === 'Индия' && resort === 'Ковалам') || name === 'Таиланд';
        const fallback = id === 3 && november ? months.find(month => month.endsWith('-11')) : months[0];
        url.searchParams.set('month', day?.slice(0, 7) || fallback || months[0]);
        link.href = url.href;
      }
      update();
    }
    filter.oninput = update;
    empty.querySelector('button').onclick = () => {
      if (current === -1) filter.value = '';
      chooseSeason(-1);
      filter.focus();
    };
    function chooseSeason(id) {
      select(id);
      if (typeof history !== 'undefined') {
        const url = new URL(location.href);
        if (id === -1) url.searchParams.delete('season');
        else url.searchParams.set('season', seasonKeys[id]);
        history.replaceState(history.state, '', url);
      }
    }
    tabs.forEach(tab => (tab.onclick = () => chooseSeason(+tab.dataset.season)));
    status.textContent = 'Проверяем направления и даты вылета…';
    select(current);
    fetchPlaces(data => {
      directoryReady = true;
      places = data || new Map();
      for (const name of [...places.keys()].sort(byName)) {
        if (cards.some(card => card.dataset.nation === name)) continue;
        const place = places.get(name);
        if (place.dates.size) addCard(place);
        else requests.push(addLink(more.querySelector('.sc-locations'), name));
      }
      for (const card of cards) addDetails(card, places.get(card.dataset.nation));
      select(current);
    });
    return;
  }

  const find = s => planner.querySelector(s);
  const country = find('[name=country]'), origin = find('[name=origin]'), resort = find('[name=resort]');
  const guides = JSON.parse(planner.dataset.places);
  const poster = find('.sc-poster');
  const picture = poster.querySelector('img');
  const [guide, hotels] = poster.querySelectorAll('a');
  const months = find('.sc-month select');
  const [prev, next] = planner.querySelectorAll('[data-step]');
  const all = find('[data-all]'), days = find('.sc-days');
  const hint = find('.sc-period span'), notice = find('.sc-schedule'), alert = find('.sc-alert');
  const detail = document.querySelector('[data-sc-open]');
  const action = find('.btn');
  const guestFields = ['adults', 'kids'];
  const refresh = field => globalThis.refreshPicker?.(field);
  const known = name => guides.find(place => place.name === name);
  let live, dates = new Set();
  const requestedCountry = params.get('country');
  const requestedResort = params.get('resort');
  let destinationChanged = false;
  for (const [n, value] of period.entries()) {
    const label = monthName.format(monthDate(n)).replace(/\s*г\.$/, '');
    months.add(new Option(label[0].toUpperCase() + label.slice(1), value));
  }
  function restore(field, value) {
    const choice = match([...field.options].map(option => option.value), value);
    if (choice) field.value = choice;
    refresh(field);
    return Boolean(choice);
  }
  restore(origin, params.get('origin'));
  const initialNames = guides.map(place => place.name);
  const initialCountry = match(initialNames, requestedCountry);
  restore(country, initialCountry);
  const valid = v => /^\d{4}-\d\d-\d\d$/.test(v) && v >= now && period.includes(v.slice(0, 7)) &&
    Number.isFinite(Date.parse(v)) && iso(new Date(v)) === v;
  let from = valid(params.get('from')) ? params.get('from') : '';
  let to = from && valid(params.get('to')) && params.get('to') >= from ? params.get('to') : '';
  restore(months, period.includes(params.get('month')) ? params.get('month') : from.slice(0, 7));
  const limits = () => [
    months.selectedIndex === 0 ? now : months.value + '-01',
    iso(monthDate(months.selectedIndex + 1, 0)),
  ];
  const inMonth = day => day.startsWith(months.value);
  function requestCountry() {
    const option = new Option(live === undefined ? 'Загрузка…' : 'Выберите страну', '');
    option.disabled = true;
    country.add(option);
    country.value = '';
    refresh(country);
  }
  function sync() {
    const [min, max] = limits();
    const query = new URLSearchParams({ country: country.value, origin: origin.value });
    if (resort.selectedIndex > 0) query.set('resort', resort.value);
    const trip = globalThis.currentTrip?.();
    for (const field of guestFields) {
      const count = trip?.[field] ?? params.get(field);
      if (/^\d{1,2}$/.test(count) && Number(count) > 0 && !(field === 'adults' && +count === 2)) {
        query.set(field, count);
      }
    }
    query.set('from', from || min);
    query.set('to', to || from || max);
    const month = months.options[months.selectedIndex].text;
    hint.textContent = from
      ? displayRange({ start: from, end: to && to !== from ? to : '' }, to && from.slice(0, 4) !== to.slice(0, 4))
      : 'Выберите день или период вылета';
    if (from && !to && from < min) hint.textContent = 'С ' + displayDate(from) + ' · Выберите вторую дату';
    all.textContent = from ? 'Сбросить' : 'Весь месяц';
    action.hidden = !country.value;
    action.href = '/goryashchie-tury/?' + query;
    if (!from) {
      query.delete('from');
      query.delete('to');
    } else if (!to) query.delete('to');
    query.set('month', months.value);
    if (detail) detail.href = '/kalendar-turov/?' + query;
    else if (alert.hidden) history.replaceState(null, '', '/kalendar-turov/?' + query);
    const showDates = origin.value === 'Бишкек';
    let marked = false;
    for (const day of days.children) {
      const active = showDates && dates.has(day.value);
      marked ||= active;
      day.classList.toggle('sc-listed', active);
      day.classList.toggle('sc-middle', Boolean(from && to && day.value > from && day.value < to));
      day.setAttribute('aria-pressed', String(day.value === from || day.value === to));
      day.setAttribute('aria-label', displayDate(day.value, true) + (active ? ', есть вылет в каталоге' : ''));
    }
    notice.classList.toggle('sc-marked', marked);
    notice.textContent = !country.value ? 'Выберите страну, чтобы посмотреть вылеты.'
      : !showDates ? 'Вылеты из этого города уточнит менеджер.'
      : live === undefined ? 'Проверяем даты вылета…'
      : live === null ? 'Не удалось загрузить вылеты. Выберите даты для запроса.'
      : marked ? 'Вылеты из Бишкека в каталоге'
      : 'На этот месяц вылетов в каталоге пока нет. Можно запросить другие даты.';
    const editorial = known(country.value);
    poster.querySelector('h3').textContent = country.value
      ? country.value + ' · ' + month.split(' ')[0].toLowerCase() : 'Куда летим?';
    const description = poster.querySelector('p');
    const available = showDates ? [...dates].filter(inMonth).sort() : [];
    description.textContent = !country.value ? 'Выберите страну в календаре или откройте справочник направлений.' :
      editorial?.tips[season(first + months.selectedIndex)] ||
      (available.length ? 'Ближайший вылет из Бишкека в этом месяце — ' + displayDate(available[0], true) :
        'Выберите даты поездки, чтобы проверить предложения по этому направлению.');
  }
  function paint(focusDay = '') {
    const n = months.selectedIndex;
    prev.disabled = n === 0;
    next.disabled = n === period.length - 1;
    refresh(months);
    const count = monthDate(n + 1, 0).getUTCDate();
    const offset = (monthDate(n).getUTCDay() + 6) % 7;
    const target = [focusDay, from, to].find(inMonth) || limits()[0];
    days.replaceChildren();
    for (let i = 1; i <= count; i++) {
      const day = document.createElement('button');
      day.type = 'button';
      day.value = iso(monthDate(n, i));
      day.textContent = i;
      day.disabled = day.value < now;
      day.tabIndex = day.value === target ? 0 : -1;
      if (i === 1) day.className = 'sc-offset-' + offset;
      if (day.value === now) day.setAttribute('aria-current', 'date');
      days.append(day);
    }
    sync();
    if (focusDay) days.querySelector('[tabindex="0"]')?.focus();
  }
  function setResort() {
    const place = live?.get(country.value);
    dates = (resort.selectedIndex > 0 ? place?.resorts.get(resort.value) : place?.dates) || new Set();
    refresh(resort);
  }
  function changeDestination(preferred) {
    const editorial = known(country.value);
    const place = live?.get(country.value);
    const names = [...(editorial?.resorts || [])];
    for (const name of [...(place?.resorts.keys() || [])].sort(byName)) {
      if (!match(names, name)) names.push(name);
    }
    resort.replaceChildren(...['Все курорты', ...names].map(r => new Option(r, r)));
    resort.disabled = !names.length;
    const restored = restore(resort, preferred);
    setResort();
    const img = editorial ? '/assets/' + (editorial.photo || editorial.id + '.webp') : place?.photo;
    const credit = poster.querySelector('.sc-photo-credit');
    credit.hidden = editorial?.id !== 'india';
    picture.alt = editorial?.id === 'india' ? 'Ковалам, Керала, Индия' : '';
    const caption = poster.querySelector('small');
    const hotelName = !editorial && img ? place.hotel : '';
    caption.hidden = true;
    caption.textContent = hotelName;
    picture.hidden = !img;
    picture.onload = () => { caption.hidden = !hotelName; };
    picture.onerror = () => { picture.hidden = caption.hidden = credit.hidden = true; };
    if (img) {
      if (picture.getAttribute('src') !== img) picture.src = img;
      else if (picture.complete && picture.naturalWidth) caption.hidden = !hotelName;
    } else picture.removeAttribute('src');
    guide.hidden = !editorial?.url;
    if (editorial?.url) guide.href = editorial.url;
    hotels.href = !country.value ? '/strany/' : editorial?.url ? href('/oteli/', { country: country.value })
      : href('/goryashchie-tury/', { country: country.value, origin: origin.value });
    hotels.firstChild.textContent = !country.value ? 'Все страны ' : editorial?.url ? 'Отели ' : 'Все туры ';
    return restored;
  }
  function resetWarning() {
    destinationChanged = true;
    alert.hidden = true;
    planner.classList.remove('sc-waiting');
  }
  const waiting = typeof fetch === 'function' && ((requestedCountry && !initialCountry) || (requestedResort &&
    !match(known(country.value).resorts, requestedResort)));
  alert.hidden = !waiting;
  if (waiting) {
    alert.textContent = 'Проверяем направление из ссылки…';
    planner.classList.add('sc-waiting');
    if (!initialCountry && requestedCountry) requestCountry();
  }
  changeDestination(requestedResort);
  country.onchange = () => {
    resetWarning();
    changeDestination();
    sync();
  };
  origin.onchange = () => {
    if (country.value && !known(country.value)?.url) hotels.href = href('/goryashchie-tury/', { country: country.value, origin: origin.value });
    sync();
  };
  resort.onchange = () => {
    resetWarning();
    setResort();
    sync();
  };
  months.onchange = () => {
    if ((to && (to < limits()[0] || from > limits()[1])) || from > limits()[1]) from = to = '';
    paint();
  };
  for (const button of [prev, next])
    button.onclick = () => {
      months.selectedIndex += Number(button.dataset.step);
      months.onchange();
    };
  days.onclick = e => {
    if (!e.target.matches('button') || e.target.disabled) return;
    const date = e.target.value;
    for (const day of days.children) day.tabIndex = day === e.target ? 0 : -1;
    if (!from || to || date < from) {
      from = date;
      to = '';
    } else to = date;
    sync();
  };
  days.onkeydown = e => {
    if (!e.target.matches('button')) return;
    const current = new Date(e.target.value);
    const weekday = (current.getUTCDay() + 6) % 7;
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday }[e.key];
    if (offset !== undefined) current.setUTCDate(current.getUTCDate() + offset);
    else if (e.key === 'PageUp' || e.key === 'PageDown') {
      const index = months.selectedIndex + (e.key === 'PageDown' ? 1 : -1);
      const date = Math.min(current.getUTCDate(), monthDate(index + 1, 0).getUTCDate());
      current.setUTCFullYear(year, first + index, date);
    } else return;
    e.preventDefault();
    const date = iso(current);
    if (!valid(date)) return;
    months.value = date.slice(0, 7);
    paint(date);
  };
  all.onclick = () => {
    if (from) from = to = '';
    else [from, to] = limits();
    sync();
  };
  paint();
  if (globalThis.currentTrip) {
    action.addEventListener('click', sync);
    detail?.addEventListener('click', sync);
  }
  fetchPlaces(data => {
    live = data;
    const names = [...initialNames, ...[...(data?.keys() || [])].filter(name => !initialNames.includes(name)).sort(byName)];
    const target = destinationChanged ? country.value : requestedCountry || country.value;
    const region = destinationChanged ? (resort.selectedIndex > 0 ? resort.value : '') : requestedResort;
    country.replaceChildren(...names.map(name => new Option(name, name)));
    const restored = restore(country, target);
    if (!restored) requestCountry();
    const regionFound = changeDestination(restored ? region : '');
    planner.classList.remove('sc-waiting');
    alert.hidden = restored && (!region || regionFound);
    if (!alert.hidden) alert.textContent = !restored
      ? 'Страна из ссылки не загрузилась. Выберите направление из списка.'
      : 'Курорт из ссылки не найден. Показаны все курорты страны.';
    sync();
  });
})();
