// Two separate room searches. The arithmetic sum does not confirm simultaneous
// availability, a shared flight booking or a price for the entire party.
const roomSearch = (() => {
  const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Bishkek'});
  const limit = 10;
  const label = value => typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase() : '';

  function split(query) {
    if (!query || query.tourId || query.reserveOnly || !label(query.country) || !label(query.departureCity)) return [];
    const {adults, ages, explore, ...options} = query;
    if (!Number.isInteger(adults) || adults < 2 || adults > 6 || !Array.isArray(ages) ||
        ages.length > 3 || adults + ages.length < 4 ||
        [...ages].some(age => !Number.isInteger(age) || age < 0 || age > 17)) return [];
    if (!options.hotel) options.explore = true;
    const rooms = [Math.ceil(adults/2), Math.floor(adults/2)].map(count => ({...options, adults:count, ages:[]}));
    // Start with the smaller room. Alternate the youngest children between
    // adults without changing ages, including infants and twins.
    [...ages].sort((a,b)=>a-b).forEach((age,i)=>rooms[(adults+i)%2].ages.push(age));
    return rooms;
  }

  function key(offer, now, today) {
    if (!offer || !/^quote-[1-9]\d{0,18}$/.test(offer.id) || offer.status === 'sold' ||
        offer.priceBasis !== 'party' || offer.currency !== 'KGS' ||
        !Number.isSafeInteger(offer.price) || offer.price <= 0 ||
        !Number.isInteger(offer.nights) || offer.nights < 1 || offer.nights > 28 ||
        typeof offer.expiresAt !== 'string' || !(Date.parse(offer.expiresAt) > now)) return;
    const date = offer.departureDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= today || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0,10) !== date) return;
    const required = [offer.country,offer.hotel,offer.destination,offer.operator,offer.flight].map(label);
    if (required.some(value=>!value || /^(н\/д|нет данных|неизвестно|не указано|n\/?a|unknown|[-–—])$/.test(value))) return;
    const flights = offer.flights ?? [];
    if (!Array.isArray(flights) || [...flights].some(item=>!label(item))) return;
    return JSON.stringify([...required, String(offer.hotelId ?? ''), offer.hotelStars || 0, date, offer.nights,
      offer.transitNights || 0, label(offer.departureCity), label(offer.program), flights.map(label)]);
  }

  // Both lists must already be validated against their respective queries.
  function match(offersA, offersB, now = Date.now()) {
    if (!Array.isArray(offersA) || !Array.isArray(offersB) || !Number.isFinite(now)) return [];
    const today = day.format(now);
    const index = new Map(), seen = new Set();
    for (const second of offersB) {
      const id = key(second, now, today);
      if (!id || seen.has(second.id)) continue;
      seen.add(second.id);
      if (!index.has(id)) index.set(id, []);
      index.get(id).push(second);
    }
    for (const group of index.values()) group.sort((a,b)=>a.price-b.price);
    seen.clear();
    const matches = [];
    for (const first of offersA) {
      const group = index.get(key(first, now, today));
      if (!group || seen.has(first.id)) continue;
      seen.add(first.id);
      // Only the ten cheapest partners can make the final ten, plus one
      // extra candidate in case this tour ID is present in both responses.
      for (const second of group.slice(0, limit+1)) {
        if (first.id === second.id) continue;
        const total = first.price + second.price;
        if (!Number.isSafeInteger(total)) continue;
        const expiry = Math.min(Date.parse(first.expiresAt), Date.parse(second.expiresAt));
        matches.push({first, second, total, expiresAt:new Date(expiry).toISOString()});
      }
    }
    return matches.sort((a,b)=>a.total-b.total || a.first.departureDate.localeCompare(b.first.departureDate)).slice(0,limit);
  }
  return {split, match};
})();

