(() => {
  'use strict';
  const planner = document.querySelector('[data-planner]');
  const atlas = document.querySelector('[data-countries]');
  if (!planner && !atlas) return;

  const now = today();
  const start = new Date(now);
  const year = start.getUTCFullYear(),
    first = start.getUTCMonth();
  const season = (n) => Math.floor(((n + 1) % 12) / 3);
  const params = new URLSearchParams(location.search);

  if (atlas) {
    const filter = atlas.querySelector('input');
    const empty = atlas.querySelector('.sc-empty');
    const cards = [...atlas.querySelectorAll('[data-nation]')];
    const tabs = [...atlas.querySelectorAll('[data-season]')];
    // Setting link.href makes the attribute absolute after the initial season.
    const calendarLinks = atlas.querySelectorAll('a[href^="/kalendar-turov/"]');
    const normalize = (value) =>
      value
        .toLowerCase()
        .replace(/[^\p{L}]/gu, '')
        .replaceAll('ё', 'е');
    function update() {
      const value = normalize(filter.value);
      for (const card of cards) {
        const terms = [
          card.dataset.nation,
          ...Array.from(card.querySelectorAll('.sc-locations a'), (a) => a.textContent),
        ];
        card.hidden = !terms.some((term) => normalize(term).includes(value));
      }
      empty.hidden = cards.some((el) => !el.hidden);
      const search = empty.querySelector('a');
      if (search) {
        const term = filter.value.trim().slice(0, 75);
        search.href = '/goryashchie-tury/' + (term ? '?destination=' + encodeURIComponent(term) : '');
      }
    }
    function select(id) {
      for (const tab of tabs) tab.setAttribute('aria-pressed', String(+tab.dataset.season === id));
      for (const tip of atlas.querySelectorAll('[data-tip]')) tip.hidden = +tip.dataset.tip !== id;
      const offset = Array.from({ length: 12 }, (_, n) => n).find((n) => season(first + n) === id);
      const month = iso(new Date(Date.UTC(year, first + offset, 1))).slice(0, 7);
      for (const link of calendarLinks) {
        const url = new URL(link.href);
        url.searchParams.set('month', month);
        link.href = url.href;
      }
    }
    filter.oninput = update;
    empty.querySelector('button').onclick = () => {
      filter.value = '';
      update();
      filter.focus();
    };
    tabs.forEach((tab) => (tab.onclick = () => select(+tab.dataset.season)));
    select(season(first));
    update();
    return;
  }

  const find = (s) => planner.querySelector(s);
  const country = find('[name=country]'),
    origin = find('[name=origin]'),
    resort = find('[name=resort]');
  const places = JSON.parse(planner.dataset.places);
  const poster = find('.sc-poster');
  const [guide, hotels] = poster.querySelectorAll('a');
  const months = find('.sc-month select');
  const [prev, next] = planner.querySelectorAll('[data-step]');
  const all = find('[data-all]'),
    days = find('.sc-days');
  const hint = find('.sc-period span');
  const detail = document.querySelector('[data-sc-open]');
  const action = find('.btn');
  const monthDate = (offset, day = 1) => new Date(Date.UTC(year, first + offset, day));
  const period = Array.from({ length: 18 }, (_, offset) => iso(monthDate(offset)).slice(0, 7));
  for (const [n, value] of period.entries()) {
    const label = monthName.format(monthDate(n)).replace(/\s*г\.$/, '');
    months.add(new Option(label[0].toUpperCase() + label.slice(1), value));
  }
  function restore(field, value) {
    if ([...field.options].some((opt) => opt.value === value)) field.value = value;
  }
  restore(origin, params.get('origin'));
  restore(country, params.get('country'));
  const valid = (v) =>
    /^\d{4}-\d\d-\d\d$/.test(v) &&
    v >= now &&
    period.includes(v.slice(0, 7)) &&
    Number.isFinite(Date.parse(v)) &&
    iso(new Date(v)) === v;
  let from = valid(params.get('from')) ? params.get('from') : '';
  let to = from && valid(params.get('to')) && params.get('to') >= from ? params.get('to') : '';
  restore(months, params.get('month') || from.slice(0, 7));
  const selected = () => places[country.selectedIndex];
  const limits = () => [
    months.selectedIndex === 0 ? now : months.value + '-01',
    iso(monthDate(months.selectedIndex + 1, 0)),
  ];
  function sync() {
    const [min, max] = limits();
    const query = new URLSearchParams({ country: country.value, origin: origin.value });
    if (resort.selectedIndex > 0) query.set('resort', resort.value);
    query.set('from', from || min);
    query.set('to', to || from || max);
    const month = months.options[months.selectedIndex].text;
    hint.textContent = from
      ? displayRange({ start: from, end: to && to !== from ? to : '' })
      : 'Выберите день или период вылета';
    if (from && !to && from < min)
      hint.textContent = 'Вылет с ' + displayDate(from) + ' · Выберите вторую дату';
    all.textContent = from ? 'Сбросить' : 'Весь месяц';
    action.href = '/goryashchie-tury/?' + query;
    if (!from) {
      query.delete('from');
      query.delete('to');
    } else if (!to) query.delete('to');
    query.set('month', months.value);
    if (detail) detail.href = '/kalendar-turov/?' + query;
    else history.replaceState(null, '', '/kalendar-turov/?' + query);
    for (const day of days.children) {
      day.classList.toggle('sc-middle', Boolean(from && to && day.value > from && day.value < to));
      day.setAttribute('aria-pressed', String(day.value === from || day.value === to));
    }
    poster.querySelector('h3').textContent = country.value + ' · ' + month.split(' ')[0].toLowerCase();
    poster.querySelector('p').textContent = selected().tips[season(first + months.selectedIndex)];
  }
  function paint() {
    const n = months.selectedIndex;
    prev.disabled = n === 0;
    next.disabled = n === period.length - 1;
    const count = monthDate(n + 1, 0).getUTCDate();
    const offset = (monthDate(n).getUTCDay() + 6) % 7;
    days.replaceChildren();
    for (let i = 1; i <= count; i++) {
      const day = document.createElement('button');
      day.type = 'button';
      day.value = iso(monthDate(n, i));
      day.textContent = i;
      day.disabled = day.value < now;
      if (i === 1) day.className = 'sc-offset-' + offset;
      if (day.value === now) day.setAttribute('aria-current', 'date');
      day.setAttribute('aria-label', displayDate(day.value, true));
      days.append(day);
    }
    sync();
  }
  function changeDestination() {
    const place = selected();
    resort.replaceChildren(...['Все курорты', ...place.resorts].map((r) => new Option(r, r)));
    poster.querySelector('img').src = '/assets/' + place.id + '.webp';
    guide.href = place.url;
    hotels.href = '/oteli/?country=' + encodeURIComponent(place.name);
  }
  changeDestination();
  restore(resort, params.get('resort'));
  country.onchange = () => {
    changeDestination();
    sync();
  };
  origin.onchange = resort.onchange = sync;
  months.onchange = () => {
    if ((to && (to < limits()[0] || from > limits()[1])) || from > limits()[1]) from = to = '';
    paint();
  };
  for (const button of [prev, next])
    button.onclick = () => {
      months.selectedIndex += Number(button.dataset.step);
      months.onchange();
    };
  days.onclick = (e) => {
    if (!e.target.matches('button') || e.target.disabled) return;
    const date = e.target.value;
    if (!from || to || date < from) {
      from = date;
      to = '';
    } else to = date;
    sync();
  };
  all.onclick = () => {
    if (from) from = to = '';
    else [from, to] = limits();
    sync();
  };
  paint();
})();
