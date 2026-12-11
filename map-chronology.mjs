import {unitChronologies} from './unit-chronology.mjs';

export function chronologicalEvents(events) {
  return [...events].sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function availableMapYears(events) {
  const years = new Set();
  for (const event of events) {
    const start = Number(event.date.slice(0,4));
    const end = Number((event.endDate || event.date).slice(0,4));
    for (let year = start; year <= end; year++) years.add(String(year));
  }
  return [...years].sort();
}

export function visibleUnitTransfers(unit, events) {
  const byId = new Map(events.map(event => [event.id,event]));
  return (unit?.transfers || [])
    .filter(transfer => byId.has(transfer.fromEventId) && byId.has(transfer.toEventId))
    .map(transfer => ({...transfer, from:byId.get(transfer.fromEventId), to:byId.get(transfer.toEventId)}));
}

export function mountMapChronology({root, events, steps, transfers, filters, sources, t, date, esc, safeURL, placeOf, coordinateCaption, onStep, onFit}) {
  const active = Boolean(filters.year || filters.unit);
  const years = availableMapYears(events);
  if (filters.year && !years.includes(filters.year)) years.push(filters.year);
  const option = (value, label, selected) =>
    `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`;
  const units = ['KR','US'].map(country =>
    `<optgroup label="${esc(t('mapCountry'+country))}">${unitChronologies.filter(unit => unit.country === country)
      .map(unit => option(unit.id, t(unit.labelKey), filters.unit)).join('')}</optgroup>`).join('');
  const sourceLinks = ids => [...new Set(ids)].map(id => sources.find(source => source.id===id)).filter(Boolean)
    .map(source => `<li><a href="${safeURL(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a></li>`).join('');
  const transferCards = transfers.map((transfer,index) => `<aside class="map-transfer">
    <strong>${esc(t('mapChronoTransfer'))}</strong>
    <p>${esc(transfer.from.place)} → ${esc(transfer.to.place)}</p>
    <p>${esc(t(transfer.noteKey))}</p>
    <button type="button" class="outline-button" data-chrono-transfer="${index}">${esc(t('mapChronoShowEndpoints'))}</button>
    <details><summary>${esc(t('evidenceSources'))}</summary><ul>${sourceLinks(transfer.sourceIds)}</ul></details></aside>`).join('');
  const stepControls = active && steps.length ? `<div class="map-step-controls">
    <label><span>${esc(t('mapChronoEvent'))}</span><select id="atlas-chrono-event">${steps.map(event =>
      option(event.id, date(event)+' · '+event.title, '')).join('')}</select></label>
    <div class="map-step-buttons">
      <button type="button" class="outline-button" id="atlas-chrono-prev" aria-label="${esc(t('mapChronoPrevious'))}">←</button>
      <span id="atlas-chrono-position" role="status"></span>
      <button type="button" class="outline-button" id="atlas-chrono-next" aria-label="${esc(t('mapChronoNext'))}">→</button>
    </div></div>` : '';
  root.querySelector('.atlas-status').insertAdjacentHTML('beforebegin', `<section class="map-chronology" id="atlas-chronology" aria-labelledby="atlas-chronology-title">
    <h3 id="atlas-chronology-title">${esc(t('mapChronoHeading'))}</h3>
    <div class="map-chrono-filters">
      <label><span>${esc(t('yearHeading'))}</span><select id="atlas-chrono-year">${option('', t('mapChronoAllYears'), filters.year)}${years.sort().map(year => option(year,year,filters.year)).join('')}</select></label>
      <label><span>${esc(t('mapChronoUnit'))}</span><select id="atlas-chrono-unit">${option('',t('mapChronoAllUnits'),filters.unit)}${units}</select></label>
    </div>${stepControls}
    ${active ? `<p>${esc(t(steps.length ? 'mapChronoHint' : 'mapChronoEmpty'))}</p>` : ''}
    ${transferCards}
  </section>`);
  if (!active || !steps.length) return () => {};
  root.querySelector('.atlas-caption').insertAdjacentHTML('beforebegin','<article class="map-chrono-card" id="atlas-chrono-card"></article>');
  if (transfers.length) root.querySelector('#atlas-chrono-card').insertAdjacentHTML('beforebegin',
    `<p class="map-transfer-key"><span aria-hidden="true"></span>${esc(t('mapChronoTransferKey'))}</p>`);
  const eventSelect = root.querySelector('#atlas-chrono-event');
  const previous = root.querySelector('#atlas-chrono-prev');
  const next = root.querySelector('#atlas-chrono-next');
  const position = root.querySelector('#atlas-chrono-position');
  root.querySelectorAll('[data-chrono-transfer]').forEach(button => button.addEventListener('click',() => {
    const transfer = transfers[Number(button.dataset.chronoTransfer)];
    onFit([placeOf(transfer.from),placeOf(transfer.to)]);
  }));
  let index = 0;
  previous.addEventListener('click',() => {if (index > 0) onStep(steps[index-1]);});
  next.addEventListener('click',() => {if (index+1 < steps.length) onStep(steps[index+1]);});
  eventSelect.addEventListener('change',() => onStep(steps[eventSelect.selectedIndex]));
  return id => {
    index = steps.findIndex(event => event.id === id);
    if (index < 0) return;
    const event = steps[index], place = placeOf(event);
    eventSelect.value = event.id;
    previous.disabled = index === 0;
    next.disabled = index === steps.length-1;
    position.textContent = t('mapChronoPosition',{index:index+1,total:steps.length});
    const memberships = unitChronologies.filter(unit => !filters.unit || filters.unit === unit.id).flatMap(unit => {
      const entry = unit.events.find(item => item.eventId === event.id);
      return entry ? [{unit,entry}] : [];
    });
    const sourceIds = memberships.length ? memberships.flatMap(({entry}) => entry.sourceIds) : event.sourceIds;
    const links = sourceLinks(sourceIds);
    const placeNote = place
      ? `<a href="${safeURL(place.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(coordinateCaption(place))}</a>`
      : esc(t('mapNoSinglePoint'));
    root.querySelector('#atlas-chrono-card').innerHTML = `<time datetime="${esc(event.date)}">${esc(date(event))}</time>
      <h4><button type="button" data-atlas-detail="${esc(event.id)}">${esc(event.title)}</button></h4>
      <p>${esc(event.place)} · ${placeNote}</p>
      ${memberships.map(({unit,entry}) => `<p><strong>${esc(t(unit.labelKey))}</strong> · ${esc(t(entry.noteKey))}</p>`).join('')}
      ${links ? `<details><summary>${esc(t('evidenceSources'))}</summary><ul>${links}</ul></details>` : ''}`;
  };
}
