(() => {
  'use strict';
  const one = (el, s) => el.querySelector(s);
  const all = (el, s) => Array.from(el.querySelectorAll(s));
  const day = 86400000;
  const shift = (date, n) => iso(new Date(Date.parse(date) + day * n));
  const valid = (v) =>
    /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && iso(new Date(v)) === v;
  const between = (s, low, high, fallback) => (/^\d+$/.test(s) && +s >= low && +s <= high ? +s : fallback);
  const period = (a, b, year = false) =>
    a === b ? displayDate(a, year) : displayRange({ start: a, end: b }, year);
  const lengths = (min, max) => (min === max ? String(min) : min + ' – ' + max);
  function nights(min, max) {
    const label = { one: 'ночь', few: 'ночи', many: 'ночей' }[plural.select(max)];
    return lengths(min, max) + ' ' + label;
  }
  const catalogPath = '/goryashchie-tury/';
  const cities = skyTicketHotels.map((h) => h.country);
  function landingQuery(t) {
    const q = new URLSearchParams();
    if (t.origin && t.origin !== 'Бишкек') q.set('origin', t.origin);
    if (t.country) {
      q.set('country', t.country);
      if (t.resort) q.set('resort', t.resort);
    } else if (t.dest && t.dest !== 'Пока выбираю') {
      const country = cities.find((c) => cityKey(c) === cityKey(t.dest));
      q.set(country ? 'country' : 'destination', country || t.dest);
    }
    if (t.adults && t.adults !== 2) q.set('adults', t.adults);
    if (t.kids) q.set('kids', t.kids);
    if (t.q) q.set('q', t.q);
    if (t.q && t.country && t.exactHotel) q.set('exactHotel', '1');
    for (const star of t.stars || []) if (/^[1-5]$/.test(star)) q.append('stars', star);
    if (valid(t.start) && t.start >= firstTourDay()) {
      q.set('from', t.start);
      q.set('to', t.start);
      if (valid(t.end) && t.end > t.start) {
        const n = (Date.parse(t.end) - Date.parse(t.start)) / day;
        q.set('min', n);
        q.set('max', n);
      }
    }
    return q;
  }
  const link = (base, params) => base + (params.size ? '?' + params : '');
  window.plannerLink = (t) => link(catalogPath, landingQuery(t));
  const hotHome = document.querySelector('[data-last-minute]');
  let soon = 7;
  window.refreshPlannerLinks = () => {
    const t = window.currentTrip?.() || {};
    const params = landingQuery(t);
    params.delete('from');
    params.delete('to');
    const quick = document.querySelector('.stay-jump .goto-hot');
    if (quick) quick.href = link('/goryashchie-tury/', params);
    if (!hotHome) return;
    params.delete('country');
    params.delete('resort');
    params.delete('q');
    params.delete('exactHotel');
    params.delete('destination');
    params.set('days', soon);
    const first = firstTourDay(),
      last = shift(first, soon - 1);
    for (const a of all(hotHome, '.hp-all')) a.href = link('/goryashchie-tury/', params);
    for (const a of all(hotHome, '[data-route]')) {
      params.set('country', a.dataset.route);
      a.href = link('/goryashchie-tury/', params);
      one(a, '.hp-date span').textContent = period(first, last);
    }
    all(hotHome, '[data-days]').forEach((b) =>
      b.setAttribute('aria-pressed', String(+b.dataset.days === soon)),
    );
  };
  window.refreshPlannerLinks();
  if (hotHome) {
    all(hotHome, '[data-days]').forEach(
      (b) =>
        (b.onclick = () => {
          soon = +b.dataset.days;
          window.refreshPlannerLinks();
        }),
    );
    const reveal = one(hotHome, '[data-reveal]');
    reveal.onclick = () => {
      const expand = reveal.getAttribute('aria-expanded') !== 'true';
      all(hotHome, '[data-route]')
        .slice(3)
        .forEach((a) => (a.hidden = !expand));
      reveal.setAttribute('aria-expanded', String(expand));
      reveal.firstChild.textContent = expand ? 'Свернуть ' : 'Показать ещё ';
    };
  }
  const menu = document.querySelector('.ex-nav');
  if (menu) {
    const trigger = one(menu, '.ex-more');
    function open(flag) {
      trigger.setAttribute('aria-expanded', String(flag));
      menu.classList.toggle('expanded', flag);
    }
    trigger.onclick = () => open(!menu.classList.contains('expanded'));
    const leave = (e) => {
      if (!menu.contains(e.target)) open(false);
    };
    document.addEventListener('pointerdown', leave);
    document.addEventListener('focusin', leave);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.classList.contains('expanded')) {
        open(false);
        if (trigger.getBoundingClientRect().width) trigger.focus();
      }
    });
    menu.addEventListener('click', (e) => {
      if (e.target.closest('a,[data-callback]')) open(false);
    });
  }

  const root = document.querySelector('[data-tour-planner]');
  if (!root) {
    const ref = new URLSearchParams(location.search);
    const activeHotel = skyTicketHotels.find((h) => h.url === location.pathname);
    if (activeHotel && ['tour', 'hot'].includes(ref.get('plan'))) {
      const p = new URLSearchParams();
      for (const [k, v] of ref)
        if (
          [
            'country',
            'resort',
            'adults',
            'kids',
            'origin',
            'from',
            'to',
            'min',
            'max',
            'q',
            'exactHotel',
            'hotel',
            'meal',
            'flight',
            'budget',
            'stars',
            'feature',
            'order',
          ].includes(k)
        )
          p.append(k, v);
      const box = document.createElement('div');
      box.className = 'pl-detail-quote';
      box.innerHTML = `<div><a class="link">${icon('left')} Назад к турам</a><span></span></div><a class="btn">${icon('search')}Поиск туров с этим отелем</a>`;
      one(box, '.link').href = link(catalogPath, p);
      const [a, b] = [p.get('from'), p.get('to')];
      const dates = valid(a) && valid(b) && b >= a && a >= firstTourDay() ? period(a, b) : 'Даты гибкие';
      const m = between(p.get('min'), 1, 365, 1);
      const max = between(p.get('max'), m, 365, 365);
      one(box, 'span').textContent = [
        dates,
        m === 1 && max === 365 ? 'Любая длительность' : nights(m, max),
        party(tourParty(p)),
      ].join(' · ');
      p.set('hotel', activeHotel.id);
      one(box, '.btn').href = link(catalogPath, p);
      document.querySelector('.stay-note').after(box);
    }
    return;
  }
  const get = (s) => one(root, s),
    $all = (s) => all(root, s);
  const search = get('.pl-search');
  const { origin, country } = search.elements;
  const side = get('#pl-filters');
  const field = (k) => one(side, '[name="' + k + '"]');
  const resort = field('resort'),
    q = field('q'),
    flight = field('flight'),
    meal = field('meal'),
    budget = field('budget');
  const order = get('[name=order]');
  // Only an explicit sort belongs in shared URLs. Otherwise the search chooses its default.
  let selectedOrder = '';
  const results = get('.pl-list');
  const button = (k) => get('[data-open="' + k + '"] strong');
  const ticked = (k) => all(side, '[name="' + k + '"]:checked').map((b) => b.value);
  let current = new URLSearchParams(location.search);
  const modal = get('dialog'),
    form = one(modal, 'form');
  modal.setAttribute('aria-labelledby', 'pl-title');
  const title = one(modal, 'h2');
  one(modal, '.dismiss').onclick = () => modal.close();
  modal.onclick = (e) => {
    if (e.target === modal) modal.close();
  };
  let chosen = '';
  let exactHotel = '';
  let legacyFeatures = [];
  let pendingDestination = '';
  const setSelect = (node, v) => {
    node.value = [...node.options].some((o) => o.value === v) ? v : '';
  };
  function readPlan(params) {
    const first = firstTourDay();
    let from = params.get('from'),
      to = params.get('to');
    const days = [3, 7, 14].includes(+params.get('days')) ? +params.get('days') : 0;
    if (!valid(from) || days) {
      from = days ? first : '';
      to = days ? shift(first, days - 1) : '';
    } else if (from < first && valid(to) && to >= first) {
      from = first;
    }
    if (!valid(to) || to < from || !from) to = from;
    const min = between(params.get('min'), 1, 365, 1);
    return {
      from,
      to,
      min,
      max: between(params.get('max'), min, 365, 365),
      ...tourParty(params),
    };
  }
  let plan = readPlan(current);
  const group = () => ({ adults: plan.adults, kids: plan.kids, ages: plan.ages, origin: origin.value,
    hotel: exactHotel || (chosen && skyTicketHotels.find(h => h.id === chosen)?.name) || '',
    standard: origin.value === 'Бишкек' && plan.adults === 2 && !plan.kids });
  let liveResorts = new Map();
  const resortKey = (name) => resortName(name).toLowerCase();
  const sameResort = (a, b) => resortKey(a) === resortKey(b);
  function updateResorts(selected = resort.value) {
    const selectedCountry = country.value;
    const names = [...(liveResorts.get(selectedCountry) || [])].sort((a, b) => a.localeCompare(b, 'ru'));
    const currentName = names.find((name) => selected && sameResort(name, selected));
    resort.disabled = !selectedCountry;
    resort.options[0].textContent = selectedCountry ? 'Все курорты' : 'Сначала выберите страну';
    resort.replaceChildren(resort.options[0]);
    if (selectedCountry && names.length) {
      const group = document.createElement('optgroup');
      group.label = selectedCountry;
      group.append(...names.map((name) => new Option(name, name)));
      resort.append(group);
    }
    if (selectedCountry && selected && !currentName) {
      resort.add(new Option(selected, selected));
    }
    setSelect(resort, currentName || selected);
  }
  const validCity = validDepartureCity;
  function hydrate() {
    origin.value = plan.origin;

    setSelect(country, current.get('country'));
    setSelect(resort, current.get('resort'));
    updateResorts(current.get('resort') || '');
    pendingDestination = current.has('country') || current.has('q') ? '' : clean(current.get('destination') || '').slice(0, 120);
    q.value = clean(current.get('q') || pendingDestination).slice(0, 120);
    exactHotel = current.get('country') && current.get('exactHotel') === '1' && cityKey(q.value) ? tourHotelName(q.value) : '';
    setSelect(meal, current.get('meal'));
    const flightFilter = current.get('flight');
    if (['Только прямой', 'С пересадкой', 'Чартерный', 'Регулярный'].includes(flightFilter) &&
        ![...flight.options].some((option) => option.value === flightFilter)) {
      flight.add(new Option(flightFilter + ' — нет данных', flightFilter));
    }
    setSelect(flight, flightFilter);
    setSelect(order, current.get('order'));
    selectedOrder = order.value;
    budget.value = between(current.get('budget'), 1, 999999999, '');
    for (const box of all(side, '[type=checkbox]'))
      box.checked = current.getAll(box.name).includes(box.value);
    chosen = exactHotel ? '' : skyTicketHotels.find((h) => h.id === current.get('hotel'))?.id || '';
    legacyFeatures = current.getAll('feature').map(clean).filter(Boolean);
  }
  hydrate();
  let pendingCountry = !country.value ? current.get('country') : null;
  let pendingResort = !resort.value ? current.get('resort') : null;
  let pendingMeal = !meal.value ? current.get('meal') : null;
  const livePageSize = 10;
  const readPage = (query) => {
    const values = query.getAll('page');
    return values.length === 1 && /^[1-9]\d*$/.test(values[0])
      ? Math.min(Number(values[0]), Number.MAX_SAFE_INTEGER) : 1;
  };
  let livePage = readPage(current);
  function detailReturnId() {
    const id = location.hash.slice(1) || history.state?.liveTour;
    return /^(?:tourvisor-[0-9a-f]{24}|quote-[1-9]\d{0,18})$/.test(id) ? id : '';
  }
  let tourToRestore = detailReturnId();
  function pageURL(page) {
    const query = params();
    if (page > 1) query.set('page', page);
    return link(catalogPath, query);
  }
  const budgetLimit = () => budget.validity.valid ? Number(budget.value) : 0;
  function params() {
    const p = new URLSearchParams();
    const data = {
      origin: clean(origin.value) || 'Бишкек',
      country: country.value || pendingCountry,
      resort: resort.value || pendingResort,
      q: pendingDestination ? '' : clean(q.value),
      exactHotel: exactHotel ? '1' : '',
      destination: pendingDestination,
      meal: meal.value || pendingMeal,
      flight: flight.value,
      budget: budgetLimit(),
      order: selectedOrder,
      hotel: chosen,
      from: plan.from,
      to: plan.to,
      min: plan.min,
      max: plan.max,
      adults: plan.adults,
      kids: plan.kids,
    };
    const defaults = { min: 1, max: 365, adults: 2, kids: 0, origin: 'Бишкек' };
    for (const [key, v] of Object.entries(data)) if (v && v !== defaults[key]) p.set(key, v);
    for (const star of ticked('stars')) p.append('stars', star);
    for (const feature of legacyFeatures) p.append('feature', feature);
    return p;
  }
  function summary(names = []) {
    const { from, to, min, max, ages } = plan;
    const stars = ticked('stars');
    const wants = [stars.length ? stars.join(' или ') + ' ★' : '', meal.value, ...legacyFeatures];
    const items = [
      'Ищу горящий тур.',
      names.length
        ? (names.length > 1 ? 'Сравните, пожалуйста, варианты:\n' : 'Отель — ') + names.join('\n')
        : '',
      'Вылет — ' + (clean(origin.value) || 'Бишкек'),
      !names.length && [country.value, resort.value, clean(q.value)].filter(Boolean).join(', '),
      (from ? 'Дата вылета — ' + period(from, to, true) : 'Даты вылета гибкие') +
        (min === 1 && max === 365 ? '' : ', ' + nights(min, max)),
      party(plan) + (plan.kids && ages ? ' (возраст детей — ' + ages + ')' : ''),
      flight.value ? 'Перелёт — ' + flight.value : '',
      wants.filter(Boolean).length ? 'Пожелания — ' + wants.filter(Boolean).join(', ') : '',
      budget.value && budget.validity.valid
        ? 'Бюджет на всех до ' + Number(budget.value).toLocaleString('ru') + ' сом'
        : '',
    ];
    return items.filter(Boolean).join('\n');
  }
  window.tourSummary = () => summary(chosen ? [skyTicketHotels.find((h) => h.id === chosen).name] : []);
  function dialog(label, markup, apply) {
    title.textContent = label;
    form.innerHTML = markup;
    form.onsubmit = (e) => {
      e.preventDefault();
      if (apply?.() === false) return;
      if (modal.open) modal.close();
    };
    modal.showModal();
    modal.scrollTop = 0;
  }
  const applyButton = '<button type="submit" class="btn">Готово</button>';
  function renderDates() {
    render();
  }
  function choice(label, active, symbol, apply, place = '') {
    const row = document.createElement('button');
    row.type = 'button';
    row.setAttribute('aria-pressed', String(active));
    if (symbol) row.innerHTML = countryFlag(place) || icon(symbol);
    const text = document.createElement('span');
    text.textContent = label;
    row.append(text);
    if (active) row.insertAdjacentHTML('beforeend', icon('check'));
    row.onclick = apply;
    return row;
  }

  function editOrigin() {
    dialog('Откуда летим?',
      `<div class="entry">
        <input type="text" maxlength="50" aria-label="Город вылета" placeholder="Город вылета"
          aria-describedby="pl-city-error" autocomplete="off" autocapitalize="words">
        <button type="submit" class="btn">Выбрать</button>
      </div>
      <p class="entry-error" id="pl-city-error" role="alert"></p>
      <div class="choices"></div>`, () => choose(input.value));
    const input = one(form, '.entry input');
    const error = one(form, '#pl-city-error');
    const choices = one(form, '.choices');
    function choose(value) {
      const city = clean(value);
      if (!validCity(city)) {
        error.textContent = 'Введите город вылета буквами.';
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return false;
      }
      origin.value = departureCities.find(name => cityKey(name) === cityKey(city)) || city;
      rememberTourAges(group());
      modal.close();
      render();
    }
    input.value = origin.value;
    input.oninput = () => {
      input.removeAttribute('aria-invalid');
      error.textContent = '';
    };
    for (const city of departureCities) {
      choices.append(choice(city, cityKey(city) === cityKey(origin.value), 'pin', () => choose(city), city));
    }
    input.focus({ preventScroll: true });
    input.select();
  }

  // The picker shares its options with URL restoration, filters and the enquiry.
  // A country can be selected even before a fare is available.
  const pickers = [
    [country, 'Куда летим?', 'Страна, курорт или отель', 'globe'],
    [resort, 'Курорт', 'Найти курорт', 'pin'],
    [meal, 'Питание', 'Найти тип питания'],
    [flight, 'Перелёт'],
    [order, 'Сортировка'],
  ];
  let refreshPicker;
  function chooseDestination(name, place = {}) {
    if (name && ![...country.options].some(option => option.value === name)) country.add(new Option(name, name));
    country.value = name;
    chosen = pendingDestination = '';
    pendingCountry = pendingResort = null;
    q.value = exactHotel = place.hotel || '';
    updateResorts(place.resort || '');
    modal.close();
    render();
  }
  function editOptions(select, label, prompt, symbol) {
    const searchable = prompt && (select === country || select.options.length > 7);
    dialog(label,
      (searchable ? `<div class="entry pl-lookup">${icon('search')}
        <input type="search" placeholder="${prompt}" aria-label="${prompt}" maxlength="120" autocomplete="off">
      </div>` : '') +
      '<div class="choices pl-options"></div><p role="status"></p>', () => {
        const rows = all(choices, 'button');
        const matches = rows.filter(row => cityKey(one(row, 'span').firstChild.textContent) === cityKey(input?.value || ''));
        if (matches.length === 1 || rows.length === 1) (matches[0] || rows[0]).click();
        else if (matches.length > 1) {
          status.textContent = 'Выберите нужный вариант из списка.';
          matches[0].focus();
        }
        return false;
      });
    const input = one(form, 'input');
    const choices = one(form, '.choices');
    const status = one(form, '[role=status]');
    let directory,placesFeed;
    // Hotel suggestions are loaded only when the picker is actually used.
    if (select===country && typeof loadTourFeed==='function') {
      loadTourFeed('places').then(data=>{
        if (!modal.open || !choices.isConnected) return;
        placesFeed=data;
        directory=null;
        if (input?.value) fill();
      }).catch(()=>{ /* Local destinations and the visible prices still work. */ });
    }
    function fill() {
      const query = cityKey(input?.value || '');
      const options = [...select.options].filter(option => !option.disabled && (!query || cityKey(option.textContent).includes(query)));
      const selected = select.selectedOptions[0];
      const focused = document.activeElement;
      const previous = choices.contains(focused) ? focused.textContent : '';
      choices.replaceChildren();
      const countries = select === country && !query ? options.filter(option => option.value) : [];
      for (const option of options) {
        if (option === countries[0]) {
          const heading = document.createElement('h3');
          heading.textContent = 'Страны · ' + countries.length;
          choices.append(heading);
        }
        const row = choice(option.textContent, option === selected, symbol, () => {
          if (select === country) return chooseDestination(option.value);
          const changed = option.value !== select.value;
          select.value = option.value;
          modal.close();
          if (!changed && select !== order) return;
          select.dispatchEvent(new Event('input', { bubbles: true }));
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }, select === country ? option.value : '');
        choices.append(row);
      }
      let capped = false;
      if (select === country && query) {
        if (!directory) {
          const now = Date.now(), first = today();
          directory = bookingPlaces(placesFeed, catalogue(now, first).rows.concat(
            quotes.offers.filter(o => validLive(o, now, first))), [...country.options].map(o => o.value).filter(Boolean));
        }
        const places = matchingPlaces(directory, query);
        capped = places.filter(place => place.hotel).length === 30;
        let last;
        for (const place of places) {
          if (last !== place.group) {
            const title = document.createElement('h3');
            title.textContent = last = place.group;
            choices.append(title);
          }
          const active = place.country === country.value && (place.hotel ? place.hotel === exactHotel : place.resort === resort.value);
          const row = choice(place.label, active, 'pin', () => chooseDestination(place.country, place), place.country);
          addPlaceCaption(row, place);
          choices.append(row);
        }
      }
      status.textContent = !choices.childElementCount ? 'Нет совпадений. Попробуйте другое название.' :
        capped ? 'Уточните название, чтобы сузить список отелей.' : '';
      if (select !== order && select.options.length === 1 && !query) {
        status.textContent = liveOffers === undefined ? 'Загружаем варианты…' :
          liveFetchFailed ? 'Не удалось загрузить варианты. Попробуйте позже.' : 'Сейчас нет других вариантов.';
      }
      if (previous) (all(choices, 'button').find(row => row.textContent === previous) || input || choices.firstChild)?.focus();
    }
    fill();
    if (input) {
      input.oninput = fill;
      input.onkeydown = e => {
        if (e.key === 'Escape') {
          e.preventDefault();
          modal.close();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          one(choices, 'button')?.focus();
        }
      };
      if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
    }
    choices.onkeydown = e => {
      const rows = all(choices, 'button'), index = rows.indexOf(e.target);
      const next = { ArrowDown: rows[index + 1], ArrowUp: rows[index - 1] || input,
        Home: rows[0], End: rows.at(-1) }[e.key];
      if (next) {
        e.preventDefault();
        next.focus();
      }
    };
    let signature, feedRows = liveOffers, priceRows = quotes.offers;
    refreshPicker = () => {
      const key = JSON.stringify([select.value, ...Array.from(select.options, option => [option.value, option.disabled])]);
      const changed = select === country && (feedRows !== liveOffers || priceRows !== quotes.offers);
      if (changed) {
        directory = null;
        feedRows = liveOffers;
        priceRows = quotes.offers;
      }
      if (key === signature && !(changed && input?.value)) return;
      signature = key;
      const top = choices.scrollTop;
      fill();
      choices.scrollTop = top;
    };
    modal.addEventListener('close', () => { refreshPicker = null; }, { once: true });
  }
  for (const settings of pickers) {
    get('[data-open="' + settings[0].name + '"]').onclick = () => editOptions(...settings);
  }
  function renderFields() {
    button('origin').textContent = origin.value;
    setPlaceIcon(get('[data-open="origin"]'), origin.value, 'pin');
    for (const [select, label] of pickers) {
      const trigger = get('[data-open="' + select.name + '"]');
      const option = select.selectedOptions[0];
      const value = select === country && pendingCountry ? pendingCountry : option?.textContent || '';
      trigger.disabled = select.disabled;
      if (select === country) {
        button('country').textContent = exactHotel || resort.value || value;
        trigger.title = [value, resort.value, exactHotel].filter(Boolean).join(' · ');
        setPlaceIcon(trigger, value, 'globe');
      } else {
        one(trigger, 'span').textContent = value;
        trigger.setAttribute('aria-label', label + ' · ' + value);
      }
    }
  }
  get('[data-open=origin]').onclick = editOrigin;

  function editDates() {
    const setRange = calendar('departure', { start: plan.from, end: plan.from === plan.to ? '' : plan.to },
      (label, body) => dialog(label, '<div class="pl-calendar">' + body + '</div>'),
      selector => one(form, selector),
      ({ start, end }) => {
        Object.assign(plan, { from: start || '', to: end || start || '' });
        modal.close();
        renderDates();
      });
    one(form, '.month').insertAdjacentHTML('beforebegin',
      '<div class="pl-presets"><button type="button" data-week="1">Завтра</button><button type="button" data-week="3">3 дня</button><button type="button" data-week="7">7 дней</button><button type="button" data-week="14">14 дней</button></div>');
    for (const preset of all(form, '[data-week]')) {
      preset.onclick = () => {
        const n = +preset.dataset.week;
        const start = firstTourDay();
        setRange(start, n > 1 ? shift(start, n - 1) : null);
      };
    }
  }
  function editNights() {
    dialog(
      'Количество ночей',
      `<p>Выберите длительность тура с учётом ночей в дороге.</p>
      <div class="pl-presets pl-lengths">${[3, 5, 7, 10, 14, 21].map(n =>
        '<button type="button" data-length="' + n + '">' + nights(n, n) + '</button>').join('')}</div>
      <div class="pl-pair"><label>От<input name="low" min="1" max="365" type="number" placeholder="1" inputmode="numeric"></label>
      <label>До<input name="high" min="1" max="365" type="number" placeholder="365" inputmode="numeric"></label></div>
      <div class="actions"><button type="button" class="clear">Любая длительность</button>${applyButton}</div>`,
      () => {
        plan.min = +low.value || 1;
        plan.max = +high.value || 365;
        render();
      },
    );
    const { low, high } = form.elements;
    low.value = plan.min === 1 && plan.max === 365 ? '' : plan.min;
    high.value = plan.min === 1 && plan.max === 365 ? '' : plan.max;
    function highlight() {
      high.min = low.value || 1;
      for (const preset of all(form, '[data-length]')) {
        preset.setAttribute('aria-pressed', String(low.value === high.value && low.value === preset.dataset.length));
      }
    }
    low.oninput = high.oninput = highlight;
    for (const preset of all(form, '[data-length]')) {
      preset.onclick = () => {
        low.value = high.value = preset.dataset.length;
        highlight();
      };
    }
    one(form, '.clear').onclick = () => {
      plan.min = 1;
      plan.max = 365;
      modal.close();
      render();
    };
    highlight();
  }
  function editGuests() {
    const counter = (key, label, min) => `<div class="counter"><span>${label}</span><div>
      <button type="button" aria-label="Уменьшить — ${label}">${icon('minus')}</button>
      <input name="${key}" type="number" min="${min}" max="${tourPartyLimits[key]}" aria-label="${label}" aria-describedby="pl-party-limit" inputmode="numeric" required>
      <button type="button" aria-label="Увеличить — ${label}">${icon('plus')}</button>
    </div></div>`;
    dialog(
      'Туристы',
      `<div>${counter('adults', 'Взрослые', 1)}${counter('kids', 'Дети', 0)}</div>
      <div id="pl-party-limit" data-party-limit role="status"></div>
      <fieldset data-child-ages hidden></fieldset>${applyButton}`,
      () => {
        if (!syncCounts()) return false;
        const ages = ageFields.read();
        if (ages === null) return false;
        Object.assign(plan, { adults: +a.value, kids: +k.value, ages });
        rememberTourAges(group());
        render();
      },
    );
    const { adults: a, kids: k } = form.elements;
    const initialKids = plan.kids <= tourPartyLimits.kids ? plan.kids : 0;
    const ageFields = childAgeFields(one(form, '[data-child-ages]'), initialKids, plan.ages, () => form.requestSubmit());
    const syncCounts = partyInputs(form, plan, ageFields);
  }
  get('[data-open=dates]').onclick = editDates;
  get('[data-open=nights]').onclick = editNights;
  get('[data-open=guests]').onclick = editGuests;
  for (const row of $all('[data-adjust]')) {
    row.onclick = () => {
      modal.addEventListener('close', () => {
        // A matching search removes the suggestion that opened the dialog.
        if (row.hidden) get('[data-total]').focus({ preventScroll: true });
      }, { once: true });
      if (row.dataset.adjust === 'dates') editDates();
      else editNights();
    };
  }

  function canSend() {
    if (!search.reportValidity()) return false;
    if (!budget.validity.valid) {
      expand(true);
      budget.reportValidity();
      return false;
    }
    return true;
  }
  window.quoteTour = (names = [], offer) => {
    if (offer && !currentLiveOffer(offer)) {
      render(true);
      return;
    }
    if (!canSend()) return;
    if (!names.length && chosen) {
      const h = skyTicketHotels.find((item) => item.id === chosen);
      if (h) names = [h.name + ' · ' + h.country + ', ' + h.resort];
    }
    const request = offer ? [
      'Интересует тур. Город вылета — ' + origin.value + '.',
      names[0],
      'Дата вылета — ' + displayDate(offer.departureDate, true),
      offerDuration(offer),
      party(plan) + (plan.kids && plan.ages ? ' · возраст детей — ' + plan.ages : ''),
      (group().standard || offer.priceBasis === 'party') && offer.room,
      tourvisorMealName(offer),
      offer.priceBasis === 'party' && 'Номер тура — ' + offer.id.slice(6),
      group().standard || offer.priceBasis === 'party' ? 'Цена в каталоге — ' + livePrice(offer) : 'Рассчитайте стоимость и размещение для нашей группы.',
      budgetLimit() && 'Бюджет на всех — до ' + money.format(budgetLimit()) + ' сом',
    ].filter(Boolean).join('\n') : summary(names);
    const question = 'Подскажите, пожалуйста, какие услуги входят в тур, есть ли места и сколько поездка стоит на всех.';
    const text = 'Здравствуйте, SkyTicket!\n' + request + '\n' + question;
    dialog(
      'Заявка на горящий тур',
      `<p>Проверьте текст. ${plan.kids && !plan.ages ? 'Добавьте возраст детей на дату вылета. ' : ''}Сообщение отправите сами в WhatsApp.</p><textarea class="msg" rows="10" maxlength="2200" aria-label="Текст заявки"></textarea><a class="btn whatsapp" target="_blank" rel="noopener noreferrer">${icon('whatsapp')}Открыть WhatsApp</a><button type="button" class="link" data-edit>Изменить параметры</button>`,
    );
    const draft = one(form, 'textarea'),
      a = one(form, 'a');
    if (offer) a.onclick = (event) => {
      if (currentLiveOffer(offer)) return;
      event.preventDefault();
      modal.close();
      render(true);
    };
    draft.value = text;
    draft.oninput = () => {
      const to = document.querySelector('a.chat');
      if (!draft.value.trim() || !to) {
        a.removeAttribute('href');
        a.setAttribute('aria-disabled', 'true');
        return;
      }
      const address = new URL(to.href);
      address.searchParams.set('text', draft.value.trim());
      a.href = address.href.replaceAll('+', '%20');
      a.removeAttribute('aria-disabled');
    };
    draft.oninput();
    one(form, '[data-edit]').onclick = () => {
      modal.close();
      search.scrollIntoView({ block: 'center' });
    };
  };
  function tourURL(offer, returnTo) {
    const params = new URLSearchParams({ id: offer.id });
    for (const [key, value] of tourPartyParams(group())) params.set(key, value);
    if (returnTo) params.set('back', pageURL(livePage));
    if (returnTo === 'results') params.set('returnTo', 'results');
    return '/goryashchie-tury/tur/?' + params;
  }
  function sendLink(id, offer) {
    const p = params();
    if (!id && !offer && livePage > 1) p.set('page', livePage);
    if (id) p.set('hotel', id);
    if (!p.get('country') && id) p.set('country', skyTicketHotels.find((h) => h.id === id).country);
    const address = location.origin + (offer ? tourURL(offer) : link(catalogPath, p));
    dialog(
      id || offer ? 'Поделиться туром' : 'Поделиться поиском',
      `${id || offer ? '' : '<p>Ссылка сохранит даты и фильтры. Результаты могут измениться. Чтобы отправить конкретные туры, добавьте их в подборку.</p>'}
 <input class="msg" readonly aria-label="${id || offer ? 'Ссылка на тур' : 'Ссылка на поиск'}">
 <button type="button" class="btn" data-copy>Копировать ссылку</button>
 <button type="button" class="link" data-native>Поделиться</button><p role="status"></p>`,
    );
    const input = one(form, 'input');
    input.value = address;
    const native = one(form, '[data-native]');
    native.hidden = !navigator.share;
    const hint = one(form, '[role=status]');
    one(form, '[data-copy]').onclick = async () => {
      try {
        await navigator.clipboard.writeText(address);
        hint.textContent = 'Ссылка скопирована';
      } catch {
        input.select();
        hint.textContent = 'Скопируйте выделенную ссылку.';
      }
    };
    native.onclick = async () => {
      try {
        await navigator.share({ title: document.title, url: address });
      } catch (e) {
        if (e.name !== 'AbortError') input.select();
      }
    };
  }
  get('[data-share-list]').onclick = () => sendLink();
  $all('[data-direct-quote]').forEach((button) => { button.onclick = () => window.quoteTour(); });
  const chipBox = get('[data-active]');
  function chip(label, clear) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = icon('close');
    b.prepend(document.createTextNode(label + ' '));
    b.setAttribute('aria-label', 'Убрать ' + label);
    b.onclick = () => {
      clear();
      render();
    };
    chipBox.append(b);
  }
  function active() {
    chipBox.replaceChildren();
    const exactSearch = get('[data-find-hotel]');
    exactSearch.hidden = !!exactHotel || !country.value || cityKey(q.value).length < 3;
    if (chosen) chip(skyTicketHotels.find((h) => h.id === chosen).name, () => (chosen = ''));
    if (pendingResort && !resort.value) chip(pendingResort, () => (pendingResort = null));
    for (const f of [resort, q, meal, flight])
      if (f.value) chip(f.value, () => {
        f.value = '';
        if (f === q) exactHotel = pendingDestination = '';
      });
    if (budgetLimit()) chip('до ' + budgetLimit() + ' сом', () => (budget.value = ''));
    for (const box of all(side, '[name=stars]:checked'))
      chip(box.value + ' ★', () => (box.checked = false));
    for (const feature of legacyFeatures)
      chip(feature, () => { legacyFeatures = legacyFeatures.filter((item) => item !== feature); });
  }
  const live = get('[data-live-tours]');
  const money = new Intl.NumberFormat('ru-KG');
  const livePrice = (offer) => money.format(offer.price) + ' сом';
  function resortNames(offer) {
    return tourResorts(offer);
  }
  const validLive = (offer, now, first) =>
    offer.departureDate > first && Date.parse(offer.expiresAt) > now && Date.parse(offer.observedAt) <= now;
  const liveOrders = {
    date: (a, b) => a.departureDate.localeCompare(b.departureDate),
    stars: (a, b) => tourvisorHotelStars(b) - tourvisorHotelStars(a),
    az: (a, b) => a.hotel.localeCompare(b.hotel, 'ru'),
    country: (a, b) => a.country.localeCompare(b.country, 'ru'),
  };
  function offerDuration(offer) {
    const total = nights(offer.nights, offer.nights);
    return Number.isInteger(offer.transitNights) && offer.transitNights > 0 && offer.transitNights < offer.nights
      ? total + ' · в отеле ' + nights(offer.nights - offer.transitNights, offer.nights - offer.transitNights)
      : total;
  }
  let liveOffers;
  let sourceCountries = tourFeedCountries(), lastOptions, updateLiveOptions;
  let liveFetchFailed = false;
  function currentLiveOffer(offer) {
    const now = Date.now();
    const first = today();
    const source = offer.priceBasis === 'party' ? quotes.offers : liveOffers;
    return source?.some((current) => current.id === offer.id && current.price === offer.price && validLive(current, now, first));
  }
  const hotelTitle = tourHotelName;
  const hotelKey = (name) => cityKey(hotelTitle(name));
  // The feed's id identifies an individual offer, not a hotel. Group only within
  // the same location and keep every matching date/room/board combination.
  function liveHotelKey(offer) {
    const country = cityKey(offer.country);
    const providerId = typeof offer.hotelId === 'string' || typeof offer.hotelId === 'number'
      ? String(offer.hotelId).trim() : '';
    if (providerId && providerId !== '0') return JSON.stringify([country, 'id', providerId]);
    const resorts = [...new Set(resortNames(offer).map(cityKey).filter(Boolean))].sort();
    // Unnamed Fortuna packages at the same resort can differ only by class.
    return JSON.stringify([country, 'name', hotelKey(offer.hotel), resorts, listedStars(offer)]);
  }
  function matchesHotel(offer, { destination, requestedResort, exactHotel, query, stars, chosen }) {
    if (destination && offer.country !== destination) return false;
    if (requestedResort && !resortNames(offer).some(name => sameResort(name, requestedResort))) return false;
    if (exactHotel ? hotelKey(offer.hotel) !== hotelKey(exactHotel) : query && !cityKey(offer.hotel).includes(query)) return false;
    if (stars.length && !stars.includes(String(tourvisorHotelStars(offer)))) return false;
    if (!chosen) return true;
    const stay = skyTicketHotels.find(h => h.id === chosen);
    return stay && stay.country === offer.country && hotelKey(stay.name) === hotelKey(offer.hotel);
  }
  // Directory entries have their own card. Never carry a tour ID or fare from
  // another date or party into the enquiry, detail link or selection.
  function directoryGroups(rows, filters, sort) {
    const hotels = new Map();
    function add(offer, stay) {
      if (!matchesHotel(offer, filters)) return;
      const key = liveHotelKey(offer);
      if (!hotels.has(key)) hotels.set(key, { hotelOnly:true, offer, stay, alternatives:[] });
    }
    for (const stay of skyTicketHotels) {
      add({ country:stay.country, hotel:stay.name, destination:stay.resort, hotelStars:stay.stars,
        description:stay.features.slice(0, 4).join(' · ') }, stay);
    }
    for (const { country, hotel, destination, resorts, hotelStars, hotelId, image, images, hotelDescription, description } of rows) {
      if (!hotel || !country) continue;
      add({ country, hotel, destination, resorts, hotelStars, hotelId, image, images, hotelDescription, description });
    }
    const compare = sort === 'country' || sort === 'stars' ? liveOrders[sort] : liveOrders.az;
    return [...hotels.values()].sort((a,b) => compare(a.offer, b.offer) || liveOrders.az(a.offer, b.offer));
  }
  function groupLiveOffers(offers, order) {
    const compare = (a, b) =>
      (liveOrders[order]?.(a, b) || 0) || a.price - b.price || liveOrders.date(a, b) || a.id.localeCompare(b.id);
    const groups = new Map();
    const seen = new Set();
    for (const offer of [...offers].sort(compare)) {
      if (seen.has(offer.id)) continue;
      seen.add(offer.id);
      const key = liveHotelKey(offer);
      if (groups.has(key)) groups.get(key).alternatives.push(offer);
      else groups.set(key, { offer, alternatives: [] });
    }
    return [...groups.values()];
  }
  // Run only on eligible offers. Never relax destination, party, price or hotel filters.
  function selectLiveWindow(offers, { from, to, min, max }) {
    const exact = offers.filter((offer) =>
      (!from || offer.departureDate >= from) && (!to || offer.departureDate <= to) &&
      offer.nights >= min && offer.nights <= max);
    if (exact.length || !offers.length) return { offers: exact, mode: 'exact' };

    const first = from ? Date.parse(from) : -Infinity;
    const last = to ? Date.parse(to) : Infinity;
    let best = Infinity;
    let bestShift = Infinity;
    const nearest = [];
    for (const offer of offers) {
      const departure = Date.parse(offer.departureDate);
      const shiftDays = Math.max(first - departure, departure - last, 0) / day;
      const score = shiftDays + Math.max(min - offer.nights, offer.nights - max, 0);
      // Each changed day or night counts once. On ties preserve the original departure.
      if (score < best || (score === best && shiftDays < bestShift)) {
        nearest.length = 0;
        best = score;
        bestShift = shiftDays;
      }
      if (score === best && shiftDays === bestShift) nearest.push(offer);
    }
    return { offers: nearest, mode: 'nearby' };
  }
  function liveChanges(groups, { from, to, min, max }) {
    const dates = new Set();
    const durations = new Set();
    function collect(offer) {
      if ((from && offer.departureDate < from) || (to && offer.departureDate > to)) {
        dates.add(offer.departureDate);
      }
      if (offer.nights < min || offer.nights > max) durations.add(offer.nights);
    }
    // The linked lowest fare may be a different departure at the same hotel.
    for (const { offer, alternatives } of groups) {
      collect(offer);
      alternatives.forEach(collect);
    }
    const changes = [];
    if (dates.size) changes.push([
      'dates', period(from, to, true), [...dates].sort().map((d) => displayDate(d, true)).join(' или '),
    ]);
    if (durations.size) changes.push([
      'nights', nights(min, max),
      [...durations].sort((a, b) => a - b).map((n) => nights(n, n)).join(' или '),
    ]);
    return changes;
  }
  function renderLiveChanges(changes) {
    const notice = one(live, '[data-live-nearby]');
    // Wrap between alternatives on small screens, keeping each date intact.
    const format = (value) => value.split(/( или | – )/)
      .map((part, index) => index % 2 ? part : part.replaceAll(' ', '\u00a0')).join('');
    for (const row of all(notice, '[data-adjust]')) {
      const change = changes.find(([field]) => field === row.dataset.adjust);
      row.hidden = !change;
      if (!change) continue;
      const [, requested, available] = change;
      one(row, '[data-requested]').textContent = format(requested);
      one(row, '[data-available]').textContent = format(available);
    }
    notice.hidden = !changes.length;
  }
  const offerLabel = (count) =>
    money.format(count) + ' ' + { one: 'тур', few: 'тура', many: 'туров' }[plural.select(count)];
  const hotelLabel = (count) =>
    money.format(count) + ' ' + { one: 'отель', few: 'отеля', many: 'отелей' }[plural.select(count)];
  function summarizeLiveOffers(groups) {
    let count = 0;
    let cheapest;
    // Date sorting can put the lowest fare among a hotel's other departures.
    for (const { offer, alternatives } of groups) {
      count += 1 + alternatives.length;
      if (!cheapest || offer.price < cheapest.price) cheapest = offer;
      for (const other of alternatives) {
        if (other.price < cheapest.price) cheapest = other;
      }
    }
    return { count, cheapest };
  }
  const liveCard = live && one(live, '[data-live-card]');
  const destinationImages = new Map(live ? [...one(live, '[data-live-destinations]').content.children]
    .map((item) => [item.dataset.country, item.dataset.image]) : []);

  function rememberOffer(link, offer) {
    link.addEventListener('click', (event) => {
      if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        if (offer.priceBasis === 'party') rememberOfferAges(group(), [offer]);
        history.replaceState({ ...history.state, liveTour: offer.id, liveCountry: offer.country }, '');
      }
    });
  }

  function renderLiveSummary(groups, nearby, unavailable, page) {
    const total = get('[data-total]');
    const summary = get('[data-live-summary]');
    const totalHotels = page?.total ?? groups.length;
    const heading = totalHotels ? hotelLabel(totalHotels) : quotes.busy ? 'Ищем туры' :
      quotes.invalidParty ? 'Уточните состав группы' :
      quotes.action === 'guests' ? 'Расчёт для семьи' : quotes.failed || quotes.incomplete ? 'Цены временно недоступны' :
      unavailable && !liveFetchFailed ? 'Туры с ценами' : 'Туры не найдены';
    if (total.textContent !== heading) total.textContent = heading;
    if (quotes.hotelOnly) {
      summary.hidden = false;
      if (summary.textContent !== 'Отели из каталога') summary.textContent = 'Отели из каталога';
      return;
    }
    const { count, cheapest } = page || summarizeLiveOffers(groups);
    summary.hidden = !cheapest;
    if (!cheapest) {
      summary.replaceChildren();
      return;
    }
    if (!group().standard && cheapest.priceBasis !== 'party') {
      summary.textContent = (nearby ? 'Похожие туры' : 'Варианты туров') + ' · ' + party(plan);
      return;
    }
    const label = nearby ? 'Похожие туры' : count === totalHotels ? 'Туры' : offerLabel(count);
    let price = summary.querySelector('a');
    if (!price) {
      price = document.createElement('a');
      summary.replaceChildren(document.createTextNode(''), price, document.createTextNode(''));
    }
    const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
    setText(price, (count > 1 ? 'от ' : '') + livePrice(cheapest));
    // This fare can belong to a hotel many pages away. Return to the summary.
    price.href = tourURL(cheapest, 'results');
    price.onclick = () => {
      if (cheapest.priceBasis === 'party') rememberOfferAges(group(), [cheapest]);
    };
    price.title = 'Открыть тур в ' + hotelTitle(cheapest.hotel);
    const basis = group().standard ? ' за двоих' : plan.adults + plan.kids === 1 ? ' за одного' : ' за всех · ' + party(plan);
    setText(price.previousSibling, count > 1 ? label + ' ' : '');
    setText(price.nextSibling, basis);
  }

  const directoryCard = live && one(live, '[data-directory-card]');
  function fillHotel(card, offer, stay) {
    const photo = one(card, 'img');
    const media = one(card, '.stay-image');
    const sources = [...new Set([stay?.pic, ...hotelPhotosFor(offer)].filter(Boolean))];
    const destinationImage = offer.country === 'Турция' && resortNames(offer).includes('Стамбул')
      ? '/assets/istanbul.webp' : destinationImages.get(offer.country);
    const place = tourvisorPlace(offer);
    const stars = one(card, '.stay-stars');
    const category = tourvisorHotelStars(offer);
    stars.textContent = '★'.repeat(category);
    stars.setAttribute('aria-label', 'Звёзд — ' + category);
    stars.hidden = !category;
    one(card, '[data-location]').textContent = place;
    one(card, '[data-location]').insertAdjacentHTML('afterbegin', countryFlag(offer.country));
    one(card, 'h3 [data-view]').textContent = hotelTitle(offer.hotel);
    const badge = one(media, '.pl-destination-badge');
    const fallback = '/assets/wing.webp';
    const setImage = (src, label, alt = '') => {
      photo.src = src;
      photo.alt = alt;
      badge.textContent = label;
    };
    let nextPhoto = 0;
    function showNext() {
      if (nextPhoto < sources.length) return setImage(sources[nextPhoto++], 'Фото отеля', hotelTitle(offer.hotel));
      if (card.hasAttribute('data-hotel-only')) {
        photo.onerror = null;
        media.hidden = true;
        card.classList.add('pl-without-media');
        return;
      }
      if (destinationImage && destinationImage !== fallback && nextPhoto++ === sources.length)
        return setImage(destinationImage, 'Иллюстрация направления');
      photo.onerror = null;
      setImage(fallback, 'Иллюстрация поездки');
    }
    photo.onerror = showNext;
    showNext();
    photo.hidden = false;
    return place;
  }

  function hotelOnlyCard({ offer, stay }) {
    const item = document.createElement('li');
    const card = directoryCard.content.firstElementChild.cloneNode(true);
    const place = fillHotel(card, offer, stay);
    const details = one(card, '[data-card-details]');
    details.textContent = tourHotelDescription(offer);
    details.hidden = !details.textContent;
    if (stay) {
      const detailsLink = one(card, '[data-directory-link]');
      const p = params();
      p.set('plan', 'hot');
      detailsLink.href = link(stay.url, p);
      detailsLink.hidden = false;
    }
    const inquire = one(card, '[data-inquire]');
    inquire.onclick = () => window.quoteTour([hotelTitle(offer.hotel) + ' · ' + place]);
    item.append(card);
    return item;
  }

  function liveTourCard({ offer }) {
    const item = document.createElement('li');
    item.id = offer.id;
    const card = liveCard.content.firstElementChild.cloneNode(true);
    const travellers = group();
    const byRequest = !travellers.standard && offer.priceBasis !== 'party';
    tourSelection.connect(one(card, '[data-pick]'), offer, travellers);
    const place = fillHotel(card, offer);
    const photo = one(card, 'img');
    const links = all(card, '[data-view]');
    const flightName = tourvisorFlightName(offer.flight);
    const originLabel = travellers.origin === 'Бишкек' ? 'Из Бишкека' : 'Вылет · ' + travellers.origin;
    one(card, '[data-flight]').textContent = byRequest && travellers.origin !== 'Бишкек'
      ? travellers.origin + ' · вылет по запросу' : originLabel + (flightName ? ' · ' + flightName.toLowerCase() + ' рейс' : '');
    one(card, '[data-stay]').textContent = displayDate(offer.departureDate, true) + ' · ' + offerDuration(offer);
    const details = one(card, '[data-card-details]');
    details.textContent = [tourvisorMealName(offer), !byRequest && offer.room].filter(Boolean).join(' · ');
    details.hidden = !details.textContent;
    one(card, '[data-live-price]').textContent = byRequest ? 'Цена по запросу' : livePrice(offer);
    one(card, '[data-fare-party]').textContent = travellers.standard ? 'за двоих' : party(travellers);
    if (byRequest) one(card, '[data-inquire]').lastChild.textContent = 'Узнать цену';
    one(card, '[data-inquire]').onclick = () => window.quoteTour([offer.hotel + ' · ' + place], offer);
    const share = one(card, '[data-send-link]');
    share.setAttribute('aria-label', 'Поделиться туром в ' + offer.hotel);
    share.onclick = () => sendLink('', offer);
    for (const slot of links) {
      const link = document.createElement('a');
      link.className = slot.className;
      link.href = tourURL(offer, 'hotel');
      rememberOffer(link, offer);
      if (slot.contains(photo)) link.setAttribute('aria-label', 'Подробнее о туре в ' + hotelTitle(offer.hotel));
      link.append(...slot.childNodes);
      slot.replaceWith(link);
    }
    item.append(card);
    return item;
  }
  // Keep loaded photos and interactive elements when a poll adds more hotels.
  // Expiry is always rechecked against the latest snapshot in currentLiveOffer.
  const liveRows = new WeakMap();
  function patchLiveRows(list, rows) {
    const current = new Map(Array.from(list.children, item => [item.id || liveRows.get(item).hotel, item]));
    const context = [pageURL(livePage), group()];
    const next = rows.map(row => {
      const { observedAt, expiresAt, ...fields } = row.offer;
      const fingerprint = JSON.stringify([context, fields]);
      const key = row.hotelOnly ? liveHotelKey(row.offer) : fields.id;
      const item = current.get(key);
      if (item && liveRows.get(item).fingerprint === fingerprint) {
        current.delete(key);
        return item;
      }
      const added = row.hotelOnly ? hotelOnlyCard(row) : liveTourCard(row);
      liveRows.set(added, { fingerprint, hotel: liveHotelKey(row.offer) });
      return added;
    });
    for (const item of current.values()) item.remove();
    next.forEach((item, index) => {
      if (item !== list.children[index]) list.insertBefore(item, list.children[index] || null);
    });
  }
  // Price sorting may insert hotels above the one being read, even across a
  // page boundary. Remember its position only for automatic background updates.
  function liveAnchor(list) {
    if (!list.children.length || modal.open) return;
    const items = [...list.children];
    const focused = document.activeElement;
    const item = items.find(row => row.contains(focused)) ||
      (list.getBoundingClientRect().top < 0 && items.find(row => row.getBoundingClientRect().bottom > 0));
    if (!item) return;
    const top = item.getBoundingClientRect().top;
    return { hotel: liveRows.get(item).hotel, top, control: all(item, 'button, a').indexOf(focused) };
  }
  function restoreAnchor(list, anchor) {
    const item = Array.from(list.children).find(row => liveRows.get(row).hotel === anchor.hotel);
    if (anchor.control >= 0) {
      const target = item && all(item, 'button, a')[anchor.control];
      (target || get('[data-total]')).focus({ preventScroll: true });
    }
    if (item && anchor.top < innerHeight) {
      const delta = item.getBoundingClientRect().top - anchor.top;
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' });
    } else if (!item && (list.hidden || anchor.control >= 0 || list.getBoundingClientRect().bottom < 0)) {
      results.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }
  let paginationKey;
  function pageControls(count) {
    const key = [count, pageURL(livePage)].join('|');
    if (paginationKey === key) return;
    paginationKey = key;
    const nav = one(live, '[data-live-pages]');
    nav.hidden = count <= 1;
    nav.replaceChildren();
    if (nav.hidden) return;

    const go = (page, label, text, edge = false) => {
      const control = document.createElement(page === livePage || page < 1 || page > count ? 'span' : 'a');
      control.textContent = text;
      control.className = edge ? 'pl-page-edge' : 'pl-page-number';
      if (page === livePage) {
        control.setAttribute('aria-current', 'page');
        control.setAttribute('aria-label', label);
      } else if (control.tagName === 'A') {
        control.href = pageURL(page);
        control.setAttribute('aria-label', label);
        control.onclick = (event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
          event.preventDefault();
          livePage = page;
          history.pushState(null, '', control.href);
          renderLive(true);
          get('[data-total]').focus({ preventScroll: true });
          results.scrollIntoView({ block: 'start' });
        };
      } else {
        control.setAttribute('aria-hidden', 'true');
        control.classList.add('is-unavailable');
      }
      nav.append(control);
    };
    go(livePage - 1, 'Предыдущая страница', '‹', true);
    const steps = count <= 5 ? Array.from({ length: count }, (_, n) => n + 1) :
      [...new Set([1, livePage - 1, livePage, livePage + 1, count])]
        .filter((page) => page >= 1 && page <= count);
    let previous = 0;
    for (const page of steps) {
      if (page - previous === 2) go(previous + 1, 'Страница ' + (previous + 1), previous + 1);
      if (page - previous > 2) {
        const gap = document.createElement('span');
        gap.textContent = '…';
        gap.className = 'pl-page-gap';
        gap.setAttribute('aria-hidden', 'true');
        nav.append(gap);
      }
      go(page, 'Страница ' + page, page);
      previous = page;
    }
    go(livePage + 1, 'Следующая страница', '›', true);
  }

  // Keep the catalogue usable during a search. Only results from the latest
  // set of parameters can replace it, and only until their own expiry time.
  let quotes = { offers: [] };
  // Reuse the same validated snapshot for the cards, filters and coverage.
  // Refresh it when the feed, day, requested window or first expiry changes.
  let market, serverCatalog, serverPage, requestCatalog;
  // Cross-source IDs differ. An incoming price only supersedes a quote for
  // the same stay, not all verified dates or hotels in that destination.
  function fareKey(offer) {
    return JSON.stringify([offer.country, cityKey(tourHotelName(offer.hotel)),
      tourResorts(offer).map(cityKey).sort(), offer.departureDate, offer.nights,
      tourvisorMealName(offer), offer.room || '', offer.flight || '', offer.operator || '', offer.program || '']);
  }
  function catalogue(now, first) {
    const windowKey = [first, plan.from, plan.to, plan.min, plan.max].join('/');
    if (market && market.source === liveOffers && market.key === windowKey && now < market.until) return market;
    const rows = [], covered = new Set(), destinations = new Map();
    let until = Infinity;
    for (const offer of liveOffers || []) {
      if (!validLive(offer, now, first)) continue;
      rows.push(offer);
      destinations.set(offer.country, (destinations.get(offer.country) || 0) + 1);
      until = Math.min(until, Date.parse(offer.expiresAt));
      if ((!plan.from || (offer.departureDate >= plan.from && offer.departureDate <= plan.to)) &&
          offer.nights >= plan.min && offer.nights <= plan.max) covered.add(offer.country);
    }
    // Most renders need only the country list. Build the exact comparison
    // index once, only if a quote overlaps the two-adult catalogue.
    let fares;
    function represents(offer) {
      if (!covered.has(offer.country)) return false;
      fares ??= new Set(rows.map(fareKey));
      return fares.has(fareKey(offer));
    }
    market = { source:liveOffers, key:windowKey, until, rows, covered, destinations, represents };
    return market;
  }
  // A concurrent catalogue read may finish after a full price check. Block
  // only the outdated generation of a prepared fare, until its original TTL.
  const withdrawnPrepared = new Map();
  function currentFeed(rows) {
    const now = Date.now();
    for (const [id, prior] of withdrawnPrepared) if (prior.until <= now) withdrawnPrepared.delete(id);
    return !withdrawnPrepared.size ? rows : rows.filter(o => !o.prepared ||
      !withdrawnPrepared.has(o.id) || Date.parse(o.observedAt) > withdrawnPrepared.get(o.id).observed);
  }
  function reconcilePrepared(query, confirmed, first, started) {
    if (query.explore || query.departureCity !== 'Бишкек' || query.adults !== 2 ||
        query.ages?.length !== 0 || !liveOffers?.some(o => o.prepared && o.country === query.country)) return;
    // A flexible search checks only the provider's next 21 days and 6–14 nights.
    const from = Math.max(Date.parse(first) + 86400000, Date.parse(query.dateFrom) || 0);
    const to = Date.parse(query.dateTo) || from + 20 * 86400000;
    const min = query.nightsMin ?? (query.nightsMax ? Math.max(1, query.nightsMax - 10) : 6);
    const max = query.nightsMax ?? (query.nightsMin ? Math.min(28, query.nightsMin + 10) : 14);
    const hotel = query.hotel && cityKey(tourHotelName(query.hotel));
    const current = new Set(confirmed.map(o => fareKey(o) + '/' + o.price));
    let changed = false;
    for (const o of liveOffers) {
      if (!o.prepared || o.country !== query.country || Date.parse(o.observedAt) > started ||
          (hotel && cityKey(tourHotelName(o.hotel)) !== hotel) || o.nights < min || o.nights > max ||
          Date.parse(o.departureDate) < from || Date.parse(o.departureDate) > to ||
          current.has(fareKey(o) + '/' + o.price)) continue;
      withdrawnPrepared.set(o.id, { observed:Date.parse(o.observedAt), until:Date.parse(o.expiresAt) });
      changed = true;
    }
    if (changed) liveOffers = currentFeed(liveOffers);
    return changed;
  }
  function visibleOffers(active, now, first) {
    const feed = catalogue(now, first);
    const travellers = group();
    if (!travellers.standard) return active.length ? active : feed.rows;
    if (!active.length) return feed.rows;
    const rows = travellers.hotel ? feed.rows.filter(o =>
      cityKey(tourHotelName(o.hotel)) === cityKey(tourHotelName(travellers.hotel))) : feed.rows;
    if (rows.some(o => o.prepared)) {
      const updates = new Set(active.map(fareKey));
      const remaining = rows.filter(o => !o.prepared || !updates.has(fareKey(o)));
      const known = new Set(remaining.map(fareKey));
      return remaining.concat(active.filter(o => !known.has(fareKey(o))));
    }
    return rows.concat(active.filter(o => !feed.represents(o)));
  }
  const quoteInfo = get('.pl-quote-info');
  const quoteAction = get('[data-party-action]');
  const invite = get('.pl-invite');
  const roomPanel = get('[data-room-panel]');
  const defaultNote = get('.pl-note').textContent;
  function resetQuotes() {
    clearTimeout(quotes.timer);
    clearTimeout(quotes.waiting);
    clearTimeout(quotes.expiry);
    clearTimeout(quotes.cooldown);
    quotes.controller?.abort();
    quotes = { offers: [] };
  }
  function syncQuotes(now, first) {
    const selected = country.value || pendingCountry || '';
    const travellers = group();
    const feed = catalogue(now, first);
    const support = travellers.kids && typeof childAgeOptions!=='undefined' &&
      childAgeValues(travellers.ages,travellers.kids)?.filter(age=>age>15)
        .map(age=>childAgeOptions[travellers.origin]?.includes?.(age)===true);
    const key = JSON.stringify([selected, travellers, plan.from, plan.to, plan.min, plan.max,support]);
    // A day change refreshes the catalogue, but is not permission to repeat
    // a paused request. Keep its queue and deadline if the criteria still apply.
    const sameDay = quotes.first === first;
    const keepSearch = quotes.key === key && (sameDay || quotes.failed || quotes.blocked);
    const requestedResort = selected && travellers.standard ? (resort.value || pendingResort || '') : '';
    if (keepSearch && sameDay && quotes.feed === feed && quotes.directory === sourceCountries &&
        quotes.requestedResort === requestedResort) return;
    const destinations = selected ? [selected] : sourceCountries;
    const requestedHotel = selected && travellers.hotel && cityKey(tourHotelName(travellers.hotel));
    // The common catalogue refreshes on the server, including destinations
    // without a current price. Page changes never fan out into supplier jobs.
    const served = serverCatalog && travellers.standard && (serverPage ||
      (!selected && !plan.from && plan.min === 1 && plan.max === 365));
    const needed = served ? [] : !travellers.standard ? destinations : destinations.filter(name => {
      if (!feed.covered.has(name)) return true;
      // Prepared prices are a first page. Keep looking for this destination.
      if (selected && feed.rows.some(o => o.country === name && o.prepared)) return true;
      if (!requestedHotel && !requestedResort) return false;
      return !feed.rows.some(o => o.country === name &&
        (!requestedHotel || cityKey(tourHotelName(o.hotel)) === requestedHotel) &&
        (!requestedResort || tourResorts(o).some(place=>resortName(place).toLowerCase() === resortName(requestedResort).toLowerCase())) &&
        (!plan.from || (o.departureDate >= plan.from && o.departureDate <= plan.to)) &&
        o.nights >= plan.min && o.nights <= plan.max);
    });
    const missingFare = liveOffers !== undefined && needed.length > 0 && (!selected || sourceCountries.includes(selected));
    // A newly loaded catalogue may coincide with fresh exact-party quotes in
    // the server reserve. Renders, countdowns and filter changes don't poll it.
    if (keepSearch && sameDay && quotes.feed?.source !== feed.source) quotes.refreshReserve?.(needed);
    const meta = { key, first, feed, directory:sourceCountries, total:destinations.length,
      overview:!selected, requestedResort };
    if (keepSearch && sameDay && selected && (!travellers.standard || missingFare === quotes.missingFare)) {
      Object.assign(quotes,meta);
      return;
    }
    const config = tourQuotes.criteria(travellers, plan, selected, missingFare, needed);
    if (keepSearch && travellers.standard && !missingFare && quotes.extend && quotes.offers.some(o =>
        validLive(o, now, first) && !feed.represents(o))) {
      Object.assign(quotes,meta);
      quotes.extend([]);
      return;
    }
    // The asynchronous feed can add countries to the initial directory.
    // Reconcile the queue without discarding other pending or finished jobs.
    if (keepSearch && quotes.extend && config.queries && (!selected || !sameDay)) {
      Object.assign(quotes, meta);
      if (!selected) quotes.extend(config.queries);
      return;
    }
    resetQuotes();
    const run = quotes;
    Object.assign(run, config, meta, { missingFare });
    if (!config.queries || pendingDestination) {
      if (pendingDestination) run.key = null;
      return;
    }
    run.controller = new AbortController();
    const signal = run.controller.signal;
    // Read all destinations in one operation. A first-page cache miss
    // for a party can start one preview, never a queue of 25 searches.
    if (run.overview && tourQuotes.directory) {
      run.directoryOnly=true;
      run.cached=new Set();
      run.pending=new Set();
      run.unavailable=new Set();
      const parts=new Map();
      let generation=0;
      function watchPrices() {
        clearTimeout(run.expiry);
        run.offers=run.offers.filter(o=>validLive(o,Date.now(),today()));
        if (!run.offers.length) return;
        const until=Math.min(...run.offers.map(o=>Date.parse(o.expiresAt)));
        run.expiry=setTimeout(()=>{
          if (signal.aborted || run!==quotes) return;
          watchPrices();
          if (!run.busy) update(run.queries);
          renderLive(true,true);
        },Math.max(0,until-Date.now()+10));
      }
      const update=queries=>{
        const call=++generation;
        run.queries=queries;
        run.busy=true;
        const current=()=>!signal.aborted && run===quotes && call===generation;
        tourQuotes.directory(queries,signal).then(async result=>{
          if (signal.aborted || run!==quotes || call!==generation) return;
          parts.clear();
          for (const {country:name} of queries) {
            const rows=result.get(name)?.filter(o=>validLive(o,Date.now(),today()));
            if (rows?.length) parts.set(name,rows);
          }
          run.offers=[...parts.values()].flat();
          rememberOfferAges(group(),run.offers);
          if (run.offers.length || call!==1 || travellers.standard || travellers.hotel ||
              document.hidden || livePage!==1 || !queries.length || q.value || resort.value || pendingResort) return;
          const firstQuery = queries.find(item=>item.country==='ОАЭ') ||
            queries.find(item=>item.country==='Египет') || queries[0];
          if (!firstQuery.explore) return;
          const show=rows=>{
            if (!current()) return;
            run.offers=rows.filter(o=>o.country===firstQuery.country && validLive(o,Date.now(),today()));
            rememberOfferAges(group(),run.offers);
            watchPrices();
            renderLive(true,true);
          };
          const rows=await tourQuotes.search(firstQuery,signal,show);
          if (current()) show(rows);
        }).catch(()=>{}).finally(()=>{
          if (signal.aborted || run!==quotes || call!==generation) return;
          run.busy=false;
          watchPrices();
          renderLive(true,true);
        });
      };
      run.extend=queries=>{
        if (JSON.stringify(queries)!==JSON.stringify(run.queries)) update(queries);
      };
      run.refreshReserve=()=>{ if (!run.busy) update(run.queries); };
      update(run.queries);
      return;
    }
    run.pending = new Set();
    run.queue = [];
    run.unavailable = new Set();
    run.cached = new Set();
    const incomplete = new Set();
    const parts = new Map();
    const answered = new Set();
    const attempted = new Set();
    const countryUntil = new Map();
    let providerUntil = 0;
    // Check the whole matching cache independently of the two live workers.
    // Even a final empty result outranks a late response from this snapshot.
    function preview(queries, recovery = false) {
      if ((!run.overview && !recovery) || !tourQuotes.reserve || !queries.length) return;
      // A reserve read started before a live update or expiry must not
      // repopulate that country's newer snapshot, even if it is now empty.
      const requested = new Map(queries.map(q => [q.country,parts.get(q.country)]));
      tourQuotes.reserve(queries, signal).then(saved => {
        if (quotes !== run || signal.aborted) return;
        const active = new Set(run.queries.map(q => q.country));
        let changed = false;
        for (const [name, rows] of saved) {
          if (!requested.has(name) || requested.get(name) !== parts.get(name) ||
              !active.has(name) || answered.has(name) || !rows.length) continue;
          if (accept(name, rows)) {
            run.cached.add(name);
            changed = true;
          }
        }
        if (changed) renderLive(true, true);
      }).catch(() => {}); // Live prices remain independent of this optional read.
    }
    run.refreshReserve = needed => {
      if (!run.failed && !run.blocked) return;
      const eligible = new Set(needed);
      // reserveOnly accepts overview queries. Keep all original criteria and
      // skip hotel-specific searches, which this endpoint cannot represent.
      const missing = retryTargets().filter(q => eligible.has(q.country) && !q.hotel && !q.tourId &&
        !run.pending.has(q.country) && !answered.has(q.country) && !parts.get(q.country)?.length);
      preview(missing.map(q => ({...q, explore:true})), true);
    };
    function scheduleExpiry() {
      clearTimeout(run.expiry);
      if (!run.offers.length) return;
      const deadline = Math.min(...run.offers.map(o => Date.parse(o.expiresAt)));
      run.expiry = setTimeout(() => {
        if (quotes !== run) return;
        const first = today(), now = Date.now();
        for (const [name, rows] of parts) {
          const valid = rows.filter(o => validLive(o, now, first));
          if (valid.length === rows.length) continue;
          if (!valid.length && !run.pending.has(name) && (run.failed || run.overview)) {
            // Allow only a new reserve read on the next catalogue refresh.
            // A confirmed empty answer never expires through this branch.
            answered.delete(name);
            run.cached.delete(name);
            run.unavailable.add(name);
            run.failed = true;
          }
          parts.set(name, valid);
        }
        run.offers = [...parts.values()].flat();
        syncRetry();
        if (run.offers.length) scheduleExpiry();
        else if (!run.busy && !run.failed) {
          if (document.hidden) run.refreshOnReturn = true;
          else run.key = null;
        }
        renderLive(true, true);
      }, Math.max(0, deadline - Date.now() + 10));
    }
    function accept(name, rows) {
      if (quotes !== run || signal.aborted) return;
      // Each partial response is a complete snapshot for this country. Polls
      // can repeat it with a new client-side observation time.
      const before = parts.get(name) || [];
      if (rows.length === before.length && rows.every((row, i) =>
        JSON.stringify({ ...row, observedAt: undefined }) === JSON.stringify({ ...before[i], observedAt: undefined }))) return;
      rememberOfferAges(group(), rows);
      // A final empty result withdraws previous provisional offers for this country.
      parts.set(name, rows);
      run.offers = [...parts.values()].flat();
      scheduleExpiry();
      return true;
    }
    function pauseRetry(name, {retryAfter, scope}) {
      if (!(retryAfter > 0)) return;
      const until = Date.now() + retryAfter * 1000;
      if (scope === 'country') {
        countryUntil.set(name, Math.max(countryUntil.get(name) || 0, until));
        return;
      }
      providerUntil = Math.max(providerUntil, until);
      run.blocked = true;
      clearTimeout(run.timer);
    }
    function retryTargets() {
      const names = new Set(run.unavailable);
      if (run.blocked) for (const q of run.queue) names.add(q.country);
      return run.queries.filter(query => names.has(query.country));
    }
    const eligibleAt = query => Math.max(providerUntil, countryUntil.get(query.country) || 0);
    // A deadline only updates the button. Never restart a country in the
    // background, and never let one long delay hold back an earlier retry.
    function syncRetry() {
      clearTimeout(run.cooldown);
      const deadlines = retryTargets().map(eligibleAt);
      const now = Date.now();
      const waiting = deadlines.filter(until => until > now);
      run.failed = deadlines.length > 0;
      run.retryAt = run.failed ? Math.min(...deadlines) : 0;
      run.canContinue = run.blocked && run.queue.some(q => !attempted.has(q.country));
      run.nextRetryAt = waiting.length ? Math.min(...waiting) : 0;
      if (!waiting.length) return;
      run.cooldown = setTimeout(() => {
        if (quotes !== run || signal.aborted) return;
        syncRetry();
        renderQuoteNote();
      }, Math.min(run.nextRetryAt - now + 10, 2147483647));
    }
    async function checkCountry(query) {
      const name = query.country;
      const started = Date.now();
      let result = {};
      let preview;
      let pending = true;
      run.later = undefined;
      if (!query.explore && !query.dateFrom && !query.dateTo && !query.hotel &&
          tourQuotes.directory && tourQuotes.reserve) {
        // Let quick answers win. For a longer search, show confirmed
        // later departures from the local database without starting a job.
        const eligible = () => pending && !signal.aborted && quotes===run &&
          !document.hidden && !run.offers.length && livePage===1;
        preview = setTimeout(async ()=>{
          if (!eligible()) return;
          try {
            const later = {...query,dateFrom:shift(first,22),dateTo:shift(first,42)};
            const saved=await tourQuotes.reserve([{...later,explore:true}],signal);
            if (!eligible()) return;
            const rows=saved.get(name)?.filter(o=>validLive(o,Date.now(),today()));
            if (!rows?.length) return;
            run.later=later;
            if (accept(name,rows)) renderLive(true,true);
          } catch { /* The primary search is independent of this local read. */ }
        },420);
      }
      try {
        const search = criteria => tourQuotes.search(criteria, signal, partial => {
          if (signal.aborted) return;
          if (!partial.length && run.later && !criteria.dateFrom) return;
          if (partial.length && !criteria.dateFrom) run.later=undefined;
          answered.add(name);
          run.cached.delete(name);
          if (accept(name, partial)) renderLive(true, true);
        }, info => { result = info; });
        let rows = await search(query);
        pending=false;
        if (signal.aborted || run!==quotes) return;
        if (rows.length) run.later=undefined;
        else if (run.later && parts.get(name)?.length) {
          query=run.later;
          rows=parts.get(name).filter(o=>validLive(o,Date.now(),today()));
          // The first window does not establish completeness for these rows.
          result={...result,incomplete:true};
        }
        // Never shift a requested date or retry a refusal. With flexible
        // dates, one more window can cover less frequent departures.
        if (result.emptyWindow && !query.explore && !query.dateFrom && !query.dateTo &&
            !document.hidden && livePage===1 && !run.offers.length && !query.hotel) {
          query={...query,dateFrom:shift(first,22),dateTo:shift(first,42)};
          run.later=query;
          result={};
          rows=await search(query);
        }
        if (signal.aborted) return;
        answered.add(name);
        if (result.incomplete) incomplete.add(name);
        else incomplete.delete(name);
        if (result.cached) {
          run.unavailable.add(name);
          run.cached.add(name);
          pauseRetry(name, result);
        } else {
          run.unavailable.delete(name);
          run.cached.delete(name);
          countryUntil.delete(name);
        }
        const changed = quotes === run && travellers.standard && result.cached === false &&
          result.incomplete === false && !result.retryAfter && reconcilePrepared(query, rows, first, started);
        // Even an empty response can change the filter options.
        if (!accept(name, rows) && changed) run.offers = run.offers.slice();
      } catch (error) {
        if (signal.aborted) return;
        run.unavailable.add(name);
        if (parts.get(name)?.length) run.cached.add(name);
        pauseRetry(name, error);
      } finally {
        pending=false;
        clearTimeout(preview);
      }
      if (quotes !== run || signal.aborted) return;
      run.incomplete = incomplete.size > 0;
      run.pending.delete(name);
      syncRetry();
      pump();
      renderLive(true, true);
    }
    // Keep room for other visitors and for opening a tour while we search.
    // Also pace cache hits: two fast starts, then at most four new POSTs/s.
    let launches = 0, nextStart = 0;
    function pump() {
      clearTimeout(run.timer);
      if (signal.aborted) return;
      run.busy = run.pending.size > 0 || (!run.blocked && run.queue.length > 0);
      if (!run.busy) clearTimeout(run.waiting);
      if (run.blocked || document.hidden) return;
      while (run.pending.size < 2 && run.queue.length) {
        const delay = nextStart - Date.now();
        if (delay > 0) {
          run.timer = setTimeout(pump, delay);
          break;
        }
        const query = run.queue.shift();
        attempted.add(query.country);
        run.pending.add(query.country);
        if (++launches >= 2) nextStart = Date.now() + 250;
        void checkCountry(query);
      }
    }
    run.resume = pump;
    function start(queries) {
      if (!queries.length) return;
      preview(queries);
      run.busy = true;
      run.queue.push(...queries);
      clearTimeout(run.waiting);
      run.waiting = setTimeout(() => {
        if (quotes !== run || !run.busy) return;
        run.delayed = true;
        renderQuoteNote();
      }, 25000);
      run.timer = setTimeout(pump, 0);
    }
    function prioritize(queue) {
      // On manual resume, check every untouched country before retrying any
      // failures. A cache preview alone does not count as a live search.
      const back = tourToRestore && history.state?.liveCountry;
      const rank = q => q.country === back ? 0 : q.country === 'ОАЭ' ? 1 :
        q.country === 'Египет' ? 2 : run.feed.destinations.has(q.country) ? 3 : 4;
      // Feed volume is a scheduling hint only. It never supplies a party price.
      return queue.sort((a,b) => Number(attempted.has(a.country)) - Number(attempted.has(b.country)) ||
        rank(a) - rank(b) ||
        (run.feed.destinations.get(b.country) || 0) - (run.feed.destinations.get(a.country) || 0));
    }
    run.extend = queries => {
      const names = new Set(queries.map(q => q.country));
      const previous = new Set(run.queries.map(q => q.country));
      const added = queries.filter(q => !previous.has(q.country) &&
        !countryUntil.has(q.country) && !run.pending.has(q.country));
      run.queries = queries;
      run.queue = run.queue.filter(q => names.has(q.country));
      for (const set of [run.unavailable,run.cached,incomplete]) {
        for (const name of set) if (!names.has(name)) set.delete(name);
      }
      for (const name of countryUntil.keys()) if (names.has(name)) run.unavailable.add(name);
      run.incomplete = incomplete.size > 0;
      if (added.length && !run.blocked && !run.busy) start(added);
      else {
        preview(added);
        run.queue.push(...added);
      }
      prioritize(run.queue);
      syncRetry();
      pump();
    };
    // Only a deliberate retry starts more work after a refusal. Keep the
    // other countries and any still valid cached prices during that request.
    run.retry = () => {
      if (signal.aborted || run.busy || !run.failed || run.retryAt > Date.now()) return;
      const now = Date.now();
      const ready = retryTargets().filter(query => eligibleAt(query) <= now);
      if (!ready.length) return;
      run.delayed = false;
      run.blocked = false;
      run.queue = [];
      launches = nextStart = 0;
      start(prioritize(ready));
    };
    start(prioritize(run.queries.slice()));
  }
  function renderQuoteNote() {
    const travellers = group();
    get('.pl-note').textContent = travellers.standard ? defaultNote :
      'Вылет · ' + travellers.origin + ' · ' + party(plan) +
        (plan.kids && plan.ages ? ' · возраст детей — ' + plan.ages : '') + '. Стоимость и места подтвердит менеджер.';
    if (travellers.standard && !quotes.queries && !quotes.reason && !quotes.hotelOnly) {
      quoteInfo.hidden = true;
      invite.hidden = false;
      quoteInfo.classList.remove('is-checking');
      return;
    }
    const now = Date.now(), first = today();
    const priced = quotes.visiblePrice;
    const waiting = quotes.busy && quotes.delayed && !quotes.visiblePrice;
    const allCountries = !country.value && !pendingCountry;
    const overview = allCountries && quotes.queue;
    const checking = (priced ? 'Ищем ещё туры' : 'Проверяем цены') +
      (!allCountries && quotes.busy ? ' · ' + (country.value || pendingCountry) : '') + '.';
    const context = quotes.manualPreferences ? 'Условия тура учтём как пожелания, пока показываем только отели.' :
      quotes.directoryOnly ? '' : quotes.hotelOnly ?
      (!quotes.busy && !quotes.failed && !quotes.incomplete && !quotes.reason ? 'По выбранным условиям нет туров с ценой. Менеджер уточнит варианты.' : '') :
      priced ? (overview && !quotes.busy && !quotes.failed ? 'Выберите страну, чтобы увидеть больше вариантов.' : '') :
      !quotes.examples ? '' :
      quotes.reason ? 'Показываем примеры туров.' :
      quotes.busy ? 'Пока показываем примеры без цен.' :
      'Это примеры туров. Цену уточнит менеджер.';
    const cooling = quotes.retryAt > now;
    const cached = Array.from(quotes.cached || []).filter(name =>
      quotes.offers.some(o => o.country === name && validLive(o, now, first)));
    const missing = Array.from(quotes.unavailable || []).filter(name => !cached.includes(name) && !quotes.pending.has(name));
    const note = (names, message) => names.length ? (missing.length + cached.length > 2 ? message + ' для части стран' :
      allCountries ? names.join(' и ') + ' — ' + message.toLowerCase() : message) + '.' : '';
    const outstanding = overview && new Set([...quotes.queue.map(q => q.country), ...quotes.pending, ...quotes.unavailable]);
    const progress = overview ? 'Проверено стран — ' + Math.max(0, quotes.total - outstanding.size) + ' из ' + quotes.total + '.' : '';
    const hint = quotes.reason || (quotes.directoryOnly && !quotes.busy ?
      (priced ? 'Выберите страну, чтобы посмотреть все отели и варианты размещения.' :
        'Выберите страну, чтобы проверить цены для вашего состава.') :
      waiting ? 'Поиск продолжается. Можно передать параметры менеджеру.' : quotes.busy ? checking :
      quotes.incomplete && !quotes.failed ? 'Поиск завершён не полностью. Менеджер уточнит варианты.' : '');
    const retry = !quotes.busy && quotes.failed;
    const saved = retry && priced
      ? (cached.length ? 'Результаты последней проверки сохранены.' : 'Найденные варианты сохранены.')
      : note(cached, 'Цены из последней проверки');
    const groupPriceMissing = !travellers.standard && !cooling && !quotes.canContinue &&
      (travellers.kids > 0 || travellers.adults > 2);
    const failure = retry && !priced && !quotes.examples
      ? (groupPriceMissing ? 'Не удалось подтвердить цену для всей группы. Менеджер проверит варианты размещения.' :
        quotes.hotelOnly ? 'Цены временно недоступны.' : 'Менеджер уточнит стоимость и наличие мест.')
      : retry && quotes.canContinue ? '' : note(missing, 'Цены временно недоступны');
    let pause = '';
    if (retry && (cooling || quotes.nextRetryAt > now)) {
      // Use the visitor's local clock for the action, not Bishkek travel dates.
      const deadline = new Date(Math.ceil((cooling ? quotes.retryAt : quotes.nextRetryAt) / 1000) * 1000);
      const date = deadline.toDateString() === new Date(now).toDateString() ? '' :
        deadline.toLocaleDateString('ru-RU', {day:'numeric', month:'short'}) + ' ';
      const time = deadline.toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'});
      pause = (cooling ? 'Кнопка станет доступна ' : 'Часть стран можно проверить ') + date + 'в ' + time + '.';
    }
    const dates = priced && quotes.later ? 'Вылеты ' + period(quotes.later.dateFrom,quotes.later.dateTo,true) + '.' :
      priced && !travellers.standard && !plan.from ? 'Ближайшие 21 день.' : '';
    const nights = priced && !travellers.standard && plan.min === 1 && plan.max === 365 ? '6–14 ночей.' : '';
    const message = [progress, hint, saved, failure,
      pause, context, dates, nights,
      !priced && budgetLimit() && 'Бюджет передадим менеджеру.'].filter(Boolean).join(' ');
    const info = get('[data-party-info]');
    if (info.textContent !== message) info.textContent = message;
    quoteInfo.hidden = !message;
    quoteInfo.classList.toggle('is-checking', Boolean(quotes.busy));
    const action = quotes.action || (retry ? 'retry' : waiting || quotes.manualParty ? 'request' :
      allCountries && !quotes.reason ? 'country' : '');
    invite.hidden = action === 'request' && !quotes.examples && !quotes.visiblePrice;
    quoteAction.hidden = !action;
    quoteAction.disabled = action === 'retry' && cooling;
    quoteAction.textContent = ({ guests: quotes.invalidParty ? 'Изменить состав' : 'Указать возраст', country: 'Выбрать страну',
      dates: 'Изменить даты', nights: 'Изменить ночи', retry: quotes.canContinue ? 'Продолжить поиск' : 'Повторить поиск',
      request: quotes.manualParty ? 'Запросить расчёт' : 'Запросить подбор' })[action] || '';
    quoteAction.onclick = () => {
      if (action === 'retry') { quotes.retry(); renderLive(true, true); }
      else if (action === 'request') window.quoteTour();
      else get('[data-open="' + action + '"]').click();
    };
  }

  function restoreTour(list, representativeId) {
    if (!tourToRestore || (!representativeId && (liveOffers === undefined ||
        (tourToRestore.startsWith('quote-') && quotes.busy) || (liveFetchFailed && !list.children.length)))) return;
    const card = Array.from(list.children).find((item) => item.id === representativeId);
    tourToRestore = '';
    history.replaceState(null, '', pageURL(livePage));
    requestAnimationFrame(() => {
      if (card?.isConnected) {
        one(card, '.pl-links a').focus({ preventScroll: true });
        card.scrollIntoView({ block: 'center', behavior: 'instant' });
      } else {
        get('[data-total]').focus({ preventScroll: true });
        results.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    });
  }

  function renderLive(keep, background = false) {
    if (!live) return;
    const wasNumberedPage = !keep && livePage > 1;
    if (!keep) livePage = 1;
    const list = one(live, '[data-live-list]');
    const anchor = background && !tourToRestore && liveAnchor(list);
    const status = one(live, '[data-live-status]');
    const range = one(live, '[data-live-range]');
    const now = Date.now();
    const first = today();
    const query = cityKey(q.value);
    const stars = ticked('stars');
    const maxPrice = budgetLimit();
    const requestedResort = resort.value || pendingResort;
    if (requestCatalog?.()) {
      list.hidden = true;
      get('[data-total]').textContent = 'Загружаем туры';
      get('[data-live-summary]').hidden = range.hidden = quoteInfo.hidden = true;
      one(live, '[data-live-pages]').hidden = true;
      paginationKey = '';
      one(live,'[data-live-coverage]').hidden = status.hidden = true;
      renderFields();
      return;
    }
    syncQuotes(now, first);
    const page = serverPage;
    if (lastOptions !== quotes.offers) updateLiveOptions();
    const quoted = quotes.offers.filter(offer => validLive(offer, now, first));
    const examples = !group().standard && !quoted.length;
    const available = quotes.invalidParty ? [] : visibleOffers(quoted, now, first);
    const coverage = one(live, '[data-live-coverage]');
    const lastDeparture = plan.to && group().standard
      ? serverCatalog?.lastDeparture || available.reduce((last, offer) => (!country.value || offer.country === country.value) && offer.departureDate > last
        ? offer.departureDate : last, '')
      : '';
    coverage.hidden = !lastDeparture || lastDeparture >= plan.to;
    const coverageLabel = country.value ? 'Последний вылет по этому направлению в каталоге' : 'Последний вылет в каталоге';
    coverage.textContent = coverage.hidden ? '' : coverageLabel + ' — ' + displayDate(lastDeparture, true) + '.';
    const matching = available.filter((offer) => {
      if (legacyFeatures.length) return false;
      const destination = country.value || pendingCountry;
      if (!examples && maxPrice && offer.price > maxPrice) return false;
      if (meal.value && tourvisorMealName(offer) !== meal.value) return false;
      if (flight.value && tourvisorFlightName(offer.flight) !== flight.value) return false;
      return matchesHotel(offer, { destination, requestedResort, exactHotel, query, stars, chosen });
    });
    // In a manual enquiry a pair's fare can identify a hotel, never a
    // room, departure, or price for this family.
    const selection = quotes.manualParty ? {offers:[]} : selectLiveWindow(matching, plan);
    const destination = country.value || pendingCountry;
    // Only hotel attributes are known in the directory. Do not imply fares
    // satisfy budget, board, flight or amenity constraints that we cannot verify.
    const hotelFiltersOnly = !legacyFeatures.length && !meal.value && !pendingMeal && !flight.value;
    const showDirectory = !pendingDestination && !quotes.action && liveOffers !== undefined &&
      (quotes.manualParty || (hotelFiltersOnly && !maxPrice && (!selection.offers.length || (examples && quotes.failed)) &&
        (quotes.directoryOnly || quotes.failed || quotes.incomplete || destination || chosen || query || liveFetchFailed)));
    const directory = showDirectory ? directoryGroups(reserveHotels().concat(examples ? matching : []),
      { destination, requestedResort, exactHotel, query, stars, chosen }, selectedOrder) : [];
    quotes.hotelOnly = directory.length > 0;
    quotes.manualPreferences = quotes.manualParty && quotes.hotelOnly && !hotelFiltersOnly;
    const nearby = !quotes.hotelOnly && selection.mode === 'nearby';
    const priceOption = order.querySelector('[value="price"]');
    priceOption.disabled = examples || quotes.hotelOnly;
    order.querySelector('[value="date"]').disabled = quotes.hotelOnly;
    order.value = quotes.hotelOnly ? (['country','az','stars'].includes(selectedOrder) ? selectedOrder : 'az') :
      examples && (!selectedOrder || selectedOrder === 'price') ? 'date' :
      selectedOrder || (nearby || !params().size ? 'date' : 'price');
    renderFields();
    const groups = quotes.hotelOnly ? directory : groupLiveOffers(selection.offers, order.value);
    quotes.examples = !quotes.hotelOnly && examples && groups.length > 0;
    quotes.visiblePrice = !quotes.hotelOnly && !examples && groups.length > 0;
    renderQuoteNote();
    renderLiveChanges(nearby ? liveChanges(groups, plan) : []);
    if (roomPanel) {
      const primary = quotes.queries?.length===1 && destination && !quotes.busy && !quotes.visiblePrice &&
        !(quotes.retryAt > Date.now()) && !quotes.reason && !legacyFeatures.length ? quotes.queries[0] : null;
      const filters = {destination,requestedResort,exactHotel,query,stars,chosen};
      showRoomSearch(roomPanel, primary, [filters,meal.value,flight.value,maxPrice], offer =>
        (!meal.value || tourvisorMealName(offer)===meal.value) &&
        (!flight.value || tourvisorFlightName(offer.flight)===flight.value) && matchesHotel(offer,filters),maxPrice,offerDuration);
    }
    if (nearby || quotes.hotelOnly) coverage.hidden = true;
    list.hidden = !groups.length;
    const totalHotels = page?.total ?? groups.length;
    const pages = Math.max(1, Math.ceil(totalHotels / livePageSize));
    // Returning from any offer goes to its hotel, even if the cheapest offer
    // or the page number changed when the feed refreshed.
    const restoredIndex = tourToRestore ? groups.findIndex(({ offer, alternatives }) =>
      offer.id === tourToRestore || alternatives.some((item) => item.id === tourToRestore)) : -1;
    if (page) livePage=page.page;
    else if (restoredIndex >= 0) livePage = Math.floor(restoredIndex / livePageSize) + 1;
    if (!page && anchor) {
      const index = groups.findIndex(row => liveHotelKey(row.offer) === anchor.hotel);
      if (index >= 0) livePage = Math.floor(index / livePageSize) + 1;
    }
    const unavailable = !groups.length && !quoted.length && (liveOffers === undefined || (liveFetchFailed && !available.length));
    if (!unavailable && !(quotes.busy && !quoted.length && tourToRestore.startsWith('quote-'))) livePage = Math.min(livePage, pages);
    renderLiveSummary(groups, nearby, unavailable, page);
    const url = pageURL(livePage);
    if (url !== location.pathname + location.search) {
      if (wasNumberedPage) history.pushState(null, '', url);
      else history.replaceState(null, '', url);
    }
    const offset = (livePage - 1) * livePageSize;
    const end = Math.min(offset + livePageSize, totalHotels);
    range.hidden = pages <= 1;
    range.textContent = range.hidden ? '' :
      (offset + 1 === end ? 'Отель ' : 'Отели ' + money.format(offset + 1) + '–') +
      money.format(end) + ' из ' + money.format(totalHotels);
    pageControls(pages);
    status.hidden = !!groups.length || quotes.busy || quotes.action === 'guests' || quotes.failed || quotes.incomplete;
    status.textContent = status.hidden ? '' :
      unavailable && !liveFetchFailed ? 'Загружаем предложения…' :
      legacyFeatures.length ? 'В каталоге нет данных об этих удобствах. Уберите фильтр или уточните варианты у менеджера.' :
      ['Только прямой', 'С пересадкой'].includes(flight.value) ?
        'В каталоге нет данных для выбранного типа перелёта. Уберите фильтр или уточните рейс у менеджера.' :
      unavailable && !quotes.queries ? 'Цены сейчас недоступны. Напишите менеджеру, чтобы проверить варианты.' :
      'В каталоге нет цен по выбранным параметрам. Менеджер поможет подобрать варианты.';
    patchLiveRows(list, page ? groups : groups.slice(offset, offset + livePageSize));
    if (anchor) restoreAnchor(list, anchor);
    restoreTour(list, page?.restored || groups[restoredIndex]?.offer.id);
  }
  if (live) {
    window.addEventListener('popstate', () => {
      current = new URLSearchParams(location.search);
      plan = readPlan(current);
      livePage = readPage(current);
      hydrate();
      pendingCountry = !country.value ? current.get('country') : null;
      pendingResort = !resort.value ? current.get('resort') : null;
      pendingMeal = !meal.value ? current.get('meal') : null;
      if (liveOffers !== undefined) updateLiveOptions();
      render(true);
    });
    updateLiveOptions = () => {
      const now = Date.now();
      const first = today();
      lastOptions = quotes.offers;
      const active = quotes.offers.filter(o => validLive(o, now, first));
      const fresh = visibleOffers(active, now, first);
      const choices = (values) => [...new Set(values)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ru'));
      const refreshSelect = (select, values, selected) => {
        const names = choices(values);
        if (selected && !names.includes(selected)) names.push(selected);
        if (select.options.length !== names.length + 1 ||
            names.some((name, index) => select.options[index + 1].value !== name)) {
          select.replaceChildren(select.options[0], ...names.map((name) => new Option(name, name)));
        }
        select.value = selected;
      };
      refreshSelect(country, [...sourceCountries, ...active.map(o => o.country)],
        country.value || pendingCountry || '');
      const facets=serverCatalog?.facets;
      refreshSelect(meal, fresh.map(tourvisorMealName).concat(facets?.meals || []), meal.value || pendingMeal || '');
      refreshSelect(flight, fresh.map(o=>tourvisorFlightName(o.flight)).concat(facets?.flights || []), flight.value);
      const selected = resort.value || pendingResort;
      liveResorts = new Map(Object.entries(facets?.resorts || {}).map(([name,values])=>[name,new Set(values)]));
      for (const offer of fresh.concat(reserveHotels(), skyTicketHotels.map(h => ({country:h.country, destination:h.resort})))) {
        if (!liveResorts.has(offer.country)) liveResorts.set(offer.country, new Set());
        for (const name of resortNames(offer)) liveResorts.get(offer.country).add(name);
      }
      updateResorts(selected);
      if (modal.open) refreshPicker?.();
    };
    let expiryTimer;
    let nextExpiry = Infinity;
    function scheduleLiveExpiry() {
      clearTimeout(expiryTimer);
      const now = Date.now();
      const first = today();
      nextExpiry = (liveOffers || []).reduce((deadline, offer) => validLive(offer, now, first)
        ? Math.min(deadline, Date.parse(offer.expiresAt)) : deadline, Infinity);
      if (serverPage) nextExpiry=Math.min(nextExpiry,serverPage.until);
      if (Number.isFinite(nextExpiry)) {
        expiryTimer = setTimeout(expireLiveIfDue, Math.min(nextExpiry - now, 2_147_483_647));
      }
    }
    function expireLiveIfDue() {
      if (Date.now() >= nextExpiry) {
        if (serverPage) {
          serverPage = null;
          displayed = '';
          clearTimeout(expiryTimer);
          renderLive(true,true);
          return;
        }
        updateLiveOptions();
        renderLive(true, true);
      }
      scheduleLiveExpiry();
    }
    const refreshInterval = 60000;
    let lastAttempt = -Infinity, displayed = '', loading = '', sequence = 0;
    let debounce;
    function pageRequest() {
      const parameters=params(), destination=country.value || pendingCountry;
      const query=destination?{country:destination}:{};
      let mode='tours';
      if (!group().standard) {
        // Only a price-free hotel directory is required while the exact
        // party search is pending. Passenger information is never in the URL.
        query.examples='1';
      } else if (!chosen && !pendingDestination && !legacyFeatures.length) {
        mode='page';
        for (const name of ['resort','q','exactHotel','meal','flight','budget','from','to','min','max']) {
          if (parameters.has(name)) query[name]=parameters.get(name);
        }
        const categories=parameters.getAll('stars');
        if(categories.length) query.stars=categories.join(',');
        query.order=selectedOrder || (parameters.size?'price':'date');
        query.size=String(livePageSize);
        if(livePage>1) query.page=String(livePage);
      }
      const key=JSON.stringify([mode,query]);
      if(mode==='page' && tourToRestore.startsWith('tourvisor-')) query.restore=tourToRestore;
      return {mode,query,key};
    }
    requestCatalog = () => {
      const next=pageRequest();
      if (next.key===displayed) {
        if (loading && loading!==displayed) {
          ++sequence;
          clearTimeout(debounce);
          loading='';
          // The cancelled request cleared the displayed page's expiry timer.
          // Reuse the original deadlines when the visitor restores its filters.
          scheduleLiveExpiry();
        }
        return false;
      }
      if (loading !== next.key) {
        clearTimeout(expiryTimer);
        resetQuotes();
        refreshLive(true,next);
      }
      return true;
    };
    async function refreshLive(force = false, next = pageRequest()) {
      if (document.hidden || loading===next.key || (!force && displayed===next.key && Date.now()-lastAttempt<refreshInterval)) return;
      const request=++sequence;
      lastAttempt=Date.now();
      loading=next.key;
      clearTimeout(debounce);
      if (document.activeElement===q && next.query.q && !next.query.exactHotel) {
        await new Promise(resolve=>{debounce=setTimeout(resolve,170);});
        if (request!==sequence) return;
      }
      try {
        const feed=await loadTourFeed(next.mode,next.query);
        if (request!==sequence) return;
        liveOffers = currentFeed(tourFeedOffers(feed));
        serverCatalog = feed.serverCatalog ? feed : null;
        const page=serverCatalog?.pageInfo;
        serverPage = page && page.until>Date.now() && liveOffers.length===feed.offers.length &&
          page.cheapest && validLive(page.cheapest,Date.now(),today()) ? page : null;
        if (serverPage) {
          if (quotes.controller) resetQuotes();
          livePage=serverPage.page;
        }
        sourceCountries = [...new Set([...tourFeedCountries(feed), ...liveOffers.map(o => o.country)])];
        liveFetchFailed = false;
      } catch {
        if (request!==sequence) return;
        liveFetchFailed = true;
        // Do not carry an old page into another search or past its expiry.
        if (displayed!==next.key || serverPage?.until<=Date.now()) {
          liveOffers=[];
          serverCatalog=serverPage=null;
        } else liveOffers??=[];
      } finally {
        if (request===sequence) loading='';
      }
      // Resolve older home links even if the remote feed is unavailable.
      const resolveFilters = pendingDestination || pendingResort || pendingMeal;
      if (pendingDestination) {
        const countryName = sourceCountries.concat(liveOffers.map((offer) => offer.country))
          .find((name) => cityKey(name) === cityKey(pendingDestination));
        if (countryName) {
          pendingCountry = countryName;
          q.value = '';
        } else {
          const key = cityKey(pendingDestination);
          const places = bookingPlaces(undefined, liveOffers, sourceCountries);
          const exact = matchingPlaces(places, key).filter(place => cityKey(place.label) === key);
          if (exact.length === 1) {
            pendingCountry = exact[0].country;
            pendingResort = exact[0].resort || null;
            q.value = exactHotel = exact[0].hotel || '';
          }
        }
        pendingDestination = '';
      }
      updateLiveOptions();
      pendingCountry = pendingMeal = null;
      if (country.value) pendingResort = null;
      if (resolveFilters) active();
      displayed=pageRequest().key;
      scheduleLiveExpiry();
      renderLive(true, true);
    }
    // Standard date changes are already routed through pageRequest().
    function watchBishkekDate() {
      setTimeout(() => {
        if (liveOffers !== undefined) {
          displayed='';
          renderLive(true, true);
        }
        watchBishkekDate();
      }, bishkekMidnight(shift(today(), 1)) - Date.now());
    }
    watchBishkekDate();
    const refreshIfDue = () => refreshLive();
    window.setInterval(refreshIfDue, refreshInterval);
    const reactivateLive = () => {
      if (document.hidden) return;
      quotes.resume?.();
      if (quotes.refreshOnReturn || (!quotes.busy && !quotes.failed && quotes.offers.length &&
          quotes.offers.every(o => !validLive(o, Date.now(), today())))) {
        resetQuotes();
        render(true);
      }
      if (Date.now() >= nextExpiry) expireLiveIfDue();
      refreshIfDue();
    };
    document.addEventListener('visibilitychange', reactivateLive);
    window.addEventListener('pageshow', reactivateLive);
  }
  function render(keep = false) {
    const { from, to, min, max } = plan;
    button('dates').textContent = from ? period(from, to) : 'Даты гибкие';
    button('nights').textContent = min === 1 && max === 365 ? 'Любое' : lengths(min, max);
    button('guests').textContent = party(plan);
    $all('[data-days]').forEach((b) =>
      b.setAttribute('aria-pressed', String(from === firstTourDay() && to === shift(from, +b.dataset.days - 1))),
    );
    active();
    renderLive(keep);
  }
  function expand(flag) {
    side.classList.toggle('is-open', flag);
    get('.pl-tune').setAttribute('aria-expanded', String(flag));
  }
  function showResults() {
    expand(false);
    results.scrollIntoView({ block: 'start' });
  }
  get('.pl-tune').onclick = () => {
    const on = !side.classList.contains('is-open');
    expand(on);
    if (on) side.scrollIntoView({ block: 'start' });
  };
  const findHotel = get('[data-find-hotel]');
  findHotel.onclick = () => {
    if (findHotel.hidden || !country.value || !canSend()) return;
    exactHotel = q.value = tourHotelName(q.value);
    chosen = pendingDestination = '';
    render();
    showResults();
  };
  q.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing && !findHotel.hidden) {
      event.preventDefault();
      findHotel.click();
    }
  });
  get('.pl-apply').onclick = () => {
    if (canSend()) showResults();
  };
  $all('[data-clear]').forEach(
    (b) =>
      (b.onclick = () => {
        for (const f of [resort, q, flight, meal, budget]) f.value = '';
        selectedOrder = '';
        for (const box of all(side, 'input:checked')) box.checked = false;
        chosen = '';
        legacyFeatures = [];
        pendingDestination = '';
        pendingCountry = pendingResort = pendingMeal = null;
        exactHotel = '';
        country.value = '';
        origin.value = 'Бишкек';
        rememberTourAges({ kids: 0 });
        plan = readPlan(new URLSearchParams());
        updateResorts();
        renderDates();
      }),
  );
  $all('[data-days]').forEach(
    (b) =>
      (b.onclick = () => {
        plan.from = firstTourDay();
        plan.to = shift(plan.from, +b.dataset.days - 1);
        renderDates();
      }),
  );
  country.onchange = () => {
    if (pendingDestination || exactHotel) q.value = '';
    exactHotel = pendingDestination = '';
    pendingCountry = pendingResort = null;
    chosen = '';
    resort.value = '';
    updateResorts();
    render();
  };
  order.onchange = () => {
    selectedOrder = order.value;
    render();
  };
  side.oninput = (e) => {
    if (e.target === resort) pendingResort = null;
    if (e.target === meal) pendingMeal = null;
    if (e.target === q) exactHotel = pendingDestination = '';
    if (e.target === resort || e.target === q) chosen = '';
    render();
  };
  search.onsubmit = (e) => {
    e.preventDefault();
    if (!canSend()) return;
    if (!tourPartyAllowed(plan)) return editGuests();
    quotes.retry?.();
    render();
    showResults();
  };
  render(true);
  if (location.hash === '#quote') history.replaceState(null, '', pageURL(livePage));
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      tourToRestore = detailReturnId();
      render(true);
    }
  });
})();
