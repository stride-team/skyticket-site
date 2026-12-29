// Separate room searches. The arithmetic sum does not confirm simultaneous
// availability, a shared flight booking or a price for the entire party.
const roomSearch = (() => {
  const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Bishkek'});
  const limit = 10;
  const label = value => typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase() : '';

  function divide(query, count) {
    if (!query || query.tourId || query.reserveOnly || !label(query.country) || !label(query.departureCity)) return [];
    const {adults, ages, explore, ...options} = query;
    if (!Number.isInteger(adults) || adults < (count===3 ? 4 : 2) || adults > 6 || !Array.isArray(ages) ||
        ages.length > 3 || adults + ages.length < (count===3 ? 7 : 4) ||
        [...ages].some(age => !Number.isInteger(age) || age < 0 || age > 17)) return [];
    if (!options.hotel) options.explore = true;
    const rooms = Array.from({length:count}, (_,i)=>({...options, adults:Math.ceil((adults-i)/count), ages:[]}));
    // Start with the smaller room. Alternate the youngest children between
    // adults without changing ages, including infants and twins.
    [...ages].sort((a,b)=>a-b).forEach((age,i)=>rooms[(adults+i)%count].ages.push(age));
    return rooms;
  }
  const split = query => divide(query,2);
  const splitThree = query => divide(query,3);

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

  function byTrip(offers, now, today) {
    const index = new Map(), seen = new Set();
    for (const offer of offers) {
      const id = key(offer, now, today);
      if (!id || seen.has(offer.id)) continue;
      seen.add(offer.id);
      if (!index.has(id)) index.set(id, []);
      index.get(id).push(offer);
    }
    // Two cheaper IDs may be occupied by other rooms. Every later candidate
    // has at least ten valid replacements, so the pairing work stays bounded.
    for (const group of index.values()) {
      group.sort((a,b)=>a.price-b.price);
      if (group.length > limit+2) group.length = limit+2;
    }
    return index;
  }

  // Every list is prefiltered against its own room query.
  function combine(lists, now) {
    if (!lists.every(Array.isArray) || !Number.isFinite(now)) return [];
    const today = day.format(now);
    const [a,b,c] = lists.map(rows=>byTrip(rows,now,today));
    const matches = [];
    for (const [id, group] of a) {
      if (!b.has(id) || (c && !c.has(id))) continue;
      const partners = c ? c.get(id) : [null];
      for (const first of group) for (const second of b.get(id)) {
        if (first.id === second.id) continue;
        const until = Math.min(Date.parse(first.expiresAt), Date.parse(second.expiresAt));
        for (const third of partners) {
          if (third && (third.id === first.id || third.id === second.id)) continue;
          const total = first.price + second.price + (third ? third.price : 0);
          if (!Number.isSafeInteger(total)) continue;
          const expiry = third ? Math.min(until, Date.parse(third.expiresAt)) : until;
          matches.push({first, second, ...(third && {third}), total, expiresAt:new Date(expiry).toISOString()});
        }
      }
    }
    return matches.sort((a,b)=>a.total-b.total || a.first.departureDate.localeCompare(b.first.departureDate)).slice(0,limit);
  }
  const match = (a,b,now=Date.now()) => combine([a,b],now);
  const matchThree = (a,b,c,now=Date.now()) => combine([a,b,c],now);
  return {split, match, splitThree, matchThree};
})();

