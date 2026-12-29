// Use the native control for form state. A dialog handles the visible choices.
const skyPicker = (() => {
  'use strict';
  const bindings = new WeakMap();
  let sequence = 0;

  function sheet(trigger, title, body) {
    const id = 'sky-picker-' + ++sequence;
    const dialog = document.createElement('dialog');
    dialog.className = 'sheet sky-sheet';
    dialog.setAttribute('aria-labelledby', id);
    dialog.innerHTML = '<div class="dialog-body"><div class="dialog-head"><h2 id="' + id + '"></h2>' +
      '<button type="button" class="dismiss" aria-label="Закрыть">' + icon('close') + '</button></div>' +
      body + '</div>';
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('.dismiss').onclick = () => dialog.close();
    dialog.onclick = event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    };
    dialog.addEventListener('close', () => {
      dialog.remove();
      trigger.setAttribute('aria-expanded', 'false');
    }, { once: true });
    trigger.setAttribute('aria-expanded', 'true');
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }

  function choices(trigger, options) {
    const { title, search, symbol, manual, empty, validate, read, choose } = options;
    const entry = search ? '<div class="entry"><input type="search" autocomplete="off" maxlength="' +
      (manual ? 50 : 90) + '">' + (manual ? '<button class="btn" type="submit">Выбрать</button>' : '') +
      '</div>' : '';
    const dialog = sheet(trigger, title, '<form>' + entry +
      '<p class="entry-error" role="status"></p><div class="choices"></div></form>');
    const form = dialog.querySelector('form');
    const input = form.querySelector('input');
    const list = form.querySelector('.choices');
    const status = form.querySelector('[role=status]');
    function pick(value) {
      dialog.close();
      choose(value);
    }
    function draw() {
      if (!dialog.open) return;
      const term = cityKey(input?.value || '');
      const previous = list.contains(document.activeElement) ? document.activeElement.textContent : '';
      const rows = read().filter(row => !term || cityKey(row.label).includes(term));
      list.replaceChildren();
      for (const row of rows) {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-pressed', String(row.active));
        if (symbol) button.innerHTML = (options.showFlag && countryFlag(row.label)) || icon(symbol);
        const name = document.createElement('span');
        name.textContent = row.label;
        button.append(name);
        if (row.active) button.insertAdjacentHTML('beforeend', icon('check'));
        button.onclick = () => pick(row.value);
        list.append(button);
      }
      status.textContent = rows.length || manual ? '' : 'Нет совпадений. Попробуйте другое название.';
      if (previous) ([...list.children].find(b => b.textContent === previous) || input ||
        list.firstElementChild || dialog.querySelector('.dismiss')).focus();
    }
    form.onsubmit = event => {
      event.preventDefault();
      if (!input) return;
      const value = clean(input.value);
      if (manual && !(empty && !value) && !validate(value)) {
        input.setAttribute('aria-invalid', 'true');
        status.textContent = 'Введите название буквами.';
        input.focus();
        return;
      }
      const exact = read().find(row => cityKey(row.label) === cityKey(value));
      if (exact) return pick(exact.value);
      if (!manual) {
        if (list.childElementCount === 1) list.firstElementChild.click();
        return;
      }
      pick(value);
    };
    if (input) {
      input.placeholder = search;
      input.setAttribute('aria-label', search);
      input.oninput = () => {
        input.removeAttribute('aria-invalid');
        draw();
      };
      input.onkeydown = event => {
        if (event.key === 'ArrowDown' || event.key === 'Escape') {
          event.preventDefault();
          if (event.key === 'Escape') dialog.close();
          else list.firstElementChild?.focus();
        }
      };
    }
    list.onkeydown = event => {
      const next = { ArrowDown: event.target.nextElementSibling,
        ArrowUp: event.target.previousElementSibling || input, Home: list.firstElementChild,
        End: list.lastElementChild }[event.key];
      if (next) {
        event.preventDefault();
        next.focus();
      }
    };
    draw();
    if (manual) input.value = read().find(row => row.active)?.value || options.value || '';
    if (input && matchMedia('(pointer: fine)').matches) {
      input.focus({ preventScroll: true });
      input.select();
    } else if (!input) {
      (list.querySelector('[aria-pressed=true]') || list.firstElementChild)?.focus();
    }
    return draw;
  }

  function attach(field, options, sync) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sky-picker';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = (options.symbol ? icon(options.symbol) : '') +
      '<span class="sky-value"></span>' + icon('down');
    let redraw;
    button.onclick = () => { redraw = choices(button, options); };
    const refresh = () => {
      const value = sync();
      button.disabled = field.disabled;
      if (options.showFlag && options.symbol) setPlaceIcon(button, value, options.symbol);
      button.querySelector('.sky-value').textContent = value;
      button.setAttribute('aria-label', options.title + ' · ' + value);
      redraw?.();
    };
    field.after(button);
    field.hidden = true;
    bindings.set(field, refresh);
    field.addEventListener('change', refresh);
    field.addEventListener('input', refresh);
    field.form?.addEventListener('reset', () => queueMicrotask(refresh));
    refresh();
    return button;
  }

  function refreshPicker(select) {
    if (bindings.has(select)) return bindings.get(select)();
    const options = {
      title: select.dataset.picker || select.getAttribute('aria-label') || 'Выберите вариант',
      search: select.dataset.pickerSearch,
      symbol: select.dataset.pickerIcon,
      showFlag: select.name === 'country' || select.name === 'origin',
      read: () => [...select.options].filter(option => !option.hidden && !option.matches(':disabled')).map(option => ({
        label: option.label, value: option.index, active: option.selected,
      })),
      choose: index => {
        if (index === select.selectedIndex) return;
        select.selectedIndex = index;
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      },
    };
    attach(select, options, () => select.selectedOptions[0]?.label || options.title);
    new MutationObserver(bindings.get(select)).observe(select, {
      childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ['label', 'value', 'selected', 'disabled', 'hidden'],
    });
  }

  function place(field, { title, symbol, values, empty }) {
    const names = empty ? ['', ...values] : values;
    return attach(field, {
      title, symbol, empty, manual: true, showFlag: true, search: title,
      get value() { return field.value; },
      validate: validDepartureCity,
      read: () => names.map(value => ({ value, label: value || empty, active: value === field.value })),
      choose: value => {
        field.value = value;
        field.dispatchEvent(new Event('change', { bubbles: true }));
      },
    }, () => field.value || empty);
  }

  window.refreshPicker = refreshPicker;
  document.querySelectorAll('select[data-picker]').forEach(refreshPicker);
  return { sheet, place };
})();
