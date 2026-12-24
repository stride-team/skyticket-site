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
  const cities = skyTicketHotels.map((h) => h.country);
  function landingQuery(t) {
    const q = new URLSearchParams();
    if (t.origin && t.origin !== 'Бишкек') q.set('origin', t.origin);
    if (t.dest && t.dest !== 'Пока выбираю') {
      const country = cities.find((c) => cityKey(c) === cityKey(t.dest));
      q.set(country ? 'country' : 'q', country || t.dest);
    }
    if (t.adults && t.adults !== 2) q.set('adults', t.adults);
    if (t.kids) q.set('kids', t.kids);
    if (valid(t.start) && t.start >= today()) {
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
  window.plannerLink = (t) => link('/podbor-tura/', landingQuery(t));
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
    params.delete('q');
    params.set('days', soon);
    const first = today(),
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
      const backTo = ref.get('plan') === 'hot' ? '/goryashchie-tury/' : '/podbor-tura/';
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
      box.innerHTML = `<div><a class="link">${icon('left')} Назад к подборке</a><span></span></div><a class="btn whatsapp">${icon('whatsapp')}Запросить этот тур</a>`;
      one(box, '.link').href = link(backTo, p);
      const [a, b] = [p.get('from'), p.get('to')];
      const dates = valid(a) && valid(b) && b >= a && a >= today() ? period(a, b) : 'Даты гибкие';
      const m = between(p.get('min'), 1, 365, 6);
      one(box, 'span').textContent = [
        dates,
        nights(m, between(p.get('max'), m, 365, Math.max(m, 14))),
        party({ adults: between(p.get('adults'), 1, 99, 2), kids: between(p.get('kids'), 0, 99, 0) }),
      ].join(' · ');
      p.set('hotel', activeHotel.id);
      one(box, '.btn').href = link(backTo, p) + '#quote';
      document.querySelector('.stay-note').after(box);
      const floating = document.querySelector('.stay-mobile-ask');
      if (floating) {
        floating.href = one(box, '.btn').href;
        floating.innerHTML = icon('whatsapp') + 'Запросить этот тур';
      }
      const heading = document.querySelector('#enquiry h2');
      if (heading) heading.textContent = 'Рассчитать другую поездку';
    }
    return;
  }
  const hot = root.dataset.tourPlanner === 'hot';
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
  const list = get('.pl-items:not([data-live-list])'),
    results = get('.pl-list');
  const button = (k) => get('[data-open="' + k + '"] strong');
  const cards = $all('[data-option]').map((el) => ({
    el,
    h: skyTicketHotels.find((h) => h.id === el.dataset.option),
  }));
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
  let size = 5,
    chosen = '';
  const setSelect = (node, v) => {
    node.value = [...node.options].some((o) => o.value === v) ? v : '';
  };
  function readPlan(params) {
    const first = today();
    let from = params.get('from'),
      to = params.get('to');
    const days = hot && [3, 7, 14].includes(+params.get('days')) ? +params.get('days') : 0;
    if (!valid(from) || days || (!hot && from < first)) {
      from = days ? first : '';
      to = days ? shift(first, days - 1) : '';
    } else if (hot && from < first && valid(to) && to >= first) {
      from = first;
    }
    if (!valid(to) || to < from || !from) to = from;
    const min = between(params.get('min'), 1, 365, hot ? 1 : 6);
    return {
      from,
      to,
      min,
      max: between(params.get('max'), min, 365, Math.max(min, hot ? 365 : 14)),
      adults: between(params.get('adults'), 1, 99, 2),
      kids: between(params.get('kids'), 0, 99, 0),
      ages: '',
    };
  }
  let plan = readPlan(current);
  let liveResorts = new Map();
  const resortKey = (name) => clean(name).toLowerCase();
  const sameResort = (a, b) => resortKey(a) === resortKey(b);
  function updateResorts(selected = resort.value) {
    if (hot) {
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
        resort.add(new Option(selected + ' — нет актуальных туров', selected));
      }
      setSelect(resort, currentName || selected);
      return;
    }
    for (const group of all(resort, 'optgroup')) {
      group.hidden = !!country.value && group.label !== country.value;
      group.disabled = group.hidden;
    }
    if (resort.value && resort.selectedOptions[0].parentElement.disabled) resort.value = '';
  }
  function hydrate() {
    const city = current.get('origin') || '';
    origin.value = /^[\p{L}][\p{L}\p{M} '‘’–.-]{0,49}$/u.test(city) ? city || 'Бишкек' : 'Бишкек';

    setSelect(country, current.get('country'));
    setSelect(resort, current.get('resort'));
    updateResorts(hot ? current.get('resort') || '' : undefined);
    q.value = clean(current.get('q') || '').slice(0, 75);
    setSelect(meal, current.get('meal'));
    const flightFilter = current.get('flight');
    if (hot && ['Только прямой', 'С пересадкой', 'Чартерный', 'Регулярный'].includes(flightFilter) &&
        ![...flight.options].some((option) => option.value === flightFilter)) {
      flight.add(new Option(flightFilter + ' — нет данных', flightFilter));
    }
    setSelect(flight, flightFilter);
    setSelect(order, current.get('order'));
    budget.value = between(current.get('budget'), 1, 999999999, '');
    for (const box of all(side, '[type=checkbox]'))
      box.checked = current.getAll(box.name).includes(box.value);
    chosen = skyTicketHotels.find((h) => h.id === current.get('hotel'))?.id || '';
  }
  hydrate();
  let pendingCountry = hot && !country.value ? current.get('country') : null;
  let pendingResort = hot && !resort.value ? current.get('resort') : null;
  let pendingMeal = hot && !meal.value ? current.get('meal') : null;
  const livePageSize = 20;
  const readPage = (query) => {
    const values = query.getAll('page');
    return values.length === 1 && /^[1-9]\d*$/.test(values[0])
      ? Math.min(Number(values[0]), Number.MAX_SAFE_INTEGER) : 1;
  };
  let livePage = hot ? readPage(current) : 1;
  function detailReturnId() {
    const id = location.hash.slice(1) || history.state?.liveTour;
    return /^tourvisor-[0-9a-f]{24}$/.test(id) ? id : '';
  }
  let tourToRestore = hot ? detailReturnId() : '';
  function pageURL(page) {
    const query = params();
    if (page > 1) query.set('page', page);
    return link(location.pathname, query);
  }
  const budgetLimit = () => budget.validity.valid ? Number(budget.value) : 0;
  function params() {
    const p = new URLSearchParams();
    const data = {
      origin: clean(origin.value) || 'Бишкек',
      country: country.value || pendingCountry,
      resort: resort.value || pendingResort,
      q: clean(q.value),
      meal: meal.value || pendingMeal,
      flight: flight.value,
      budget: budgetLimit(),
      order: order.value,
      hotel: chosen,
      from: plan.from,
      to: plan.to,
      min: plan.min,
      max: plan.max,
      adults: plan.adults,
      kids: plan.kids,
    };
    const defaults = { min: hot ? 1 : 6, max: hot ? 365 : 14, adults: 2, kids: 0, origin: 'Бишкек' };
    for (const [key, v] of Object.entries(data)) if (v && v !== defaults[key]) p.set(key, v);
    for (const k of ['stars', 'feature']) for (const v of ticked(k)) p.append(k, v);
    return p;
  }
  function summary(names = []) {
    const { from, to, min, max, ages } = plan;
    const stars = ticked('stars');
    const wants = [stars.length ? stars.join(' или ') + ' ★' : '', meal.value, ...ticked('feature')];
    const items = [
      hot ? 'Ищу горящий тур.' : 'Хочу подобрать тур.',
      names.length
        ? (names.length > 1 ? 'Сравните, пожалуйста, варианты:\n' : 'Отель — ') + names.join('\n')
        : '',
      'Вылет — ' + (clean(origin.value) || 'Бишкек'),
      !names.length && [country.value, resort.value, clean(q.value)].filter(Boolean).join(', '),
      (from ? 'Дата вылета — ' + period(from, to, true) : 'Даты вылета гибкие') +
        (hot && min === 1 && max === 365 ? '' : ', ' + nights(min, max)),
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
      modal.close();
    };
    modal.showModal();
    modal.scrollTop = 0;
  }
  const applyButton = '<button type="submit" class="btn">Готово</button>';
  let queueDateRefresh;
  function renderDates() {
    render();
    queueDateRefresh?.();
  }
  function editDates() {
    dialog(
      'Даты вылета',
      `<p>Укажите один день или период, когда можете вылететь.</p>
  <div class="pl-pair"><label>С<input required name="from" type="date"></label><label>По<input type="date" name="to"></label></div>
  <div class="pl-presets"><button type="button" data-week="0">Сегодня</button><button type="button" data-week="1">Завтра</button><button type="button" data-week="7">Ближайшие 7 дней</button></div>
  <button type="button" class="link" data-flex>Даты гибкие</button>${applyButton}`,
      () => {
        Object.assign(plan, { from: f.value, to: t.value || f.value });
        renderDates();
      },
    );
    const { from: f, to: t } = form.elements;
    f.min = today();
    f.value = plan.from;
    t.value = plan.to;
    t.min = f.value || today();
    f.oninput = () => {
      t.min = f.value || today();
      if (t.value < f.value) t.value = '';
    };
    all(form, '[data-week]').forEach(
      (b) =>
        (b.onclick = () => {
          const n = +b.dataset.week;
          f.value = n === 1 ? shift(today(), 1) : today();
          t.min = f.value;
          t.value = n === 7 ? shift(f.value, 6) : f.value;
        }),
    );
    one(form, '[data-flex]').onclick = () => {
      plan.from = '';
      plan.to = '';
      modal.close();
      renderDates();
    };
  }
  function editNights() {
    dialog(
      'Количество ночей',
      `${hot ? '<p>Укажите общую длительность тура, включая ночи в дороге.</p>' : ''}<div class="pl-pair"><label>От<input name="low" min="1" max="365" type="number" inputmode="numeric" required></label><label>До<input name="high" min="1" max="365" type="number" inputmode="numeric" required></label></div>
 <div class="pl-presets">${[3, 5, 7, 10, 14, 21].map((n) => '<button type="button" data-length="' + n + '">' + nights(n, n) + '</button>').join('')}</div>${applyButton}`,
      () => {
        plan.min = +low.value;
        plan.max = +high.value;
        render();
      },
    );
    const { low, high } = form.elements;
    low.value = plan.min;
    high.value = plan.max;
    high.min = plan.min;
    low.oninput = () => {
      high.min = low.value || 1;
      if (+high.value < +low.value) high.value = low.value;
    };
    all(form, '[data-length]').forEach(
      (b) =>
        (b.onclick = () => {
          low.value = high.value = high.min = b.dataset.length;
        }),
    );
  }
  function editGuests() {
    dialog(
      'Туристы',
      `<div class="pl-pair"><label>Взрослые<input name="adults" type="number" min="1" max="99" inputmode="numeric" required></label><label>Дети<input name="kids" type="number" min="0" max="99" inputmode="numeric" required></label></div>
 <label>Возраст детей на дату вылета<input name="ages" placeholder="Например, 4 и 7 лет" maxlength="70" autocomplete="off"></label>${applyButton}`,
      () => {
        Object.assign(plan, { adults: +a.value, kids: +k.value, ages: +k.value ? clean(ages.value) : '' });
        render();
      },
    );
    const { adults: a, kids: k, ages } = form.elements;
    a.value = plan.adults;
    k.value = plan.kids;
    ages.value = plan.ages;
    k.oninput = () => (ages.closest('label').hidden = !+k.value);
    k.oninput();
  }
  get('[data-open=dates]').onclick = editDates;
  get('[data-open=nights]').onclick = editNights;
  get('[data-open=guests]').onclick = editGuests;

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
      'Интересует горящий тур из Бишкека.',
      names[0],
      'Дата вылета — ' + displayDate(offer.departureDate, true),
      offerDuration(offer),
      '2 взрослых',
      offer.room,
      tourvisorMealName(offer),
      'Цена в каталоге — ' + livePrice(offer),
    ].filter(Boolean).join('\n') : summary(names);
    const question = hot
      ? 'Подскажите, пожалуйста, какие услуги входят в тур, есть ли места и сколько поездка стоит на всех.'
      : 'Подскажите, пожалуйста, наличие и итоговую стоимость на всех с перелётом.';
    const text = 'Здравствуйте, SkyTicket!\n' + request + '\n' + question;
    dialog(
      hot ? 'Заявка на горящий тур' : 'Запрос стоимости тура',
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
  function tourURL(offer, includeBack = false) {
    const params = new URLSearchParams({ id: offer.id });
    if (includeBack && location.pathname === '/goryashchie-tury/') {
      params.set('back', location.pathname + location.search);
    }
    return '/goryashchie-tury/tur/?' + params;
  }
  function sendLink(id, offer) {
    const p = params();
    if (hot && !id && !offer && livePage > 1) p.set('page', livePage);
    if (id) p.set('hotel', id);
    if (!p.get('country') && id) p.set('country', skyTicketHotels.find((h) => h.id === id).country);
    const address = location.origin + (offer ? tourURL(offer) : link(location.pathname, p));
    dialog(
      id || offer ? 'Поделиться туром' : 'Поделиться подборкой',
      `${offer ? '' : '<p>Ссылка сохранит отели, даты и параметры поиска. Возраст детей в ссылку не входит.</p>'}
 <input class="msg" readonly aria-label="${offer ? 'Ссылка на тур' : 'Ссылка на подборку'}">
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
  for (const { el, h } of cards) {
    one(el, '[data-inquire]').onclick = () =>
      window.quoteTour([h.name + ' · ' + h.country + ', ' + h.resort]);
    one(el, '[data-send-link]').onclick = () => sendLink(h.id);
  }
  get('[data-direct-quote]').onclick = () => window.quoteTour();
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
    if (chosen) chip(skyTicketHotels.find((h) => h.id === chosen).name, () => (chosen = ''));
    if (pendingResort && !resort.value) chip(pendingResort, () => (pendingResort = null));
    for (const f of [resort, q, meal, flight])
      if (f.value) chip(f.value, () => (f.value = ''));
    if (budgetLimit()) chip('до ' + budgetLimit() + ' сом', () => (budget.value = ''));
    for (const box of all(side, 'input:checked'))
      chip(box.value + (box.name === 'stars' ? ' ★' : ''), () => (box.checked = false));
  }
  const live = get('[data-live-tours]');
  const money = new Intl.NumberFormat('ru-KG');
  const livePrice = (offer) => money.format(offer.price) + ' сом';
  function resortNames(offer) {
    const candidates = Array.isArray(offer.resorts) ? offer.resorts : (offer.destination || '').split(',');
    const names = new Map();
    for (const value of candidates) {
      if (typeof value !== 'string') continue;
      const name = clean(value);
      const key = resortKey(name);
      if (!key || sameResort(name, offer.country) || /^(?:\d|до моря)/i.test(name) || names.has(key)) continue;
      names.set(key, name);
    }
    return [...names.values()];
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
  let liveFetchFailed = false;
  function currentLiveOffer(offer) {
    const now = Date.now();
    const first = today();
    return liveOffers?.some((current) => current.id === offer.id && current.price === offer.price && validLive(current, now, first));
  }
  const hotelTitle = (name) => name.replace(/\s+[1-5]\s*[*★]$/, '');
  const hotelKey = (name) => cityKey(hotelTitle(name));
  const exactHotels = new Map();
  for (const hotel of skyTicketHotels) {
    const key = hotel.country + ':' + hotelKey(hotel.name);
    exactHotels.set(key, exactHotels.has(key) ? null : hotel);
  }
  const liveCard = live && one(live, '[data-live-card]');
  const destinationImages = new Map(live ? [...one(live, '[data-live-destinations]').content.children]
    .map((item) => [item.dataset.country, item.dataset.image]) : []);

  function liveTourCard(offer) {
    const item = document.createElement('li');
    item.id = offer.id;
    const card = liveCard.content.firstElementChild.cloneNode(true);
    const editorialHotel = exactHotels.get(offer.country + ':' + hotelKey(offer.hotel));
    const photo = one(card, 'img');
    const media = one(card, '.stay-image');
    const matchedCard = editorialHotel && cards.find(({h}) => h.id === editorialHotel.id);
    const localPhotos = matchedCard ? JSON.parse(one(matchedCard.el, '.stay-image').dataset.photos) : [];
    const sourcePhoto = tourvisorPhoto(offer.image);
    const photos = sourcePhoto ? [[sourcePhoto, hotelTitle(offer.hotel)], ...localPhotos] : localPhotos;
    const hasPhotos = !!photos?.length;
    const destinationImage = offer.country === 'Турция' && resortNames(offer).includes('Стамбул')
      ? '/assets/istanbul.webp' : destinationImages.get(offer.country);
    const links = all(card, '[data-view]');
    const place = [offer.country, offer.destination].filter(Boolean).join(' · ');
    const stars = one(card, '.stay-stars');
    const category = tourvisorHotelStars(offer);
    stars.textContent = '★'.repeat(category);
    stars.setAttribute('aria-label', category + ' звёзд');
    stars.hidden = !category;
    one(card, '[data-location]').textContent = place;
    one(card, 'h3 [data-view]').textContent = hotelTitle(offer.hotel);
    const flightName = tourvisorFlightName(offer.flight);
    one(card, '[data-flight]').textContent = 'Из Бишкека' + (flightName ? ' · ' + flightName.toLowerCase() + ' рейс' : '');
    one(card, '[data-stay]').textContent = displayDate(offer.departureDate, true) + ' · ' + offerDuration(offer);
    const details = one(card, '[data-card-details]');
    details.textContent = [offer.room, tourvisorMealName(offer)].filter(Boolean).join(' · ');
    details.hidden = !details.textContent;
    one(card, '[data-live-price]').textContent = livePrice(offer);
    one(card, '[data-inquire]').onclick = () => window.quoteTour([offer.hotel + ' · ' + place], offer);
    const share = one(card, '[data-send-link]');
    share.setAttribute('aria-label', 'Поделиться туром в ' + offer.hotel);
    share.onclick = () => sendLink('', offer);
    for (const slot of links) {
      const link = document.createElement('a');
      link.className = slot.className;
      link.href = tourURL(offer, true);
      link.addEventListener('click', (event) => {
        if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
          history.replaceState({ ...history.state, liveTour: offer.id }, '');
        }
      });
      if (slot.contains(photo)) link.setAttribute('aria-label', 'Подробнее о туре в ' + hotelTitle(offer.hotel));
      link.append(...slot.childNodes);
      slot.replaceWith(link);
    }
    if (editorialHotel) {
      one(card, '[data-save]').dataset.save = editorialHotel.id;
      one(card, '[data-compare]').dataset.compare = editorialHotel.id;
    } else {
      one(card, '.stay-choices').remove();
    }
    const badge = one(media, '.pl-destination-badge');
    const fallback = '/assets/wing.webp';
    const setImageBadge = () => {
      const src = photo.getAttribute('src');
      const isFallback = src === fallback;
      const isDestination = src === destinationImage;
      const isSource = src === sourcePhoto;
      badge.hidden = !isFallback && !isDestination && !isSource;
      const counter = one(media, '.stay-badge:not(.pl-destination-badge)');
      if (counter) counter.hidden = !badge.hidden;
      badge.textContent = isFallback ? 'Иллюстрация поездки' : isDestination ? 'Иллюстрация направления' : 'Фото отеля';
    };
    photo.addEventListener('load', setImageBadge);
    photo.addEventListener('error', () => {
      const src = photo.getAttribute('src');
      if (src === fallback) return;
      if (src === sourcePhoto && localPhotos.length) {
        [photo.src, photo.alt] = localPhotos[0];
      } else {
        photo.src = src !== destinationImage && destinationImage ? destinationImage : fallback;
        photo.alt = '';
      }
      setImageBadge();
    });
    photo.src = hasPhotos ? photos[0][0] : destinationImage || fallback;
    photo.alt = hasPhotos ? photos[0][1] : '';
    photo.hidden = false;
    setImageBadge();
    if (hasPhotos && photos.length > 1) {
      media.dataset.photos = JSON.stringify(photos);
      one(media, '[data-picture-index]').textContent = '1 / ' + photos.length;
      window.initStayPhotoStrip(media);
    } else {
      one(media, '.stay-arrows').remove();
      one(media, '.stay-badge:not(.pl-destination-badge)').remove();
    }
    item.append(card);
    return item;
  }
  function pageControls(count) {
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

  function restoreTour(list) {
    if (!tourToRestore || liveOffers === undefined || (liveFetchFailed && !list.children.length)) return;
    const card = Array.from(list.children).find((item) => item.id === tourToRestore);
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

  function renderLive(keep) {
    if (!live) return;
    const wasNumberedPage = !keep && livePage > 1;
    if (!keep) livePage = 1;
    const list = one(live, '[data-live-list]');
    const status = one(live, '[data-live-status]');
    const range = one(live, '[data-live-range]');
    const now = Date.now();
    const first = today();
    const query = cityKey(q.value);
    const stars = ticked('stars');
    const maxPrice = budgetLimit();
    const requestedResort = resort.value || pendingResort;
    const available = (liveOffers || []).filter((offer) => validLive(offer, now, first));
    const isBishkekPair = cityKey(origin.value) === cityKey('Бишкек') && plan.adults === 2 && !plan.kids;
    const coverage = one(live, '[data-live-coverage]');
    const lastDeparture = plan.to && isBishkekPair
      ? available.reduce((last, offer) => (!country.value || offer.country === country.value) && offer.departureDate > last
        ? offer.departureDate : last, '')
      : '';
    coverage.hidden = !lastDeparture || lastDeparture >= plan.to;
    const coverageLabel = country.value ? 'Последний вылет по этому направлению в каталоге' : 'Последний вылет в каталоге';
    coverage.textContent = coverage.hidden ? '' : coverageLabel + ' — ' + displayDate(lastDeparture, true) + '.';
    const matching = available.filter((offer) => {
      if (!isBishkekPair) return false;
      if ((plan.from && offer.departureDate < plan.from) ||
          (plan.to && offer.departureDate > plan.to) || offer.nights < plan.min || offer.nights > plan.max) return false;
      if (country.value && offer.country !== country.value) return false;
      if (requestedResort && !resortNames(offer).some((name) => sameResort(name, requestedResort))) return false;
      if (query && !cityKey(offer.hotel).includes(query)) return false;
      if (maxPrice && offer.price > maxPrice) return false;
      if (meal.value && tourvisorMealName(offer) !== meal.value) return false;
      if (flight.value && tourvisorFlightName(offer.flight) !== flight.value) return false;
      if (stars.length && !stars.includes(String(tourvisorHotelStars(offer)))) return false;
      if (chosen) {
        const hotel = skyTicketHotels.find((h) => h.id === chosen);
        if (!hotel || hotel.country !== offer.country ||
            cityKey(hotel.name) !== cityKey(offer.hotel.replace(/\s+\d\s*[*★]$/, ''))) return false;
      }
      return true;
    }).sort((a, b) => (liveOrders[order.value]?.(a, b) || 0) || a.price - b.price || liveOrders.date(a, b) || a.id.localeCompare(b.id));
    const total = get('[data-total]');
    const countLabel = (count) => count + ' ' + { one: 'тур', few: 'тура', many: 'туров' }[plural.select(count)];
    const filtered = matching.length !== available.length;
    total.textContent = liveOffers === undefined || (liveFetchFailed && !available.length) ? 'Туры с ценами' :
      filtered ? 'Найдено ' + countLabel(matching.length) + ' из ' + available.length : countLabel(available.length);
    list.replaceChildren();
    list.hidden = !matching.length;
    const pages = Math.max(1, Math.ceil(matching.length / livePageSize));
    if (liveOffers !== undefined && !(liveFetchFailed && !available.length)) livePage = Math.min(livePage, pages);
    const url = pageURL(livePage);
    if (url !== location.pathname + location.search) {
      if (wasNumberedPage) history.pushState(null, '', url);
      else history.replaceState(null, '', url);
    }
    const offset = (livePage - 1) * livePageSize;
    range.hidden = !matching.length;
    range.textContent = matching.length
      ? 'Показано ' + (offset + 1) + '–' + Math.min(offset + livePageSize, matching.length) +
        ' из ' + matching.length : '';
    pageControls(pages);
    status.hidden = !!matching.length;
    status.textContent = liveOffers === undefined ? 'Загружаем предложения…' :
      !isBishkekPair ?
        'В каталоге есть цены для двух взрослых с вылетом из Бишкека. Для других вариантов напишите менеджеру.' :
      ['Только прямой', 'С пересадкой'].includes(flight.value) ?
        'В каталоге нет данных для выбранного типа перелёта. Уберите фильтр или уточните рейс у менеджера.' :
      liveFetchFailed ? 'Цены сейчас недоступны. Напишите менеджеру, чтобы проверить варианты.' :
      'В каталоге нет цен по выбранным параметрам. Менеджер поможет подобрать варианты.';
    for (const offer of matching.slice(offset, offset + livePageSize)) list.append(liveTourCard(offer));
    restoreTour(list);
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
    function updateLiveOptions() {
      const now = Date.now();
      const first = today();
      const fresh = liveOffers.filter((offer) => validLive(offer, now, first));
      const choices = (values) => [...new Set(values)].filter(Boolean).sort((a, b) => a.localeCompare(b, 'ru'));
      const refreshSelect = (select, values, selected) => {
        select.replaceChildren(select.options[0], ...choices(values).map((name) => new Option(name, name)));
        if (selected && ![...select.options].some((option) => option.value === selected)) {
          select.add(new Option(selected + ' — нет актуальных туров', selected));
        }
        select.value = selected;
      };
      refreshSelect(country, fresh.map((offer) => offer.country), country.value || pendingCountry || '');
      refreshSelect(meal, fresh.map(tourvisorMealName), meal.value || pendingMeal || '');
      refreshSelect(flight, fresh.map((offer) => tourvisorFlightName(offer.flight)), flight.value);
      const selected = resort.value || pendingResort;
      liveResorts = new Map();
      for (const offer of fresh) {
        if (!liveResorts.has(offer.country)) liveResorts.set(offer.country, new Set());
        for (const name of resortNames(offer)) liveResorts.get(offer.country).add(name);
      }
      updateResorts(selected);
    }
    let expiryTimer;
    let nextExpiry = Infinity;
    function scheduleLiveExpiry() {
      clearTimeout(expiryTimer);
      const now = Date.now();
      const first = today();
      nextExpiry = (liveOffers || []).reduce((deadline, offer) => validLive(offer, now, first)
        ? Math.min(deadline, Date.parse(offer.expiresAt)) : deadline, Infinity);
      if (Number.isFinite(nextExpiry)) {
        expiryTimer = setTimeout(expireLiveIfDue, Math.min(nextExpiry - now, 2_147_483_647));
      }
    }
    function expireLiveIfDue() {
      if (Date.now() >= nextExpiry) {
        updateLiveOptions();
        render(true);
      }
      scheduleLiveExpiry();
    }
    const refreshInterval = 5 * 60 * 1000;
    let lastAttempt = -Infinity;
    let loading = false;
    async function refreshLive(force = false) {
      if (document.hidden || loading || (!force && Date.now() - lastAttempt < refreshInterval)) return;
      loading = true;
      lastAttempt = Date.now();
      try {
        const response = await fetch(tourFeedURL(), {
          cache: 'no-cache',
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw new Error('Tourvisor feed unavailable');
        const { offers, pendingOffers } = await response.json();
        if (!Array.isArray(offers)) throw new Error('Invalid Tourvisor feed');
        const heldIds = new Set(Array.isArray(pendingOffers) ? pendingOffers.map((offer) => offer?.id) : []);
        liveOffers = offers.filter((offer) =>
          typeof offer?.id === 'string' && /^tourvisor-[0-9a-f]{24}$/.test(offer.id) && !heldIds.has(offer.id) &&
          offer.sourceId === 'tourvisor:' + offer.country && offer.priceBasis === 'two_adults' && offer.currency === 'KGS' &&
          Number.isFinite(offer.price) && offer.price > 0 && Number.isInteger(offer.nights) && offer.nights > 0 &&
          typeof offer.country === 'string' && !!offer.country.trim() &&
          typeof offer.hotel === 'string' && !!offer.hotel.trim() &&
          ['destination', 'room', 'meal'].every((field) => offer[field] == null || typeof offer[field] === 'string') &&
          valid(offer.departureDate) &&
          Number.isFinite(Date.parse(offer.observedAt)) && Number.isFinite(Date.parse(offer.expiresAt))
        );
        liveFetchFailed = false;
      } catch {
        liveFetchFailed = true;
        liveOffers ??= [];
      } finally {
        loading = false;
      }
      updateLiveOptions();
      pendingCountry = pendingMeal = null;
      if (country.value) pendingResort = null;
      scheduleLiveExpiry();
      render(true);
    }
    let dateRefreshTimer;
    queueDateRefresh = () => {
      clearTimeout(dateRefreshTimer);
      dateRefreshTimer = setTimeout(() => refreshLive(true), 350);
    };
    function watchBishkekDate() {
      setTimeout(() => {
        if (liveOffers !== undefined) {
          updateLiveOptions();
          scheduleLiveExpiry();
          render(true);
        }
        watchBishkekDate();
      }, bishkekMidnight(shift(today(), 1)) - Date.now());
    }
    watchBishkekDate();
    const refreshIfDue = () => refreshLive();
    refreshIfDue();
    window.setInterval(refreshIfDue, refreshInterval);
    const reactivateLive = () => {
      if (document.hidden) return;
      if (Date.now() >= nextExpiry) expireLiveIfDue();
      refreshIfDue();
    };
    document.addEventListener('visibilitychange', reactivateLive);
    window.addEventListener('pageshow', reactivateLive);
  }
  function render(keep = false) {
    if (!keep) size = 5;
    const { from, to, min, max } = plan;
    const dates = from ? period(from, to) : 'Даты гибкие';
    const duration = nights(min, max);
    button('dates').textContent = dates;
    button('nights').textContent = hot && min === 1 && max === 365 ? 'Любое' : lengths(min, max);
    button('guests').textContent = party(plan);
    $all('[data-days]').forEach((b) =>
      b.setAttribute('aria-pressed', String(from === today() && to === shift(today(), +b.dataset.days - 1))),
    );
    const p = params();
    const url = link(location.pathname, p);
    if (!hot && url !== location.pathname + location.search) history.replaceState(null, '', url);
    const swap = new URLSearchParams(p);
    swap.delete('from');
    swap.delete('to');
    get('[data-swap]').href = link(hot ? '/podbor-tura/' : '/goryashchie-tury/', swap);
    if (hot) {
      get('.pl-none').hidden = true;
      get('.pl-next').hidden = true;
      list.hidden = true;
      active();
      renderLive(keep);
      return;
    }
    const features = ticked('feature'),
      stars = ticked('stars');
    if (meal.value.includes('всё включено') || meal.value === 'Всё включено') features.push('Всё включено');
    const matching = cards.filter(
      ({ h }) =>
        (!chosen || h.id === chosen) &&
        (!country.value || country.value === h.country) &&
        (!resort.value || h.resort.split(',')[0] === resort.value) &&
        (!stars.length || stars.includes(String(h.stars))) &&
        features.every((f) => h.features.includes(f)) &&
        window.hotelMatches(h, q.value),
    );
    if (order.value === 'stars') matching.sort((a, b) => b.h.stars - a.h.stars);
    if (order.value === 'az') matching.sort((a, b) => a.h.name.localeCompare(b.h.name));
    if (order.value === 'country') matching.sort((a, b) => a.h.country.localeCompare(b.h.country, 'ru'));
    for (const { el } of cards) el.hidden = true;
    matching.forEach(({ el, h }, index) => {
      el.hidden = index >= size;
      one(el, '[data-flight]').textContent = (clean(origin.value) || 'Бишкек') + ' → ' + h.country;
      one(el, '[data-stay]').textContent = dates + ' · ' + duration;
      const request = new URLSearchParams(p);
      request.set('plan', hot ? 'hot' : 'tour');
      if (from && from === to && min === max) {
        request.set('start', from);
        request.set('end', shift(from, min));
      }
      all(el, '[data-view]').forEach((a) => (a.href = link(h.url, request)));
      list.append(el);
    });
    const count = matching.length;
    get('[data-total]').textContent =
      count + ' ' + { one: 'отель', few: 'отеля', many: 'отелей' }[plural.select(count)];
    get('.pl-none').hidden = count > 0;
    get('.pl-next').hidden = count <= size;
    list.hidden = !count;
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
  get('.pl-apply').onclick = () => {
    if (canSend()) showResults();
  };
  $all('[data-clear]').forEach(
    (b) =>
      (b.onclick = () => {
        for (const f of [resort, q, flight, meal, budget, order]) f.value = '';
        for (const box of all(side, 'input:checked')) box.checked = false;
        chosen = '';
        if (hot) {
          pendingCountry = pendingResort = pendingMeal = null;
          country.value = '';
          origin.value = 'Бишкек';
          origin.setCustomValidity('');
          plan = readPlan(new URLSearchParams());
          updateResorts();
        }
        renderDates();
      }),
  );
  get('.pl-next').onclick = () => {
    const seen = size;
    size += 5;
    render(true);
    const card = all(list, 'article:not([hidden])')[seen];
    card?.querySelector('a')?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'start' });
  };
  $all('[data-days]').forEach(
    (b) =>
      (b.onclick = () => {
        plan.from = today();
        plan.to = shift(today(), +b.dataset.days - 1);
        renderDates();
      }),
  );
  country.onchange = () => {
    pendingCountry = pendingResort = null;
    chosen = '';
    resort.value = '';
    updateResorts();
    render();
  };
  origin.onfocus = () => origin.select();
  origin.oninput = () => {
    origin.setCustomValidity(
      /^[\p{L}][\p{L}\p{M} '‘’–.-]{0,49}$/u.test(clean(origin.value)) ? '' : 'Введите город вылета.',
    );
  };
  origin.onchange = () => {
    if (origin.validity.valid) render();
  };
  order.onchange = () => render();
  side.oninput = (e) => {
    if (e.target === resort) pendingResort = null;
    if (e.target === meal) pendingMeal = null;
    if (e.target === resort || e.target === q) chosen = '';
    render();
  };
  search.onsubmit = (e) => {
    e.preventDefault();
    if (!canSend()) return;
    render();
    showResults();
  };
  const directQuote = location.hash === '#quote';
  render(hot);
  if (directQuote && chosen) {
    history.replaceState(null, '', location.pathname + location.search);
    one(cards.find(({ h }) => h.id === chosen).el, '[data-inquire]').click();
  }
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      if (hot) tourToRestore = detailReturnId();
      render(true);
    }
  });
})();
