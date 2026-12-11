import {incidentEvidence, incidentLocalities} from './massacre-evidence.mjs';

const roleOrder = [
  'force', 'survivor', 'victim', 'relative', 'witness', 'recorder',
  'testimony', 'photograph', 'reporting', 'investigation', 'scholarship',
  'researcher', 'register', 'memorial', 'literature', 'artwork', 'participant',
  'personLinks', 'eventLinks', 'context',
];

export function villageSelection(filtered, state, language) {
  const incidents = filtered.filter(event => event.kind === '민간인 학살')
    .sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const byPlace = new Map();
  for (const incident of incidents) {
    for (const locality of incidentLocalities(incident)) {
      if (!byPlace.has(locality.id)) byPlace.set(locality.id, {...locality, events:[]});
      byPlace.get(locality.id).events.push(incident);
    }
  }
  const places = [...byPlace.values()].sort((a,b) => a.label[language].localeCompare(b.label[language], language));
  const village = byPlace.get(state.villageId);
  const events = village ? village.events : incidents;
  const event = events.find(item => item.id === state.eventId) || events[0];
  return {incidents, places, village, events, event};
}

export function mountVillageRelationships(root, {data, filtered, language, u, esc, label, date, safeURL, state, onSelectEvent, sourceCredits}) {
  const people = new Map(data.people.map(person => [person.id,person]));
  const materials = new Map(data.sources.map(source => [source.id,source]));
  const visibleEvents = new Map(filtered.map(event=>[event.id,event]));
  const foldAction = `<span class="village-action" aria-hidden="true"><span class="village-expand">${u('treeExpand')}</span><span class="village-collapse">${u('treeCollapse')}</span></span>`;
  const personButton = person => `<button class="text-button" type="button" data-person="${esc(person.id)}">${esc(person.displayName)}</button>`;
  const recordButton = event => `<button class="text-button" type="button" data-record="${esc(event.id)}">${esc(event.title)}</button>`;
  function sourceAnchor(source) {
    return `<a href="${safeURL(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)} ↗</a>`;
  }
  function row(edge, relation = '') {
    const material = materials.get(edge.materialId), person = people.get(edge.personId);
    let name = relation || esc(edge.label);
    let metadata = '';
    if (person) {
      name = personButton(person);
    } else if (material) {
      name = sourceAnchor(material);
      metadata = `<small>${[esc(material.publisher),label(material.genre),u('lang_'+material.language),esc(material.published)].filter(Boolean).join(' · ')}</small>`;
      if (material.originalTitle && material.originalTitle !== material.title) {
        metadata += `<small>${u('originalTitle')} · <bdi lang="${esc(material.language)}">${esc(material.originalTitle)}</bdi></small>`;
      }
      metadata += sourceCredits?.(material) || '';
    }
    const urls = new Set(material ? [material.url] : []);
    const citations = [];
    for (const id of edge.sourceIds) {
      const source = materials.get(id);
      if (source && !urls.has(source.url)) {
        citations.push(sourceAnchor(source));
        urls.add(source.url);
      }
    }
    return `<li><strong>${name}</strong>${metadata}${edge.note ? `<p>${esc(edge.note)}</p>` : ''}
      ${citations.length ? `<div class="village-citations"><span>${u('evidenceSources')}</span><ul>${citations.map(link=>`<li>${link}</li>`).join('')}</ul></div>` : ''}</li>`;
  }
  function renderSelection(model) {
    const {places, events, event} = model;
    const localityOptions = places.map(place => `<option value="${esc(place.id)}">${esc(place.label[language])}</option>`).join('');
    const eventOptions = events.map(item => `<option value="${esc(item.id)}">${date(item)} · ${esc(item.title)}</option>`).join('');
    const groups = new Map();
    function add(role, item) {
      if (!groups.has(role)) groups.set(role,[]);
      groups.get(role).push(item);
    }
    for (const edge of incidentEvidence(data,event)) add(edge.role,row(edge));
    for (const edge of data.personRelations || []) {
      if (edge.eventId === event.id) add('personLinks',row(edge,
        `${personButton(people.get(edge.from))} → ${label(edge.type)} → ${personButton(people.get(edge.to))}`));
    }
    for (const edge of data.relations) {
      if (edge.from !== event.id && edge.to !== event.id) continue;
      if (visibleEvents.has(edge.from) && visibleEvents.has(edge.to)) add('eventLinks',row(edge,
        `${recordButton(visibleEvents.get(edge.from))} → ${label(edge.type)} → ${recordButton(visibleEvents.get(edge.to))}`));
    }
    const localityNames = incidentLocalities(event).map(place => esc(place.label[language]));
    const roles = roleOrder.filter(role => groups.has(role)).map(role => {
      const edges = groups.get(role);
      return `<details class="village-role" data-village-role="${role}" ${state.openRoles.has(role) ? 'open' : ''}>
        <summary><span>${u('villageRole_'+role)} <small>(${edges.length})</small></span>${foldAction}</summary>
        <ul class="village-entries">${edges.join('')}</ul></details>`;
    }).join('');
    return `<div class="village-pickers">
      <label>${u('villagePicker')}<select data-village-place><option value="">${u('villageAllPlaces')}</option>${localityOptions}</select></label>
      <label>${u('villageIncidentPicker')}<select data-village-event>${eventOptions}</select></label>
      </div>
      <article class="village-incident" data-village-incident="${esc(event.id)}">
        <time datetime="${esc(event.date)}">${date(event)}</time>
        <h3><button type="button" data-record="${esc(event.id)}">${esc(event.title)}</button></h3>
        <p class="village-location">${esc(event.place)}</p><p>${esc(event.summary)}</p>
        ${localityNames.length > 1 ? `<p class="village-scope">${u('villageScope')} · ${localityNames.join(' / ')}</p>` : ''}
        <details class="village-review" data-village-review ${state.reviewOpen ? 'open' : ''}><summary><span>${u('reviewNote')} · ${label(event.review)}${event.dateDisputed ? ` · ${u('dateDisputed')}` : ''}</span>${foldAction}</summary><p>${esc(event.note)}</p></details>
        <div class="village-branches">${roles}</div>
      </article>`;
  }
  function paint() {
    const model = villageSelection(filtered,state,language);
    if (state.eventId !== model.event?.id) {
      state.openRoles = new Set();
      state.reviewOpen = false;
    }
    state.eventId = model.event?.id || '';
    state.villageId = model.village?.id || '';
    state.openRoles ||= new Set();
    root.innerHTML = `<summary><span>${u('villageRelationships')} <small>${u('villageCount',{count:model.incidents.length})}</small></span>${foldAction}</summary>
      <div class="village-body">${model.event ? renderSelection(model) : `<p>${u('villageNoIncidents')}</p>`}</div>`;
    if (model.event) {
      root.querySelector('[data-village-place]').value = state.villageId;
      root.querySelector('[data-village-event]').value = state.eventId;
    }
  }
  root.open = state.open;
  paint();
  root.addEventListener('toggle', e => {
    if (e.target === root) state.open = root.open;
    if (e.target.hasAttribute('data-village-review')) state.reviewOpen = e.target.open;
    if (e.target.hasAttribute('data-village-role')) {
      const role = e.target.dataset.villageRole;
      if (e.target.open) state.openRoles.add(role);
      else state.openRoles.delete(role);
    }
  },true);
  root.addEventListener('change', e => {
    const isPlace = e.target.matches('[data-village-place]');
    if (isPlace) state.villageId = e.target.value;
    else if (e.target.matches('[data-village-event]')) {
      if (e.target.value !== state.eventId) {
        state.openRoles.clear();
        state.reviewOpen = false;
      }
      state.eventId = e.target.value;
    } else return;
    paint();
    if (state.eventId) onSelectEvent?.(state.eventId);
    root.querySelector(isPlace ? '[data-village-place]' : '[data-village-event]').focus({preventScroll:true});
  });
}