// Each calculation has its own lifetime. A change of dates, party or filters
// cancels the previous requests before they can change the current results.
function showRoomSearch(panel, query, filters, accepts, budget, offerDuration) {
  const rooms=roomSearch.split(query);
  const key=rooms.length ? JSON.stringify([rooms,filters]) : '';
  if (panel.roomKey===key) return;
  panel.cancelRooms?.();
  panel.roomKey=key;
  panel.replaceChildren();
  panel.hidden=!rooms.length;
  if (!rooms.length) return;
  const controller=new AbortController();
  const {signal}=controller;
  let timer;
  panel.cancelRooms=()=>{controller.abort();clearTimeout(timer);};
  function add(parent,tag,text,style) {
    const item=document.createElement(tag);
    if (style) item.className=style;
    if (text) item.textContent=text;
    parent.append(item);
    return item;
  }
  const describe=room=>party({adults:room.adults,kids:room.ages.length}) +
    (room.ages.length?' · возраст детей — '+room.ages.join(', '):'');
  const price=n=>n.toLocaleString('ru-KG')+' сом';
  const identical=rooms[0].adults===rooms[1].adults && rooms[0].ages.join()===rooms[1].ages.join();
  add(panel,'h3','Размещение в двух номерах');
  const grid=add(panel,'div','','pl-room-plan');
  rooms.forEach((room,i)=>{
    const cell=add(grid,'div');
    add(cell,'b','Номер '+(i+1));
    cell.append(describe(room));
  });
  const intro=add(panel,'p',identical?'Одинаковый состав в обоих номерах. Проверим цену одного номера. Наличие второго уточнит менеджер.':
    'Проверим каждый номер отдельно и сравним варианты в одном отеле на одни даты.');
  const action=add(panel,'button','Проверить по номерам','btn primary');
  action.type='button';
  const note=add(panel,'p');
  note.setAttribute('role','status');
  const results=add(panel,'div');
  const expiryText='Время действия цены истекло. Проверьте номера ещё раз.';
  function expire(){
    results.replaceChildren();
    intro.hidden=false;
    note.textContent=expiryText;
    action.hidden=false;
    action.disabled=false;
  }
  function request(text,expiry) {
    if (signal.aborted) return;
    if (expiry && Date.parse(expiry)<=Date.now()) return expire();
    window.quoteTour([text]);
  }
  function fallback(message) {
    note.textContent=message;
    const ask=add(results,'button','Запросить два номера','btn whatsapp');
    ask.type='button';
    ask.onclick=()=>request([query.hotel || query.country,'Проверьте два номера в одном отеле.',
      ...rooms.map((r,i)=>'Номер '+(i+1)+' — '+describe(r))].join('\n'));
  }
  action.onclick=async()=>{
    if(action.disabled || signal.aborted) return;
    action.disabled=true;
    intro.hidden=true;
    results.replaceChildren();
    clearTimeout(timer);
    try {
      const offers=[];
      for(const [i,room] of rooms.entries()){
        if(identical && i) break;
        note.textContent=identical?'Проверяем стоимость одного номера…':'Ищем варианты для номера '+(i+1)+' из 2…';
        let interrupted=false;
        const list=await tourQuotes.search(room,signal,undefined,info=>{interrupted=!!info.retryAfter;});
        if(signal.aborted) return;
        if(interrupted) throw Error('Paused');
        const valid=list.filter(accepts);
        offers.push(valid);
        if(!valid.length) break;
      }
      const pairs=identical ? offers[0].filter(r=>Date.parse(r.expiresAt)>Date.now()).sort((a,b)=>a.price-b.price)
        .map(first=>({first,expiresAt:first.expiresAt})) : roomSearch.match(offers[0],offers[1]);
      const hotels=new Set();
      const shown=pairs.filter(({first,total})=>{
        const id=[first.hotel,first.destination].join('|');
        if (hotels.has(id) || budget && (total??first.price)>budget) return false;
        hotels.add(id);return true;
      }).slice(0,3);
      action.hidden=true;
      if(!shown.length) return fallback('По этим условиям подтвердить оба номера онлайн не удалось.');
      note.textContent=identical?'Указана цена одного номера.':
        'Это два отдельных тарифа. Совпадение рейсов и наличие обоих номеров проверит менеджер.';
      for(const {first,second,total,expiresAt} of shown){
        const card=add(results,'div','','pl-room-match');
        const itinerary=[first.hotel,first.destination,displayDate(first.departureDate,true),
          offerDuration(first),first.operator].filter(Boolean);
        add(card,'strong',itinerary[0]);
        add(card,'p',itinerary.slice(1).join(' · '));
        const lines=(second?[first,second]:[first]).map((o,i)=>{
          const label='Номер '+(i+1)+' · '+describe(rooms[i]);
          const conditions=[o.room,tourvisorMealName(o),price(o.price)].filter(Boolean).join(' · ');
          add(card,'p','Номер '+(i+1)+' · '+conditions);
          return label+' — '+conditions;
        });
        if (second) add(card,'strong','Сумма двух предложений — '+price(total));
        else add(card,'p','Номер 2 · '+describe(rooms[1])+' — по запросу');
        const ask=add(add(card,'div'),'button','Уточнить оба номера','btn whatsapp');
        ask.type='button';
        ask.onclick=()=>request([...itinerary,...lines,identical?'Нужен второй номер для такого же состава.':
          'Проверьте совместное наличие и рейсы для обоих номеров.'].join('\n'),expiresAt);
      }
      timer=setTimeout(expire,Math.max(0,Math.min(...shown.map(r=>Date.parse(r.expiresAt)))-Date.now()));
    } catch {
      if(signal.aborted) return;
      results.replaceChildren();
      action.hidden=true;
      fallback('Сейчас получить обе цены не удалось. Можно передать состав менеджеру.');
    }
  };
}
