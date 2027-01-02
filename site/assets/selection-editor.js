// This form creates a local manager's quote. The only network request here
// looks up a hotel in SkyTicket's public directory, never a supplier quote.
const selectionEditor = (() => {
  'use strict';
  const text = value => typeof value === 'string' ? clean(value) : '';
  // D@sea and "Suites @ Pattaya" are hotel names, not contact handles.
  function forbidden(value) {
    const label = value.normalize('NFKC').replace(/\(ex\.(?=\p{L}{3,}\s\p{L})/giu, '(ex. ');
    return /[<>\\\p{C}\p{Zl}\p{Zp}]|\/\/|(?:https?|tel|sms|mailto|data|javascript|whatsapp):/iu.test(label) ||
      /(?:^|\s)@[\p{L}\d_]|[\p{L}\d-]\.\p{L}{2,}(?![\p{L}\d-])|(?:\p{N}[\s().+-]*){7}/u.test(label);
  }
  const idFor = item => /^manual-[0-9a-f]{24}$/.test(item?.id) ? item.id :
    'manual-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join('');
  let active;

  function open({ item, onSave, opener }) {
    if (active?.open) return;
    const dialog = document.createElement('dialog');
    active = dialog;
    dialog.className = 'sheet tse';
    dialog.setAttribute('aria-labelledby', 'tse-title');
    const options = (start, end) => Array.from({length:end - start + 1}, (_, i) =>
      '<option>' + (start + i) + '</option>').join('');
    dialog.innerHTML = `
      <form autocomplete="off" novalidate>
        <div class="tse-head">
          <h2 id="tse-title" tabindex="-1" autofocus>${item ? 'Изменить тур' : 'Тур от оператора'}</h2>
          <button class="dismiss" type="button" aria-label="Закрыть">${icon('close')}</button>
        </div>
        <div class="tse-body">
          <section>
            <h3>${icon('plane')}Маршрут и отель</h3>
            <label class="tse-half">Откуда
              <span class="tse-city"><select name="origin" required><option>Бишкек</option><option>Алматы</option><option>Ташкент</option></select></span>
            </label>
            <label class="tse-half">Страна
              <span class="tse-city"><select name="country" required><option value="">Выберите</option></select></span>
            </label>
            <div class="tse-full tse-hotel">
              <label for="tse-name">Отель</label>
              <input id="tse-name" name="hotel" type="text" maxlength="120" required
                role="combobox" aria-controls="tse-options" aria-autocomplete="list" aria-expanded="false"
                aria-describedby="tse-hint" placeholder="Найдите или введите название" spellcheck="false">
              <div id="tse-options" role="listbox" aria-label="Отели из каталога" hidden></div>
              <span id="tse-hint" role="status"></span>
            </div>
            <label class="tse-wide">Курорт или город
              <input name="destination" maxlength="150" placeholder="Если известен">
            </label>
            <label>Звёзды
              <select name="hotelStars"><option value="0">—</option>
                ${[1,2,3,4,5].map(n => '<option value="' + n + '">' + n + ' ★</option>').join('')}
              </select>
            </label>
          </section>
          <section>
            <h3>${icon('cal')}Даты и туристы</h3>
            <label class="tse-half tse-date">Дата вылета
              <input name="departureDate" type="date" required min="${firstTourDay()}">
            </label>
            <label class="tse-quarter">Ночей в отеле
              <input name="stay" inputmode="numeric" maxlength="3" required placeholder="Ночей">
            </label>
            <label class="tse-quarter">Ночей в пути
              <input name="transitNights" inputmode="numeric" maxlength="3" value="0" required>
            </label>
            <label class="tse-half">Взрослые
              <select name="adults">${options(1, 6)}</select>
            </label>
            <label class="tse-half">Дети
              <select name="kids">${options(0, 3)}</select>
            </label>
          </section>
          <section>
            <h3>${icon('bed')}Проживание и цена</h3>
            <label class="tse-half tse-room">Тип номера
              <input name="room" maxlength="140" placeholder="Standard Double">
            </label>
            <label class="tse-quarter">Размещение
              <input name="placement" maxlength="60" placeholder="Dbl">
            </label>
            <label class="tse-quarter">Питание
              <input name="meal" maxlength="80" placeholder="BB">
            </label>
            <label class="tse-wide">Цена за всех
              <input name="price" type="text" inputmode="numeric" required placeholder="Сумма по предложению">
            </label>
            <label>Валюта
              <select name="currency"><option>USD</option><option>KGS</option></select>
            </label>
          </section>
        </div>
        <div class="tse-actions">
          <div role="alert" hidden></div>
          <span class="tse-total" aria-live="polite"></span>
          <button class="btn" type="submit">${icon(item ? 'check' : 'plus')}${item ? 'Сохранить изменения' : 'Добавить в подборку'}</button>
        </div>
      </form>`;
    const find = selector => dialog.querySelector(selector);
    const form = find('form');
    const field = name => form.elements.namedItem(name);
    const value = name => text(field(name).value);
    const hotel = field('hotel');
    const country = field('country');
    const list = find('#tse-options');
    const hint = find('#tse-hint');
    const error = find('[role=alert]');
    const totals = find('.tse-total');
    const id = idFor(item);
    // hotelImageURLs merges the separate cover and gallery, then deduplicates.
    let images = item ? hotelImageURLs(item).slice(0,12) : [];
    let picked = !!images.length;
    let timer, request, choices = [], cursor = -1;
    for (const name of tourFeedCountries()) country.add(new Option(name, name));
    const transit = item?.transitNights || 0;
    const initial = { origin:item?.group?.origin || 'Бишкек', adults:item?.group?.adults || 2, kids:item?.group?.kids || 0,
      stay:item ? item.nights - transit : '', transitNights:transit };
    for (const el of form.elements) {
      if (el.name) el.value = initial[el.name] ?? item?.[el.name] ?? el.value;
    }

    function flag(el) {
      el.parentElement.querySelector('svg')?.remove();
      el.insertAdjacentHTML('beforebegin', countryFlag(el.value));
    }
    function summary() {
      const stay = Number(value('stay'));
      const transitNights = Number(value('transitNights'));
      const nights = stay + transitNights;
      const duration = Number.isInteger(stay) && Number.isInteger(transitNights) &&
        stay > 0 && transitNights >= 0 && nights <= 365 ? tourSelectionModel.nightLabel({nights, transitNights}) : '';
      const price = value('price').replace(/\s/g, '');
      const sum = /^\d+$/.test(price) && +price > 0 && +price <= 100000000
        ? Number(price).toLocaleString('ru-RU') + ' ' + value('currency') : '';
      totals.textContent = [duration, sum].filter(Boolean).join(' · ');
    }

    function stopSearch() {
      clearTimeout(timer);
      request?.abort();
      request = null;
      choices = [];
      cursor = -1;
      list.hidden = true;
      list.replaceChildren();
      hotel.setAttribute('aria-expanded', 'false');
      hotel.removeAttribute('aria-activedescendant');
    }
    function updateHint() {
      hint.textContent = picked ? (images.length ? 'Фото из каталога — ' + images.length : 'Отель из каталога, фото пока нет') :
        'Выберите отель из списка, чтобы добавить его фото.';
    }
    function forgetHotel() {
      if (picked) {
        field('hotelStars').value = '0';
        field('destination').value = '';
      }
      picked = false;
      images = [];
      updateHint();
    }
    function choose(index) {
      const h = choices[index];
      if (!h) return;
      picked = true;
      hotel.value = h.name;
      field('hotelStars').value = String(h.stars || 0);
      field('destination').value = text(h.resort);
      images = hotelImageURLs(h).slice(0,5);
      stopSearch();
      updateHint();
      hotel.focus();
    }
    function suggest() {
      stopSearch();
      updateHint();
      const q = value('hotel');
      if (picked || !country.value || q.length < 2 || forbidden(q)) return;
      timer = setTimeout(async () => {
        const search = new URLSearchParams({ mode:'hotels', country:country.value, q });
        const controller = new AbortController();
        request = controller;
        const timeout = setTimeout(() => controller.abort(), 5500);
        hint.textContent = 'Ищем в каталоге…';
        try {
          const response = await fetch('/api/tour-catalog?' + search, {
            signal:controller.signal, cache:'no-store', mode:'same-origin', referrerPolicy:'no-referrer',
          });
          if (!response.ok) throw Error('Hotel directory');
          const data = await response.json();
          if (request !== controller) return;
          if (data.mode !== 'hotels' || !Array.isArray(data.hotels)) throw Error('Hotel directory');
          choices = data.hotels.filter(h => h?.country === country.value && text(h.name) && !forbidden(h.name));
          if (!choices.length) {
            hint.textContent = 'Совпадений нет. Можно оставить введённое название.';
            return;
          }
          hint.textContent = 'Выберите отель или оставьте введённое название.';
          choices.forEach((h, i) => {
            const option = document.createElement('div');
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');
            option.id = 'tse-hotel-' + i;
            const title = document.createElement('strong');
            title.textContent = h.name + (h.stars ? ' ' + h.stars + '★' : '');
            const detail = document.createElement('span');
            detail.textContent = [h.resort, hotelImageURLs(h).length && 'Есть фото'].filter(Boolean).join(' · ');
            option.append(title, detail);
            option.onmousedown = e => e.preventDefault();
            option.onclick = () => choose(i);
            list.append(option);
          });
          list.hidden = false;
          hotel.setAttribute('aria-expanded', 'true');
          list.scrollIntoView({ block:'nearest' });
        } catch {
          if (request === controller) hint.textContent = 'Каталог недоступен. Можно ввести название вручную.';
        } finally {
          clearTimeout(timeout);
          if (request === controller) request = null;
        }
      }, 240);
    }

    hotel.onfocus = suggest;
    hotel.oninput = () => { forgetHotel(); suggest(); };
    hotel.onkeydown = e => {
      if (e.key === 'Escape' && (!list.hidden || request)) {
        e.preventDefault();
        stopSearch();
        updateHint();
      }
      if (list.hidden) return;
      if (e.key === 'Enter' && cursor !== -1) {
        e.preventDefault();
        choose(cursor);
      }
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      if (cursor !== -1) list.children[cursor].setAttribute('aria-selected', 'false');
      cursor = e.key === 'ArrowDown' ? (cursor + 1) % choices.length :
        (cursor <= 0 ? choices.length : cursor) - 1;
      const current = list.children[cursor];
      current.setAttribute('aria-selected', 'true');
      current.scrollIntoView({block:'nearest'});
      hotel.setAttribute('aria-activedescendant', current.id);
    };
    country.onchange = () => {
      flag(country);
      forgetHotel();
      if (value('hotel')) hotel.focus();
    };
    field('origin').onchange = () => flag(field('origin'));
    form.onfocusin = e => {
      if (e.target !== hotel) {
        stopSearch();
        updateHint();
      }
    };
    dialog.onpointerdown = e => {
      if (!e.target.closest('.tse-hotel')) {
        stopSearch();
        updateHint();
      }
    };
    form.oninput = e => {
      error.hidden = true;
      e.target.removeAttribute('aria-invalid');
      if (['destination', 'hotelStars'].includes(e.target.name)) {
        picked = false;
        images = [];
        updateHint();
      }
      summary();
    };
    function fail(message, el) {
      error.textContent = message;
      error.hidden = false;
      if (el) {
        el.setAttribute('aria-invalid','true');
        el.focus();
      }
    }
    form.onsubmit = e => {
      e.preventDefault();
      const date = value('departureDate');
      const nightsInHotel = Number(value('stay'));
      const transitNights = Number(value('transitNights'));
      const nights = nightsInHotel + transitNights;
      const price = value('price').replace(/\s/g, '');
      if (!value('origin')) return fail('Выберите город вылета.', field('origin'));
      if (!country.value) return fail('Выберите страну.', country);
      if (!value('hotel')) return fail('Укажите название отеля.', hotel);
      for (const name of ['hotel','destination','room','placement','meal']) {
        if (forbidden(value(name))) return fail('Укажите текст без ссылок и контактов.', field(name));
      }
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || !field('departureDate').validity.valid || date < firstTourDay()) {
        return fail('Выберите дату вылета начиная с завтрашнего дня.', field('departureDate'));
      }
      if (!/^\d+$/.test(value('stay')) || nightsInHotel < 1 || nightsInHotel > 365) {
        return fail('Укажите от 1 до 365 ночей в отеле.', field('stay'));
      }
      if (!/^\d+$/.test(value('transitNights')) || nights > 365) {
        return fail('Укажите ночи в пути. Всего в туре может быть до 365 ночей.', field('transitNights'));
      }
      if (!value('adults')) return fail('Укажите число взрослых.', field('adults'));
      if (!value('kids')) return fail('Укажите число детей.', field('kids'));
      if (!value('currency')) return fail('Выберите валюту предложения.', field('currency'));
      if (!/^\d+$/.test(price) || +price < 1 || +price > 100000000) {
        return fail('Введите цену за всех целым числом от 1 до 100 000 000.', field('price'));
      }
      const result = onSave({
        id, hotel:value('hotel'), hotelStars:+value('hotelStars'), country:country.value,
        destination:value('destination'), departureDate:date, nights, transitNights,
        room:value('room'), placement:value('placement'), meal:value('meal'),
        price:+price, currency:value('currency'), image:images[0] || '', images:[...images],
        group:{origin:value('origin'), adults:+value('adults'), kids:+value('kids')},
      });
      if (typeof result === 'string' && result) return fail(result);
      dialog.close();
    };
    find('.dismiss').onclick = () => dialog.close();
    dialog.onclose = () => {
      stopSearch();
      dialog.remove();
      if (active === dialog) {
        active = null;
        if (opener?.isConnected) opener.focus({ preventScroll:true });
      }
    };
    flag(country);
    flag(field('origin'));
    updateHint();
    summary();
    document.body.append(dialog);
    dialog.showModal();
  }

  return { open };
})();