// Each calculation has its own lifetime. A change of dates, party or filters
// cancels the previous requests before they can change the current results.
function showRoomSearch(panel, query, filters, accepts, budget, offerDuration, count) {
  const pair=roomSearch.split(query);
  const key=pair.length ? JSON.stringify([pair,filters]) : '';
  if (panel.roomKey===key && !count) return;
  panel.cancelRooms?.();
  panel.roomKey=key;
  panel.replaceChildren();
  panel.hidden=!pair.length;
  if (!pair.length) return;
  const triple=roomSearch.splitThree(query);
  const rooms=count===3 && triple.length ? triple : pair;
  const three=rooms.length===3;
  const all=three?'три номера':'оба номера';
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
    (room.ages.length?' · '+(room.ages.length===1?'возраст ребёнка':'возраст детей')+' — '+room.ages.join(', '):'');
  const price=n=>n.toLocaleString('ru-KG')+' сом';
  const distinct=[];
  const indices=rooms.map(room=>{
    const found=distinct.findIndex(r=>r.adults===room.adults && r.ages.join()===room.ages.join());
    return found===-1 ? distinct.push(room)-1 : found;
  });
  const repeated=distinct.length<rooms.length;
  const head=add(panel,'div','','pl-room-head');
  add(head,'h3',triple.length?'Размещение по номерам':'Размещение в двух номерах');
  const switches=[];
  if (triple.length) {
    const controls=add(head,'div','','pl-room-count');
    controls.setAttribute('role','group');
    controls.setAttribute('aria-label','Количество номеров');
    for (const n of [2,3]) {
      const button=add(controls,'button',n+' номера');
      button.type='button';
      button.setAttribute('aria-pressed',String(rooms.length===n));
      if (rooms.length!==n) button.onclick=()=>showRoomSearch(panel,query,filters,accepts,budget,offerDuration,n);
      switches.push(button);
    }
    if (count) switches[rooms.length-2].focus({preventScroll:true});
  }
  const grid=add(panel,'div','','pl-room-plan');
  rooms.forEach((room,i)=>{
    const cell=add(grid,'div');
    add(cell,'b','Номер '+(i+1));
    cell.append(describe(room));
  });
  const intro=add(panel,'p',repeated?
    'Для одинакового состава проверим цену один раз. Наличие дополнительных номеров уточнит менеджер.':
    'Проверим каждый номер отдельно и сравним варианты в одном отеле на одни даты.');
  const action=add(panel,'button','Проверить по номерам','btn primary');
  action.type='button';
  const note=add(panel,'p');
  note.setAttribute('role','status');
  const results=add(panel,'div');
  function expire(){
    if(signal.aborted) return;
    results.replaceChildren();
    intro.hidden=false;
    note.textContent='Время действия цены истекло. Проверьте номера ещё раз.';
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
    const label=three?'три номера':'два номера';
    const ask=add(results,'button','Запросить '+label,'btn whatsapp');
    ask.type='button';
    ask.onclick=()=>request([query.hotel || query.country,'Проверьте '+label+' в одном отеле.',
      ...rooms.map((r,i)=>'Номер '+(i+1)+' — '+describe(r))].join('\n'));
  }
  action.onclick=async()=>{
    if(action.disabled || signal.aborted) return;
    action.disabled=true;
    switches.forEach(button=>button.disabled=true);
    intro.hidden=true;
    results.replaceChildren();
    clearTimeout(timer);
    let interrupted=false;
    const alternative=triple.length && !three?' Можно проверить три номера.':'';
    try {
      const offers=[];
      for(const [i,room] of distinct.entries()){
        note.textContent=distinct.length===1?'Проверяем стоимость одного номера…':
          'Проверяем состав '+(i+1)+' из '+distinct.length+'…';
        const list=await tourQuotes.search(room,signal,undefined,info=>{interrupted=!!info.retryAfter;});
        if(signal.aborted) return;
        if(interrupted) throw Error('Paused');
        const valid=list.filter(accepts);
        offers.push(valid);
        if(!valid.length) break;
      }
      const matches=offers.length!==distinct.length ? [] : distinct.length===1 ?
        offers[0].filter(r=>Date.parse(r.expiresAt)>Date.now()).sort((a,b)=>a.price-b.price)
          .map(first=>({first,expiresAt:first.expiresAt})) :
        distinct.length===2 ? roomSearch.match(...offers) : roomSearch.matchThree(...offers);
      const hotels=new Set();
      const shown=matches.filter(({first,total})=>{
        const id=[first.hotel,first.destination].join('|');
        if (hotels.has(id) || budget && (total??first.price)>budget) return false;
        hotels.add(id);return true;
      }).slice(0,3);
      action.hidden=true;
      if(!shown.length) return fallback('Подтвердить '+all+' онлайн не удалось.'+alternative);
      note.textContent=distinct.length===1?'Указана цена одного номера.':
        repeated?'Повторный номер и общую стоимость уточнит менеджер.':
        (three?'Это три отдельных тарифа.':'Это два отдельных тарифа.')+
        ' Совпадение рейсов и наличие всех номеров проверит менеджер.';
      for(const {first,second,third,total,expiresAt} of shown){
        const card=add(results,'div','','pl-room-match');
        const itinerary=[first.hotel,first.destination,displayDate(first.departureDate,true),
          offerDuration(first),first.operator].filter(Boolean);
        add(card,'strong',itinerary[0]);
        add(card,'p',itinerary.slice(1).join(' · '));
        const lines=indices.map((index,i)=>{
          const label='Номер '+(i+1)+' · '+describe(rooms[i]);
          const o=[first,second,third][index];
          const conditions=indices.indexOf(index)!==i?'по запросу':
            [o.room,tourvisorMealName(o),price(o.price)].filter(Boolean).join(' · ');
          add(card,'p','Номер '+(i+1)+' · '+conditions);
          return label+' — '+conditions;
        });
        if (!repeated) add(card,'strong','Сумма '+(three?'трёх':'двух')+' предложений — '+price(total));
        const ask=add(add(card,'div'),'button','Уточнить '+all,'btn whatsapp');
        ask.type='button';
        ask.onclick=()=>request([...itinerary,...lines,
          'Проверьте общую стоимость, совместное наличие и рейсы для всех номеров.'].join('\n'),expiresAt);
      }
      timer=setTimeout(expire,Math.max(0,Math.min(...shown.map(r=>Date.parse(r.expiresAt)))-Date.now()));
    } catch(error) {
      if(signal.aborted) return;
      interrupted ||= !!error?.retryAfter;
      results.replaceChildren();
      action.hidden=true;
      fallback('Сейчас получить все цены не удалось.'+(interrupted || !alternative ?
        ' Можно передать состав менеджеру.':alternative));
    } finally {
      if(!interrupted) switches.forEach(button=>button.disabled=false);
    }
  };
}
