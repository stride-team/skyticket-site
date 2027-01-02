// Open the hotel's own photos in the selection, without leaving the client link.
const selectionGallery = (() => {
  'use strict';

  function open({ name, photos = [], description, place, stars }, opener) {
    const dialog = document.createElement('dialog');
    dialog.className = 'ts-gallery';
    dialog.setAttribute('aria-labelledby', 'tsg-title');
    dialog.innerHTML = `
      <div class="tsg-head">
        <div class="tsg-heading">
          <h2 id="tsg-title"></h2>
          <div class="tsg-meta">
            <span class="tsg-stars" role="img"></span>
            <span class="tsg-place"></span>
            <button type="button" class="tsg-toggle" aria-expanded="false" aria-controls="tsg-description">
              Об отеле <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
            </button>
          </div>
        </div>
        <button type="button" autofocus class="tsg-close" aria-label="Закрыть галерею">
          <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12m0-12L6 18"/></svg>
        </button>
        <p id="tsg-description" tabindex="0" hidden></p>
      </div>
      <div class="tsg-stage">
        <div class="tsg-photo"></div>
        <span class="tsg-wait" role="status" aria-label="Загрузка фото" hidden></span>
        <div class="tsg-empty" hidden>
          <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="3"/><circle cx="8" cy="10" r="2"/><path d="m5 20 9-9 8 8"/></svg>
          <p role="status"></p>
          <button type="button">Попробовать снова</button>
        </div>
      </div>
      <button type="button" class="tsg-prev" aria-label="Предыдущее фото">
        <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>
      </button>
      <span class="tsg-count" role="status" aria-atomic="true"></span>
      <button type="button" class="tsg-next" aria-label="Следующее фото">
        <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <div class="tsg-strip" role="group" aria-label="Фотографии отеля"></div>`;

    const find = selector => dialog.querySelector(selector);
    const stage = find('.tsg-stage');
    const photo = find('.tsg-photo');
    const spinner = find('.tsg-wait');
    const empty = find('.tsg-empty');
    const retry = find('.tsg-empty button');
    const prev = find('.tsg-prev');
    const next = find('.tsg-next');
    const strip = find('.tsg-strip');
    const count = find('.tsg-count');
    const close = find('.tsg-close');
    const toggle = find('.tsg-toggle');
    const info = find('#tsg-description');
    const rating = find('.tsg-stars');
    const sources = [...new Set(photos.filter(Boolean))];
    let slides, current;

    find('h2').textContent = name;
    find('.tsg-place').textContent = place || '';
    rating.hidden = !Number.isInteger(stars) || stars < 1 || stars > 5;
    if (!rating.hidden) {
      rating.textContent = '★'.repeat(stars);
      rating.setAttribute('aria-label', 'Звёзд у отеля — ' + stars);
    }
    info.textContent = description || '';
    toggle.hidden = !description;
    toggle.onclick = () => {
      info.hidden = !info.hidden;
      toggle.setAttribute('aria-expanded', String(!info.hidden));
    };
    close.onclick = () => dialog.close();
    dialog.onclose = () => {
      dialog.remove();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };

    function select(index) {
      const total = slides.length;
      const focusThumb = strip.contains(document.activeElement);
      prev.hidden = next.hidden = strip.hidden = count.hidden = total < 2;
      empty.hidden = !!total;
      dialog.classList.toggle('tsg-single', total < 2);
      if (!total) {
        current = null;
        photo.replaceChildren();
        spinner.hidden = true;
        retry.hidden = !sources.length;
        find('.tsg-empty p').textContent = sources.length ? 'Не удалось загрузить фотографии' : 'Фотографий отеля пока нет';
        if (description && info.hidden) toggle.click();
        if (focusThumb || document.activeElement?.hidden) close.focus();
        return;
      }
      const position = (index + total) % total;
      const selected = slides[position];
      count.textContent = position + 1 + ' / ' + total;
      slides.forEach(({ button }, i) => {
        button.setAttribute('aria-label', 'Фото ' + (i + 1) + ' из ' + total);
        button.setAttribute('aria-current', String(i === position));
        button.tabIndex = i === position ? 0 : -1;
      });
      if (focusThumb) (total > 1 ? selected.button : close).focus({ preventScroll: true });
      if (total > 1) {
        const rect = selected.button.getBoundingClientRect();
        strip.scrollLeft += rect.left - strip.getBoundingClientRect().left + (rect.width - strip.clientWidth) / 2;
      }
      if (current === selected) {
        photo.firstChild.alt = name + ' — фото ' + (position + 1);
        return;
      }
      current = selected;
      const image = new Image();
      image.alt = name + ' — фото ' + (position + 1);
      image.draggable = false;
      image.referrerPolicy = 'no-referrer';
      image.onload = () => {
        if (photo.firstChild === image) spinner.hidden = true;
      };
      image.onerror = () => remove(selected);
      spinner.hidden = false;
      photo.replaceChildren(image);
      image.src = selected.url;
    }

    // A broken image must not hide working photos, even if a thumbnail fails first.
    function remove(slide) {
      const index = slides.indexOf(slide);
      if (index < 0 || !dialog.open) return;
      slides.splice(index, 1);
      slide.button.remove();
      select(slide === current ? index : slides.indexOf(current));
    }
    function load() {
      strip.replaceChildren();
      slides = sources.map((url, i) => {
        const button = document.createElement('button');
        const slide = { url, button };
        button.type = 'button';
        button.onclick = () => select(slides.indexOf(slide));
        const thumb = new Image();
        thumb.alt = '';
        thumb.referrerPolicy = 'no-referrer';
        if (i) thumb.loading = 'lazy';
        thumb.onerror = () => remove(slide);
        thumb.src = url;
        button.append(thumb);
        strip.append(button);
        return slide;
      });
      select(0);
    }
    retry.onclick = () => { close.focus(); load(); };
    prev.onclick = () => select(slides.indexOf(current) - 1);
    next.onclick = () => select(slides.indexOf(current) + 1);
    dialog.onkeydown = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || slides.length < 2 || event.target === info) return;
      const i = slides.indexOf(current);
      const target = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: slides.length - 1 }[event.key];
      if (typeof target !== 'number') return;
      event.preventDefault();
      select(target);
    };
    let start;
    stage.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    stage.addEventListener('touchcancel', () => { start = null; }, { passive: true });
    stage.addEventListener('touchend', event => {
      const end = event.changedTouches[0];
      if (!start || !end || start.identifier !== end.identifier || slides.length < 2) return;
      const x = end.clientX - start.clientX;
      const y = end.clientY - start.clientY;
      start = null;
      if (Math.abs(x) > 44 && Math.abs(x) > Math.abs(y) * 1.5) select(slides.indexOf(current) + (x > 0 ? -1 : 1));
    }, { passive: true });

    document.body.append(dialog);
    dialog.showModal();
    load();
  }

  return { open };
})();
