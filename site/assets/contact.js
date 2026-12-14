// site.js supplies the shared icon renderer and text normalizer.
(() => {
  'use strict';

  function checkPhone(value, required) {
    const number = clean(value);
    if (!number) return required ? 'Оставьте номер для обратного звонка.' : '';
    const digits = number.replace(/\D/g, '');
    const local =
      /^996[1-9]\d{8}$/.test(digits) || (!number.startsWith('+') && /^0?[1-9]\d{8}$/.test(digits));
    const international =
      number.startsWith('+') && !digits.startsWith('996') && /^[1-9]\d{6,14}$/.test(digits);
    if (!/^\+?[\d\s()-]+$/.test(number) || !(international || local)) {
      return 'Укажите номер Кыргызстана или международный номер с кодом страны, например +996 700 12 34 56.';
    }
    return '';
  }

  function compose(fields, summary) {
    const call = fields.reply.value === 'call';
    const name = clean(fields.customer.value);
    const phone = clean(fields.phone.value);
    const note = clean(fields.note.value);
    return [
      'Здравствуйте, SkyTicket!',
      name && 'Меня зовут ' + name + '.',
      'Меня интересует ' + fields.topic.value + '.',
      summary,
      note,
      call ? 'Перезвоните мне, пожалуйста.' : 'Напишите мне, пожалуйста, в ответ на это сообщение.',
      phone && 'Телефон — ' + phone,
      call && fields.time.value && 'Удобное время по Бишкеку — ' + fields.time.value,
    ]
      .filter(Boolean)
      .join('\n');
  }

  function openRequest(button) {
    if (document.querySelector('.cb-dialog[open]')) return;
    // Addresses come from config.mjs, including on pages with only a menu trigger.
    const bar = document.querySelector('.cb-bar [data-callback]');
    const chat = bar?.dataset.chat || document.querySelector('footer a[href^="https://wa.me/"]')?.href;
    const email = bar?.dataset.email || document.querySelector('footer a[href^="mailto:"]')?.pathname;
    const summary = String(window.tourSummary?.() || '').trim();
    const dialog = document.createElement('dialog');
    dialog.className = 'sheet cb-dialog';
    dialog.setAttribute('aria-labelledby', 'cb-heading');
    dialog.innerHTML = `<div class="dialog-body">
      <div class="dialog-head">
        <h2 id="cb-heading" tabindex="-1" autofocus>Заявка менеджеру</h2>
        <button type="button" class="dismiss" aria-label="Закрыть">${icon('close')}</button>
      </div>
      <form method="dialog" class="cb-fields">
        <div class="enq-toggle" role="group" aria-label="Как вам ответить">
          <label><input type="radio" name="reply" value="write" checked><span>Напишите мне</span></label>
          <label><input type="radio" name="reply" value="call"><span>Перезвоните мне</span></label>
        </div>
        <label class="enq-field">Чем помочь?
          <select name="topic">
            <option value="подбор тура">Подобрать тур</option>
            <option value="горящий тур">Найти горящий тур</option>
            <option value="бронирование отеля">Забронировать отель</option>
            <option value="подбор авиабилетов">Подобрать авиабилеты</option>
            <option value="помощь с визой">Оформить визу</option>
            <option value="рассрочка на поездку">Уточнить условия рассрочки</option>
            <option value="помощь в поездке">Получить помощь в поездке</option>
          </select>
        </label>
        <p class="cb-summary"></p>
        <label class="enq-field">Ваше имя
          <input type="text" name="customer" autocomplete="given-name" maxlength="60" placeholder="Как к вам обращаться?">
        </label>
        <label class="enq-field"><span class="cb-label"></span>
          <input type="tel" name="phone" autocomplete="tel" maxlength="24" placeholder="+996 700 12 34 56">
        </label>
        <label class="enq-field" hidden>Когда позвонить по времени Бишкека?
          <select name="time">
            <option value="">В любое время</option>
            <option>С 9 до 12 часов</option>
            <option>С 12 до 15 часов</option>
            <option>С 15 до 18 часов</option>
            <option>С 18 до 21 часа</option>
          </select>
        </label>
        <label class="enq-field">Пожелания
          <textarea name="note" maxlength="500" rows="2" placeholder="Куда и когда планируете поехать?"></textarea>
        </label>
        <button class="btn" type="submit">Проверить заявку ${icon('right')}</button>
        <p>Вы сами отправите заявку в WhatsApp или по почте. <a href="/privacy/" target="_blank" rel="noopener noreferrer">Как используются данные</a></p>
      </form>
      <div class="cb-fields cb-preview" hidden>
        <label class="enq-field">Текст сообщения
          <textarea name="copy" maxlength="2000"></textarea>
        </label>
        <p>Выберите способ связи. Откроется WhatsApp или почтовое приложение. Нажмите «Отправить» в приложении.</p>
        <p role="alert" class="cb-error"></p>
        <a class="btn whatsapp" target="_blank" rel="noopener noreferrer">${icon('whatsapp')}Открыть WhatsApp</a>
        <a class="btn light">${icon('mail')}Написать на почту</a>
        <button type="button" class="cb-back">${icon('left')}Изменить параметры</button>
      </div>
    </div>`;
    const get = (selector) => dialog.querySelector(selector);
    const form = get('form');
    const fields = form.elements;
    const heading = get('h2');
    const preview = get('.cb-preview');
    const message = get('[name="copy"]');
    const send = get('.cb-preview .whatsapp');
    const mail = get('.cb-preview .light');
    const tripDetails = () => (['подбор тура', 'горящий тур'].includes(fields.topic.value) ? summary : '');
    fields.topic.onchange = () => {
      get('.cb-summary').textContent = tripDetails();
    };
    if (button.dataset.callback === 'call') fields.reply.value = 'call';
    if (location.pathname === '/goryashchie-tury/') fields.topic.value = 'горящий тур';
    else if (location.pathname.startsWith('/oteli/')) fields.topic.value = 'бронирование отеля';
    fields.topic.onchange();
    const validate = () =>
      fields.phone.setCustomValidity(checkPhone(fields.phone.value, fields.phone.required));
    function changeMode() {
      const call = fields.reply.value === 'call';
      fields.time.closest('label').hidden = !call;
      fields.phone.required = call;
      get('.cb-label').textContent = call ? 'Телефон для звонка' : 'Телефон, если удобно';
      validate();
    }
    form.querySelectorAll('input[name="reply"]').forEach((radio) => (radio.onchange = changeMode));
    fields.phone.oninput = validate;
    changeMode();

    function updateLinks() {
      const body = message.value.trim();
      const valid = body.length > 0;
      get('.cb-error').textContent = valid ? '' : 'Добавьте текст сообщения.';
      for (const link of [send, mail]) {
        link.setAttribute('aria-disabled', String(!valid));
        link.removeAttribute('href');
      }
      if (!valid) return;
      const url = new URL(chat);
      url.searchParams.set('text', body);
      send.href = url.href.replaceAll('+', '%20');
      mail.href =
        'mailto:' +
        email +
        '?subject=' +
        encodeURIComponent('Заявка в SkyTicket') +
        '&body=' +
        encodeURIComponent(body.replaceAll('\n', '\r\n'));
    }
    function showPreview(active) {
      form.hidden = active;
      preview.hidden = !active;
      heading.textContent = active ? 'Проверьте заявку' : 'Заявка менеджеру';
      heading.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    }
    let previous;
    form.onsubmit = (event) => {
      event.preventDefault();
      validate();
      if (!form.reportValidity()) return;
      const value = compose(fields, tripDetails());
      if (value !== previous) message.value = value;
      previous = value;
      updateLinks();
      showPreview(true);
    };
    message.oninput = updateLinks;
    get('.cb-back').onclick = () => showPreview(false);
    get('.dismiss').onclick = () => dialog.close();
    dialog.onclick = (event) => {
      if (event.target === dialog) dialog.close();
    };
    dialog.onclose = () => {
      dialog.remove();
      if (!button.getClientRects().length) document.getElementById('burger')?.focus();
    };
    document.body.append(dialog);
    dialog.showModal();
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-callback]');
    if (!button) return;
    event.preventDefault();
    openRequest(button);
  });
})();
