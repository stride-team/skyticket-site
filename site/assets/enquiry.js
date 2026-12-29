// Classic deferred script, loaded after site.js (shared Russian date and party formatting).
(() => {
  'use strict';

  const cities = departureCities;
  const countries = services.tour.choices.filter((name) => name !== 'Пока выбираю');
  const formatAmount = new Intl.NumberFormat('ru-KG', { maximumFractionDigits: 0 });
  const nights = { one: 'ночь', few: 'ночи', many: 'ночей' };
  const dayMs = 86_400_000;
  let sequence = 0;

  function isDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const time = Date.parse(value);
    return Number.isFinite(time) && iso(new Date(time)) === value;
  }

  function duration(start, end) {
    if (!isDate(start) || !isDate(end) || end <= start) return '';
    const count = (Date.parse(end) - Date.parse(start)) / dayMs;
    return count + ' ' + nights[plural.select(count)];
  }

  function initial(options) {
    const query = new URLSearchParams(location.search);
    const get = (key) => String(options[key] ?? query.get(key) ?? '').trim();
    const count = (key, fallback) => {
      const raw = get(key);
      return /^\d{1,2}$/.test(raw) && (key === 'kids' || +raw > 0) ? Number(raw) : fallback;
    };
    const start = isDate(get('start')) && get('start') >= today() ? get('start') : '';
    const end = start && isDate(get('end')) && get('end') > start ? get('end') : '';
    const origin = get('origin');
    const country = get('country');
    const mode = get('mode');
    return {
      start: end ? start : '',
      end,
      adults: count('adults', 2),
      kids: count('kids', 0),
      origin: validDepartureCity(origin) ? origin : cities[0],
      country: validDepartureCity(country) ? country : '',
      flight: options.accommodation ? mode === 'tour' : Boolean(options.hot) || mode !== 'hotel',
    };
  }

  function messageFor(values, names, hot) {
    const hotelOnly = values.mode === 'hotel';
    const subject = hot
      ? 'Ищу горящий тур.'
      : hotelOnly
        ? 'Подскажите стоимость проживания без перелёта.'
        : 'Подскажите стоимость тура с перелётом.';
    const lines = ['Здравствуйте, SkyTicket!', subject];
    if (names.length === 1) lines.push('Отель — ' + names[0]);
    if (names.length > 1) {
      lines.push('Хочу сравнить отели', ...names.map((name, i) => i + 1 + '. ' + name));
    }
    if (values.destination) lines.push('Куда — ' + clean(values.destination));
    if (!hotelOnly) lines.push('Вылет — ' + clean(values.departure));
    const stay = duration(values.start, values.end);
    lines.push(
      stay
        ? 'Проживание — ' + displayRange(values, true) + ', ' + stay
        : hot
          ? 'Рассмотрю ближайшие вылеты.'
          : 'Даты пока гибкие.',
    );
    lines.push(party({ adults: Number(values.adults), kids: Number(values.kids) }));
    if (Number(values.kids) && values.ages) lines.push('Возраст детей — ' + clean(values.ages));
    if (values.meal) lines.push('Пожелания по питанию — ' + values.meal);
    if (values.amount) lines.push('Бюджет на всех — ' + formatAmount.format(values.amount) + ' сом');
    if (values.extra?.trim()) lines.push('Пожелания — ' + clean(values.extra));
    lines.push('Уточните, пожалуйста, наличие и итоговую цену на всех.');
    return lines.join('\n');
  }

  function counter(id, name, label, min) {
    return `<div class="enq-field"><label for="${id}-${name}">${label}</label>
      <div class="enq-counter">
        <button type="button" aria-label="Уменьшить — ${label}">${icon('minus')}</button>
        <input id="${id}-${name}" type="number" name="${name}"
          inputmode="numeric" required min="${min}" max="99">
        <button type="button" aria-label="Увеличить — ${label}">${icon('plus')}</button>
      </div></div>`;
  }

  function mount(root, options, dialog) {
    const id = 'enq' + ++sequence;
    const prefs = initial(options);
    // A direct hotel visit starts with accommodation only. An explicit tour
    // from the directory keeps its flight and the option to change it.
    const accommodation = Boolean(options.accommodation) && !prefs.flight;
    const hot = !options.accommodation && Boolean(options.hot);
    const names = (options.names || []).map((name) => clean(String(name))).filter(Boolean);
    const planning = typeof options.onApply === 'function';
    const title = planning
      ? 'Даты и гости'
      : hot
        ? 'Горящий тур'
        : accommodation
          ? names.length > 1 ? 'Сравнить стоимость проживания' : 'Условия проживания'
          : names.length > 1 ? 'Сравнить стоимость' : 'Ваша поездка';
    const phone = root.dataset.phone || document.querySelector('a.chat')?.pathname.slice(1) || '996705685252';
    const find = (selector) => root.querySelector(selector);
    const headingId = id + '-title';
    root.classList.add('enq-card');
    // Only constant templates enter innerHTML. Names, locations and URL values are set as text.
    root.innerHTML = `
      <div class="enq-head">
        <h2 id="${headingId}" tabindex="-1"></h2>
        ${dialog ? '<button type="button" class="dismiss" aria-label="Закрыть">' + icon('close') + '</button>' : ''}
      </div>
      <form class="enq-form" aria-labelledby="${headingId}">
        <ul class="enq-names" hidden></ul>
        <div class="enq-toggle" role="group" aria-label="Тип поездки" ${hot || accommodation ? 'hidden' : ''}>
          <label><input type="radio" name="mode" value="tour"${accommodation ? ' disabled' : ''}><span>С перелётом</span></label>
          <label><input type="radio" name="mode" value="hotel"><span>Только отель</span></label>
        </div>
        ${
          names.length || planning
            ? ''
            : '<div class="enq-field">Куда<input name="destination" type="hidden"></div>'
        }
        <div class="enq-field">Город вылета<input name="departure" type="hidden"></div>
        <div class="enq-field">
          <div class="enq-stay">Заезд и выезд<span aria-live="polite"></span></div>
          <input name="start" type="hidden"><input name="end" type="hidden">
          <button class="sky-picker" type="button" data-enq-dates aria-haspopup="dialog">
            ${icon('cal')}<span class="sky-value"></span>${icon('down')}
          </button>
        </div>
        <div class="enq-pair">
          ${counter(id, 'adults', 'Взрослые', 1)}
          ${counter(id, 'kids', 'Дети', 0)}
        </div>
        <label class="enq-field" hidden>Возраст детей на дату заезда
          <input name="ages" maxlength="70" placeholder="Например, 3 и 7 лет">
        </label>
        <div class="enq-field">Питание
          <select name="meal" data-picker="Питание" aria-label="Питание">
            <option value="">Любое</option>
            <option>Без питания</option>
            <option>Завтраки</option>
            <option>Завтрак и ужин</option>
            <option>Трёхразовое питание</option>
            <option>Всё включено</option>
            <option>Ультра всё включено</option>
          </select>
        </div>
        <details class="enq-more">
          <summary>Бюджет и пожелания${icon('plus')}</summary>
          <label class="enq-field">Бюджет на всех, сом
            <input name="amount" type="number" min="1" max="999999999" inputmode="numeric" placeholder="Например, 150000">
          </label>
          <label class="enq-field">Что ещё важно?
            <textarea name="extra" rows="2" maxlength="350" placeholder="Вид на море, детская кроватка…"></textarea>
          </label>
        </details>
        <button class="btn whatsapp" type="submit">${icon('whatsapp')}${hot ? 'Запросить горящий тур' : 'Узнать цену'}</button>
        <p class="enq-note">Проверьте заявку перед отправкой в WhatsApp. Цену и наличие уточнит менеджер.</p>
      </form>
      <div class="enq-preview" hidden>
        <p class="enq-note">Проверьте текст. Отправить сообщение можно в WhatsApp.</p>
        <textarea rows="10" aria-label="Текст сообщения" maxlength="2200"></textarea>
        <p class="enq-error" role="alert"></p>
        <a class="btn whatsapp" target="_blank" rel="noopener noreferrer">${icon('whatsapp')}Открыть WhatsApp</a>
        <button type="button" class="enq-back">${icon('left')}Изменить параметры</button>
      </div>`;
    const heading = find('h2');
    const form = find('form');
    const fields = form.elements;
    const preview = find('.enq-preview');
    const text = preview.querySelector('textarea');
    const link = preview.querySelector('a');
    heading.textContent = title;
    if (planning) {
      fields.meal.closest('.enq-field').hidden = true;
      find('.enq-more').hidden = true;
      const apply = find('[type="submit"]');
      apply.classList.remove('whatsapp');
      apply.textContent = 'Применить';
      form.querySelector('.enq-note').textContent =
        'Сохраним параметры для запроса цены. Наличие на эти даты проверит менеджер.';
    } else if (options.extra) {
      fields.extra.value = options.extra.slice(0, fields.extra.maxLength);
      find('.enq-more').open = true;
    }
    if (dialog) {
      dialog.setAttribute('aria-labelledby', headingId);
      find('.dismiss').onclick = () => dialog.close();
    }
    const list = find('.enq-names');
    if (dialog && names.length) {
      list.hidden = false;
      for (const name of names) {
        const item = document.createElement('li');
        item.textContent = name;
        list.append(item);
      }
    }
    if (fields.destination) {
      fields.destination.value = prefs.country;
      skyPicker.place(fields.destination, {
        title: 'Страна или город', values: countries, symbol: 'globe', empty: 'Любое направление',
      });
    }
    fields.departure.value = prefs.origin;
    skyPicker.place(fields.departure, { title: 'Город вылета', values: cities, symbol: 'pin' });
    window.refreshPicker(fields.meal);
    fields.mode.value = prefs.flight ? 'tour' : 'hotel';
    const syncMode = () => {
      const noFlight = fields.mode.value === 'hotel';
      fields.departure.closest('.enq-field').hidden = noFlight;
      fields.departure.disabled = noFlight;
      window.refreshPicker(fields.departure);
    };
    form.querySelectorAll('[name="mode"]').forEach((radio) => (radio.onchange = syncMode));
    syncMode();

    const { start, end } = fields;
    const dates = find('[data-enq-dates]');
    start.value = prefs.start;
    end.value = prefs.end;
    function syncDates() {
      const selected = displayRange({ start: start.value, end: end.value }, true);
      const label = selected || (hot ? 'Ближайшие вылеты' : 'Даты гибкие');
      dates.querySelector('span').textContent = label;
      dates.setAttribute('aria-label', 'Заезд и выезд · ' + label);
      find('.enq-stay span').textContent = duration(start.value, end.value);
    }
    dates.onclick = () => {
      let popup;
      calendar('stay', { start: start.value, end: end.value },
        (title, body) => { popup = skyPicker.sheet(dates, title, body); },
        selector => popup.querySelector(selector),
        selection => {
          start.value = selection.start || '';
          end.value = selection.end || '';
          syncDates();
          popup.close();
        });
    };
    syncDates();

    // Ages stay in this tab. Never add them to links between hotel pages.
    const group = tourParty(tourPartyParams(prefs));
    fields.ages.value = prefs.kids ? options.ages || group.ages : '';
    for (const field of [fields.adults, fields.kids]) {
      const [less, more] = field.parentElement.querySelectorAll('button');
      field.value = prefs[field.name];
      const syncCount = () => {
        less.disabled = Number(field.value) <= Number(field.min);
        more.disabled = Number(field.value) >= Number(field.max);
        fields.ages.disabled = Number(fields.kids.value) < 1;
        fields.ages.closest('label').hidden = fields.ages.disabled;
      };
      field.oninput = syncCount;
      less.onclick = () => {
        field.stepDown();
        syncCount();
      };
      more.onclick = () => {
        field.stepUp();
        syncCount();
      };
      syncCount();
    }
    fields.amount.oninvalid = () => (find('.enq-more').open = true);

    function syncPreview() {
      const valid = /^\d{8,15}$/.test(phone) && text.value.trim();
      link.setAttribute('aria-disabled', String(!valid));
      find('.enq-error').textContent = valid ? '' : 'Проверьте текст сообщения.';
      if (valid) {
        const url = new URL('https://wa.me/' + phone);
        url.searchParams.set('text', text.value.trim());
        link.href = url.href.replaceAll('+', '%20');
      } else link.removeAttribute('href');
    }
    text.oninput = syncPreview;
    function showPreview(open) {
      form.hidden = open;
      preview.hidden = !open;
      heading.textContent = open ? 'Заявка в WhatsApp' : title;
      heading.focus({ preventScroll: true });
      if (dialog) dialog.scrollTop = 0;
      else if (heading.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'start' });
    }
    let lastMessage;
    form.onsubmit = (event) => {
      event.preventDefault();
      if (start.value && start.value < today()) return dates.click();
      if (!form.reportValidity()) return;
      if (planning) {
        const next = {
          adults: Number(fields.adults.value),
          kids: Number(fields.kids.value),
          mode: fields.mode.value,
        };
        if (next.mode === 'tour') next.origin = clean(fields.departure.value);
        if (start.value && end.value) Object.assign(next, { start: start.value, end: end.value });
        rememberTourAges({ ...next, ages: fields.ages.value });
        options.onApply(next);
        dialog.close();
        return;
      }
      const message = messageFor(Object.fromEntries(new FormData(form)), names, hot);
      if (message !== lastMessage) text.value = message;
      lastMessage = message;
      syncPreview();
      showPreview(true);
    };
    find('.enq-back').onclick = () => showPreview(false);
  }

  document.querySelectorAll('[data-enquiry]').forEach((root) => {
    const { hotelName, location } = root.dataset;
    const names = hotelName ? [[hotelName, location].filter(Boolean).join(' · ')] : [];
    mount(root, { names, accommodation: Boolean(hotelName) });
  });
  window.askSky = (options = {}) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'sheet enq-modal';
    const card = document.createElement('div');
    dialog.append(card);
    mount(card, options, dialog);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.onclick = (event) => {
      if (event.target === dialog) dialog.close();
    };
    document.body.append(dialog);
    dialog.showModal();
  };
})();
