import { mountRelationshipExamples } from './relationship-examples.mjs';
import { mountVillageRelationships } from './village-relationships.mjs';
import { incidentEvidence, incidentLocalities } from './massacre-evidence.mjs';
import { historicalSettings, settingTag, chronologySettingTag, laneFlag } from './setting-tag.mjs';
import { filterEvents, relatedGraph, exportSelection, exportMaterials, filterSources, editionsOf, uniqueSources, dateLabel, LITERATURE_GENRES } from './core.mjs';
import { languages, resolveLanguage, translate, term, localizeData } from './i18n.mjs';

import { mapLocation, defaultMapFilters, parseMapFilters, writeMapFilters, exportMapLocations } from './map-core.mjs';
import { mountAtlas, locationInset } from './map-view.mjs';
import { installMediaFallback } from './media.mjs';
import { indexPreviews, previewContent, installPreviews } from './media-preview.mjs';
import { LANES, timelineRows, chronologyYears, retrieve, generateExtractive } from './graph-rag.mjs';
installMediaFallback();
const compactLayout=matchMedia('(max-width:960px)');

const $ = selector => document.querySelector(selector);
const communityLink = $('[data-community-link]');
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL = value => { try { const url = new URL(value); return url.protocol === 'https:' ? esc(url.href) : '#'; } catch { return '#'; } };
let base, data, catalogs, bundle, graphIndex, providers, language = 'ko', filtered = [], currentView = 'compare', selected = 'e-phong', activeDialog = null, sourcesShown = [];
let chronologyLayout = 'tracks';
let chronologyOrientation = 'vertical';
const caseState = {mode:'caseNetwork', focus:'p-do-ba', open:location.hash === '#relationship-examples'};
const openTreeKeys = new Set();
const villageState = {open:location.hash !== '#relationship-examples', eventId:'', villageId:''};
let renderedSearch = location.search;
let timelineResizeObserver;
let foundationIndex = [], foundationQuery = '', foundationGrouping = 'board';
let foundationSources = new Map();
let foundationEvents = new Map();
let previews = new Map();
const closePreview = installPreviews(document, id => previewContent(previews.get(id) || [], language, t));
function previewControl(record) {
  if (!previews.has(record.id)) return '';
  return `<details class="media-preview" data-preview="${esc(record.id)}"><summary>${u('mediaPreview')}</summary><div class="preview-content"></div></details>`;
}

let ragQuery='', ragSubmitted=false, ragAnswer;
const libraryFilters = {type:'',language:'',topic:'',translations:''};
let atlas, world, mapController, mapViewport, mapBasemap='street';
let mapPopupIds=[];
let mapFilters=defaultMapFilters();
const controls = { q: '#search', topic:'#event-topic', timeline:'#timeline-track', setting:'#event-setting', region: '#region', kind: '#kind', from: '#from-year', to: '#to-year', review: '#review', sort: '#sort' };
const getFilters = () => Object.fromEntries(Object.entries(controls).map(([key, selector]) => [key, $(selector).value]));
const source = id => data.sources.find(s => s.id === id);
const event = id => data.events.find(e => e.id === id);
const person = id => data.people.find(p => p.id === id);
const t = (key, values) => translate(bundle, key, values);
const u = (key, values) => esc(t(key, values));
const label = value => esc(term(bundle, value));
const date = e => esc(dateLabel(e, language));
const chronologyPlace = record => chronologySettingTag(record, atlas, bundle);
const laneLabel = lane => `${laneFlag(lane)}${u('lane_'+lane)}`;

function setLanguage(next, remember = true, filters = getFilters()) {
  language = resolveLanguage(next);
  bundle = catalogs[language];
  data = localizeData(base, bundle, Object.values(catalogs), language);
  previews = indexPreviews(data);
  foundationSources = new Map();
  foundationEvents = new Map();
  const eventIdsBySource = new Map();
  for (const event of data.events) {
    for (const id of event.sourceIds) {
      if (!eventIdsBySource.has(id)) eventIdsBySource.set(id,new Set());
      eventIdsBySource.get(id).add(event.id);
    }
  }
  for (const item of data.sources) {
    const url = new URL(item.url);
    if (['kovietpeace.org','www.kovietpeace.org'].includes(url.hostname) && url.searchParams.has('idx')) {
      const postId = url.searchParams.get('idx');
      foundationSources.set(postId, item);
      const ids = foundationEvents.get(postId) || new Set();
      for (const id of [...(item.relatedEventIds || []),...(eventIdsBySource.get(item.id) || [])]) ids.add(id);
      foundationEvents.set(postId,ids);
    }
  }
  const eventPreviewCandidates = new Map();
  for (const post of foundationIndex) {
    if (!post.imageCount) continue;
    const record = foundationSources.get(post.id);
    const key = 'foundation-'+post.id;
    const source = record || {title:post.label[language],url:`https://kovietpeace.org/${post.board}/?bmode=view&idx=${post.id}`};
    const entries = previews.get(record?.id) || [{source,story:t('foundationAttachedImages',{count:post.imageCount})}];
    previews.set(key,entries);
    if (!record) continue;
    if (!previews.has(record.id)) previews.set(record.id,entries);
    for (const eventId of foundationEvents.get(post.id) || []) {
      if (!eventPreviewCandidates.has(eventId) || post.board === 'cenotaph') eventPreviewCandidates.set(eventId,entries);
    }
  }
  for (const [eventId,entries] of eventPreviewCandidates) {
    if (!previews.has(eventId)) previews.set(eventId,entries);
  }
  document.documentElement.lang = language;
  document.title = t('pageTitle');
  $('meta[name="description"]').content = t('description');
  document.querySelectorAll('[data-i18n]').forEach(el => {el.textContent = t(el.dataset.i18n);});
  // Only trusted, repository-owned translations may contain presentation markup.
  document.querySelectorAll('[data-i18n-html]').forEach(el => {el.innerHTML = t(el.dataset.i18nHtml);});
  for (const attribute of ['aria-label','placeholder']) {
    document.querySelectorAll(`[data-i18n-${attribute}]`).forEach(el => el.setAttribute(attribute,t(el.getAttribute(`data-i18n-${attribute}`))));
  }
  for (const [key, emptyKey] of [['region','allRegions'],['kind','allKinds'],['review','allReviews'],['topic','allTopics']]) {
    const select = $(controls[key]);
    select.replaceChildren(new Option(t(emptyKey), ''));
    [...new Set(base.events.flatMap(e=>key==='topic' ? e.topics || [] : e[key]))].sort((a,b)=>term(bundle,a).localeCompare(term(bundle,b),language))
      .forEach(value => select.add(new Option(term(bundle,value),value)));
  }
  $(controls.setting).replaceChildren(
    new Option(t('allSettings'), ''),
    ...historicalSettings.map(value => new Option(term(bundle,value),value)),
  );
  Object.entries(filters).forEach(([key,value]) => {$(controls[key]).value = value;});
  if (!$('#sort').value) $('#sort').value = 'date-asc';
  $('#language-select').value = language;
  if (communityLink) {
    const destination = new URL(communityLink.href);
    destination.searchParams.set('lang',language);
    communityLink.href = destination.href;
  }
  document.querySelectorAll('[data-board-link]').forEach(link=>link.href=`board.html?lang=${language}`);
  document.querySelectorAll('[data-visual-link]').forEach(link=>link.href=`visual-search.html?lang=${language}`);
  if (remember) {try {localStorage.setItem('vietnam-peace-language',language);} catch { /* Storage is optional. */ }}
  update();
  if ($('#record-dialog').open && activeDialog) {
    const {kind,id} = activeDialog;
    if (kind === 'record') showRecord(id);
    if (kind === 'person') showPerson(id);
    if (kind === 'evidence') showEvidence(id);
  }
}
function badge(e) {
  const klass = e.dateDisputed ? 'warning' : e.review === '복수 출처 대조' ? 'verified' : '';
  return `<span class="chip ${klass}">${e.dateDisputed ? u('dateDisputed') : label(e.review)}</span>`;
}
function originalTitle(s) {
  return s.title !== s.originalTitle ? `<span class="original-title">${u('originalTitle')}: <bdi lang="${esc(s.language || 'ko')}">${esc(s.originalTitle)}</bdi></span>` : '';
}
function suggestLink(id) {
  if (!communityLink) return '';
  const destination = new URL(communityLink.href);
  destination.searchParams.set('tab','write');
  destination.searchParams.set('target',id);
  return `<a class="text-button" href="${esc(destination.href)}">${u('suggestEdit')} ↗</a>`;
}
function sourceLinks(ids) {
  return uniqueSources(ids.map(source).filter(Boolean)).map(s => {
    const link = `<a class="source-link" href="${safeURL(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗<span>${esc(s.publisher)} · ${esc(s.access)}</span>${originalTitle(s)}</a>`;
    return previews.has(s.id) ? `<div class="source-with-preview" data-preview-host>${link}${previewControl(s)}</div>` : link;
  }).join('');
}
function personPills(ids) {
  return ids.map(person).filter(Boolean).map(p => `<button class="person-pill" data-person="${esc(p.id)}">${esc(p.displayName)}<small>${esc(p.displayName === p.name ? p.qualifier : p.role)}</small></button>`).join('');
}
function persistURL() {
  const params = new URLSearchParams({lang:language});
  Object.entries(getFilters()).forEach(([k,v]) => { if (v && !(k === 'sort' && v === 'date-asc')) params.set(k,v); });
  params.set('view',currentView);
  if (chronologyLayout === 'unified') params.set('layout', 'unified');
  if (chronologyOrientation === 'horizontal') params.set('orientation', 'horizontal');
  if (currentView === 'database' && foundationGrouping === 'year') params.set('foundation-group','year');
  writeMapFilters(params,mapFilters);
  if(mapBasemap!=='street')params.set('map-basemap',mapBasemap);
  const urlEvent = currentView === 'tree' && villageState.open && villageState.eventId ? villageState.eventId : selected;
  if (urlEvent) params.set('event',urlEvent);
  if (currentView === 'tree' && villageState.villageId && incidentLocalities(urlEvent).some(place => place.id === villageState.villageId)) {
    params.set('village',villageState.villageId);
  }
  Object.entries(libraryFilters).forEach(([key,value])=>{if(value)params.set(`material-${key}`,value);});
  history.replaceState(null,'',`${location.pathname}?${params.toString()}${location.hash}`);
  renderedSearch = location.search;
}
function update() {
  if (currentView === 'compare' && chronologyLayout === 'unified' && !['date-asc','date-desc'].includes($('#sort').value)) {
    $('#sort').value = 'date-asc';
  }
  const f = getFilters();
  const invalid = !!(f.from && f.to && Number(f.from) > Number(f.to));
  $('#year-error').hidden = !invalid;
  filtered = invalid ? [] : filterEvents(data, f, language);
  if (!filtered.some(e => e.id === selected)) selected = filtered[0]?.id || '';
  $('#result-count').textContent = t('resultCount',{count:filtered.length,total:data.events.length});
  $('#active-filters').innerHTML = Object.entries(f).filter(([k,v]) => v && k !== 'sort').map(([k,v]) => `<span class="chip filter-chip">${k==='timeline'?u('lane_'+v):label(v)}<button data-clear="${k}" aria-label="${u('removeFilter',{value:(k==='timeline'?t('lane_'+v):term(bundle,v))})}">×</button></span>`).join('');
  renderSummary(); renderView(); persistURL();
}
function renderSummary() {
  const counts = new Map();
  filtered.forEach(e => {const decade = `${e.date.slice(0,3)}0`; counts.set(decade, (counts.get(decade) || 0) + 1);});
  const decades=data.events.map(e=>Math.floor(Number(e.date.slice(0,4))/10)*10);
  const first=Math.min(...decades),last=Math.max(...decades);
  const years = Array.from({length:(last-first)/10+1},(_,i) => first + i*10), max = Math.max(1,...counts.values());
  $('#visual-summary').innerHTML = `<div class="visual-summary"><div class="chart-label"><span>${u('chartHint')}</span><span>${u('chartUnit')}</span></div><div class="bars">${years.map(y => `<div class="bar-cell"><button data-decade="${y}" style="height:${Math.max(4,(counts.get(String(y)) || 0)/max*100)}%" title="${u('decadeLabel',{year:y,count:counts.get(String(y)) || 0})}" aria-label="${u('decadeLabel',{year:y,count:counts.get(String(y)) || 0})}"></button></div>`).join('')}</div><div class="bar-axis">${years.filter((y,i)=>i%2===0||y===last).map(y=>`<span>${y}</span>`).join('')}</div></div>`;
}
function empty(message = t('emptyText')) {
  return `<div class="empty"><h3>${u('emptyTitle')}</h3><p>${esc(message)}</p><button class="outline-button" data-reset>${u('reset')}</button></div>`;
}
function horizontalNavigation() {
  return `<div class="timeline-paging" role="group" aria-label="${u('timelineDirection')}">
    <button type="button" class="outline-button" data-timeline-page="previous" aria-controls="horizontal-events"><span aria-hidden="true">←</span> ${u('timelinePrevious')}</button>
    <button type="button" class="outline-button" data-timeline-page="next" aria-controls="horizontal-events">${u('timelineNext')} <span aria-hidden="true">→</span></button>
  </div>`;
}
function bindTimelinePaging() {
  const scroller = $('#horizontal-events');
  if (!scroller) return;
  const previous = $('[data-timeline-page="previous"]');
  const next = $('[data-timeline-page="next"]');
  function syncButtons() {
    previous.disabled = scroller.scrollLeft <= 1;
    next.disabled = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 1;
  }
  function turnPage(direction) {
    const pinned = scroller.querySelector('thead th:first-child');
    const pinnedWidth = pinned && getComputedStyle(pinned).position === 'sticky' ? pinned.offsetWidth : 0;
    scroller.scrollBy({left: direction * Math.max(1, scroller.clientWidth - pinnedWidth - 16)});
  }
  previous.addEventListener('click', () => turnPage(-1));
  next.addEventListener('click', () => turnPage(1));
  scroller.addEventListener('scroll', syncButtons, {passive:true});
  timelineResizeObserver = new ResizeObserver(syncButtons);
  timelineResizeObserver.observe(scroller);
  syncButtons();
}
function renderView() {
  closePreview();
  timelineResizeObserver?.disconnect();
  const chronology = currentView === 'compare' && chronologyLayout === 'unified';
  $('#chronology-layout').hidden = currentView !== 'compare';
  $('#chronology-layout select').value = chronologyLayout;
  $('#timeline-direction').hidden = currentView !== 'compare' && currentView !== 'timeline';
  $('#timeline-orientation').value = chronologyOrientation;
  for (const option of $('#sort').options) option.disabled = chronology && ['region','title'].includes(option.value);
  mapController?.destroy();mapController=null;
  document.querySelectorAll('.view-nav [data-view]').forEach(b => b.dataset.view === currentView ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current'));
  $('#visual-summary').hidden = ['sources','database','graphrag'].includes(currentView);
  $('#sort option[value="region"]').textContent = t(currentView === 'sources' ? 'sortPublisher' : 'sortRegion');
  if (currentView === 'sources') {renderSources();return;}
  if (currentView === 'database') {renderDatabase();return;}
  if (currentView === 'graphrag') {renderRag();return;}
  if (!filtered.length) { $('#view-content').innerHTML = empty(); return; }
  if (currentView === 'timeline') renderTimeline();
  if (currentView === 'compare') renderComparison();
  if (currentView === 'map') renderMap();
  if (currentView === 'tree') renderTree();
  bindTimelinePaging();
}
function chronologyCard(e, showTrack) {
  return `<article class="chronology-card" data-preview-host>
    ${showTrack ? `<span class="chronology-track lane-${esc(e.timeline)}">${laneLabel(e.timeline)}</span>` : ''}
    ${chronologyPlace(e)}<time datetime="${esc(e.date)}">${date(e)}</time>
    <h3><button data-record="${esc(e.id)}">${esc(e.title)}</button></h3><p>${esc(e.summary)}</p>${badge(e)}
    ${previewControl(e)}<details><summary>${u('evidenceSources')}</summary>${sourceLinks(e.sourceIds)}</details></article>`;
}
function yearMapLink(year, eventId = '') {
  const params = new URLSearchParams({lang:language, view:'map', 'map-year':year});
  if (eventId) params.set('event',eventId);
  if (mapBasemap !== 'street') params.set('map-basemap',mapBasemap);
  if (!eventId || filtered.some(record => record.id === eventId)) {
    for (const [key,value] of Object.entries(getFilters())) {
      if (value && !['sort','from','to'].includes(key)) params.set(key,value);
    }
  }
  if (chronologyOrientation === 'horizontal') params.set('orientation','horizontal');
  if (chronologyLayout === 'unified') params.set('layout','unified');
  const description = u(eventId ? 'mapYearLink' : 'mapYearOverview',{year});
  const content = eventId ? description : `<time>${esc(year)}</time> <span aria-hidden="true">⌖</span>`;
  return `<a class="${eventId ? 'outline-button' : 'map-year-link'}" data-year-map href="?${esc(params.toString())}#atlas-chronology" aria-label="${description}" title="${description}">${content}</a>`;
}
function renderComparison() {
  const f = getFilters();
  const horizontal = chronologyOrientation === 'horizontal';
  if (chronologyLayout === 'unified') {
    const years = chronologyYears(filtered, f.sort === 'date-desc');
    const list = `<div class="chronology-unified">${years.map(({year, events}) =>
      `<section><h3>${yearMapLink(year)}</h3><ol>${events.map(e => `<li>${chronologyCard(e, true)}</li>`).join('')}</ol></section>`
    ).join('')}</div>`;
    $('#view-content').innerHTML = `<p class="tree-intro">${u('chronologyUnifiedHint')} <a href="?lang=${language}&amp;view=database&amp;foundation-group=year#explore">${u('foundationYearLink')}</a></p>
      ${horizontal ? horizontalRail(list, 'chronologyUnified') : list}`;
    return;
  }
  const lanes = LANES.filter(lane => !f.timeline || f.timeline === lane);
  const rows = timelineRows(filtered);
  if (f.sort === 'date-desc') rows.reverse();
  const laneCell = (row, lane) => `<td class="lane-${lane}" data-lane="${lane}"><div class="lane-events">${row.lanes[lane].map(e => chronologyCard(e, false)).join('') || `<span class="muted">${u('noLaneRecord')}</span>`}</div></td>`;
  if (horizontal) {
    const table = `<table class="chronology-table chronology-transposed">
      <thead><tr><th scope="col">${u('yearHeading')}</th>${rows.map(row => `<th scope="col">${yearMapLink(row.year)}</th>`).join('')}</tr></thead>
      <tbody>${lanes.map(lane => `<tr><th scope="row" class="lane-${lane}">${laneLabel(lane)}</th>${rows.map(row => laneCell(row, lane)).join('')}</tr>`).join('')}</tbody>
    </table>`;
    $('#view-content').innerHTML = `<p class="tree-intro">${u('compareHorizontalIntro')}</p>${horizontalRail(table, 'chronologyTracks')}`;
    return;
  }
  $('#view-content').innerHTML = `<p class="tree-intro">${u('compareIntro')}</p><p class="comparison-scroll-note muted">${u('compareScroll')}</p>
    <div class="chronology-scroll" role="region" tabindex="0" aria-label="${u('chronologyTracks')}"><table class="chronology-table"><thead>
    <tr><th scope="col">${u('yearHeading')}</th>${lanes.map(lane => `<th scope="col" class="lane-${lane}">${laneLabel(lane)}</th>`).join('')}</tr>
    </thead><tbody>${rows.map(row => `<tr><th scope="row">${yearMapLink(row.year)}</th>${lanes.map(lane => laneCell(row, lane)).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function horizontalRail(content, labelKey) {
  return `${horizontalNavigation()}<div class="timeline-horizontal-scroll" id="horizontal-events" role="region" tabindex="0" aria-label="${u(labelKey)} · ${u('timelineHorizontal')}">${content}</div>`;
}
function foundationPosting(post) {
  const href = `https://kovietpeace.org/${post.board}/?bmode=view&amp;idx=${post.id}`;
  const title = post.label[language];
  const original = title !== post.originalTitle ? `<small>${u('foundationOriginalTitle')} · <span lang="ko">${esc(post.originalTitle)}</span></small>` : '';
  const places = post.placeNames.length ? `<small lang="vi">${post.placeNames.map(esc).join(' · ')}</small>` : '';
  const dates = (post.reportedDates || []).map(item => `${esc(item.date)}${item.endDate ? ' – '+esc(item.endDate) : ''} (${u('foundationCalendar_'+item.calendar)})`);
  const dateLine = dates.length ? `<small>${u('foundationIncidentDate')} · ${dates.join(' / ')}</small>` : '';
  const events = [...(foundationEvents.get(post.id) || [])].map(id => data.events.find(e => e.id === id)).filter(Boolean);
  const links = events.map(e => `<a href="?lang=${language}&amp;view=timeline&amp;event=${encodeURIComponent(e.id)}#explore">${esc(e.title)}</a>`);
  const related = links.length ? `<small>${u('foundationEventLinks')} · ${links.join(' · ')}</small>` : '';
  return `<li data-preview-host><a href="${href}" target="_blank" rel="noopener noreferrer">${esc(title)} ↗</a>${original}${places}${dateLine}${related}${previewControl({id:'foundation-'+post.id})}</li>`;
}

function villageFoundationIndex(e) {
  if (e.kind !== '민간인 학살') return '';
  const fold = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replaceAll('đ','d');
  const provinces = new Set(['Quảng Nam','Quảng Ngãi','Bình Định','Phú Yên','Khánh Hòa']);
  const aliases = new Set((e.aliases || []).map(fold));
  const matches = foundationIndex.filter(post => post.placeNames.some(name => !provinces.has(name) && aliases.has(fold(name))));
  if (!matches.length) return '';
  return `<details class="foundation-local"><summary>${u('foundationSameLocality',{count:matches.length})}</summary>
    ${['testimony','cenotaph','victims','data'].map(board=>{
      const posts=matches.filter(post=>post.board===board);
      return posts.length ? `<details><summary>${u('foundationBoard_'+board)} · ${posts.length}</summary><ul>${posts.map(foundationPosting).join('')}</ul></details>` : '';
    }).join('')}</details>`;
}
function updateFoundationResults() {
  const root = $('#foundation-results');
  if (!root) return;
  const fold = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replaceAll('đ','d');
  const words = fold(foundationQuery.trim()).split(/\s+/).filter(Boolean);
  const matching = foundationIndex.filter(post => {
    const record = foundationSources.get(post.id);
    const dates = (post.reportedDates || []).flatMap(item => [item.date,item.endDate]);
    const haystack = fold([post.id,post.originalTitle,...Object.values(post.label),...post.placeNames,...dates,record?.searchText,t('foundationBoard_'+post.board)].join(' '));
    return words.every(word => haystack.includes(word));
  });
  $('#foundation-count').textContent = t('foundationResults',{count:matching.length});
  const byYear = foundationGrouping === 'year';
  const groups = new Map();
  for (const post of matching) {
    const key = byYear ? post.reportedDates?.[0].date.slice(0,4) || 'undated' : post.board;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(post);
  }
  const keys = byYear ? [...groups.keys()].sort() : ['testimony','cenotaph','data','victims'].filter(key=>groups.has(key));
  root.innerHTML = keys.map(key => {
    const posts = groups.get(key);
    const title = byYear ? (key === 'undated' ? u('foundationUndated') : esc(key)) : u('foundationBoard_'+key);
    return `<details${words.length?' open':''}><summary>${title} · ${posts.length}</summary><ul>${posts.map(foundationPosting).join('')}</ul></details>`;
  }).join('') || `<p>${u('foundationEmpty')}</p>`;
}
function foundationBrowser() {
  return `<section class="foundation-browser"><h3>${u('foundationIndex')}</h3><p>${u('foundationIntro')}</p><label for="foundation-search">${u('foundationSearch')}</label><input type="search" id="foundation-search" value="${esc(foundationQuery)}"><label for="foundation-group">${u('foundationGroupBy')}</label><select id="foundation-group"><option value="board">${u('foundationGroupBoard')}</option><option value="year"${foundationGrouping==='year'?' selected':''}>${u('foundationGroupYear')}</option></select><p role="status" id="foundation-count"></p><div id="foundation-results"></div></section>`;
}

function renderDatabase() {
  const matches=(s,p)=>p.domains.some(domain=>{const host=new URL(s.url).hostname;return host===domain||host.endsWith('.'+domain);});
  const claimed=new Set(providers.flatMap(p=>data.sources.filter(s=>matches(s,p)).map(s=>s.id)));
  const other=data.sources.filter(s=>!claimed.has(s.id));
  $('#result-count').textContent=t('dbStats',{records:data.sources.length,urls:uniqueSources(data.sources).length});
  $('#view-content').innerHTML=`<p class="tree-intro">${u('dbIntro')}</p><p class="review-note">${u('dbScope')}</p>${foundationBrowser()}<h3>${u('dbNewspapers')}</h3><p>${u('dbNewspaperHelp')}</p><div class="provider-grid">${providers.map(p=>{
    const x=bundle.providers[p.id],records=data.sources.filter(s=>matches(s,p));
    return `<article class="source-card"><span class="chip">${u(p.status==='manual-search'?'dbRecommended':'dbImported')}</span><h3>${esc(x.title)}</h3><p>${esc(x.note)}</p><p>${u('dbCount',{count:records.length})}</p><a href="${safeURL(p.url)}" target="_blank" rel="noopener noreferrer">${u('dbOpen')}</a><p class="muted">${u('dbChecked',{date:p.checkedAt})}</p><details><summary>${u('dbRecords')}</summary>${records.length?sourceLinks(records.map(s=>s.id)):`<p>${u('dbNoRecords')}</p>`}</details></article>`;
  }).join('')}</div><details class="source-card"><summary>${u('dbOther')} · ${other.length}</summary>${sourceLinks(other.map(s=>s.id))}</details>`;
  updateFoundationResults();
  $('#foundation-group').addEventListener('change', e => {
    foundationGrouping = e.target.value;
    updateFoundationResults();
    persistURL();
  });
  $('#foundation-search').addEventListener('input', e => {
    foundationQuery = e.target.value;
    updateFoundationResults();
  });
}
function renderRag() {
  const f=getFilters(),scoped=Object.entries(f).some(([key,value])=>!['q','sort'].includes(key)&&value);
  const result=ragSubmitted?retrieve(graphIndex,ragQuery,{language,eventIds:scoped?filterEvents(data,{...f,q:''},language).map(e=>e.id):undefined}):null;
  ragAnswer=result?generateExtractive(result):null;
  const kindLabel=n=>n.kind==='event'?u('records'):n.kind==='person'?u('people'):u('sources');
  $('#result-count').textContent=t('ragResult',{count:result?.items.length||0});
  $('#view-content').innerHTML=`<p class="tree-intro">${u('ragIntro')}</p><form id="rag-form"><label for="rag-query">${u('ragQuery')}</label><div class="rag-query-row"><input id="rag-query" type="search" maxlength="500" required value="${esc(ragQuery)}" placeholder="${u('ragPlaceholder')}"><button class="primary-button" type="submit">${u('ragSubmit')}</button></div></form><p class="muted">${u('ragScope')}</p><div id="rag-results" aria-live="polite">${!result?`<p>${u('ragNoQuery')}</p>`:!result.items.length?`<p class="review-note">${u('ragEmpty')}</p>`:`<div class="section-heading"><h3>${u('ragExtracts')}</h3><button id="rag-save" class="outline-button">${u('ragSave')}</button></div>${result.items.map(item=>`<article class="source-card rag-extract">${settingTag(item.node,language)}<span class="chip">${kindLabel(item.node)}</span><span class="chip">${u(item.reason==='match'?'ragMatch':'ragNeighbor')}</span>${item.node.date?`<time>${esc(item.node.date)}</time>`:''}<h3>${item.node.kind==='event'?`<button class="text-button" data-record="${esc(item.node.id)}">${esc(item.content.title)}</button>`:item.node.kind==='person'?`<button class="text-button" data-person="${esc(item.node.id)}">${esc(item.content.title)}</button>`:esc(item.content.title)}</h3><p>${esc(item.content.text)}</p><p class="review-note">${esc(item.content.note)}</p>${LITERATURE_GENRES.includes(item.node.genre)?`<p class="literature-note">${u('ragLiterature')}</p>`:''}${sourceLinks(item.citations.map(c=>c.id))}</article>`).join('')}${result.paths.length?`<h3>${u('ragPaths')}</h3><ul class="rag-paths">${result.paths.map(p=>`<li><button data-record="${esc(p.from)}">${esc(event(p.from)?.title)}</button> → ${label(p.type)} → <button data-record="${esc(p.to)}">${esc(event(p.to)?.title)}</button>${sourceLinks(p.sourceIds)}</li>`).join('')}</ul>`:''}<h3>${u('ragGroups')}</h3><p>${u('ragGroupNote')}</p><div class="rag-groups">${result.communities.map(c=>`<span class="chip">${u('lane_'+c.lane)} · ${esc(c.decade)} · ${c.nodeIds.length}</span>`).join('')}</div>`}</div>`;
}
function renderTimeline() {
  const horizontal = chronologyOrientation === 'horizontal';
  const list = `<div class="timeline-list">${filtered.map(e => `<div class="event-card-shell" data-preview-host>
    <button class="event-card ${e.id === selected ? 'selected' : ''}" data-select="${esc(e.id)}" aria-pressed="${e.id === selected}">
      ${chronologyPlace(e)}<time class="event-date" datetime="${esc(e.date)}">${date(e)}</time><span class="chip"><span class="type-dot"></span>${label(e.kind)}</span>${badge(e)}
      <h3>${esc(e.title)}</h3><p>${esc(e.summary)}</p><span class="event-meta"><span>${label(e.region)} · ${u('sourceCount',{count:uniqueSources(e.sourceIds.map(source)).length})}</span><span aria-hidden="true">↗</span></span>
    </button>${previewControl(e)}</div>`).join('')}</div>`;
  $('#view-content').innerHTML = `<div class="timeline-layout${horizontal ? ' horizontal-layout' : ''}">
    ${horizontal ? horizontalRail(list, 'timelineTab') : list}
    <aside id="selected-detail" class="detail-panel" aria-label="${u('selectedDetail')}"></aside></div>`;
  if (horizontal && new URLSearchParams(location.search).get('event') === selected) {
    const rail = $('#horizontal-events');
    const card = rail.querySelector('.event-card.selected');
    rail.scrollLeft += card.getBoundingClientRect().left - rail.getBoundingClientRect().left - rail.clientLeft;
  }
  renderDetail();
}
function recordContext(e) {
  let narrative = '';
  const story = e.workStory || e.imageStory;
  if (story) {
    const material = source(e.workSourceId || e.imageSourceId);
    const heading = e.workStory ? 'workStory' : 'photoStory';
    const action = e.workStory ? (e.graphicImage ? 'workGraphic' : 'workSource') : (e.graphicImage ? 'photoGraphic' : 'photoSource');
    const link = material ? `<a class="source-link" href="${safeURL(material.url)}" target="_blank" rel="noopener noreferrer">${u(action)} ↗<span>${esc(material.publisher)} · ${esc(material.title)}</span></a>` : '';
    narrative = `<h4>${u(heading)}</h4><p>${esc(story)}</p>${link}`;
  }
  const connections = data.relations.filter(r => r.from === e.id || r.to === e.id)
    .map(r => ({other:event(r.from === e.id ? r.to : r.from), type:r.type}))
    .sort((a,b) => a.other.date.localeCompare(b.other.date))
    .map(({other,type}) => {
    return `<button class="person-pill" data-record="${esc(other.id)}">${settingTag(other)}${date(other)} · ${esc(other.title)}<small>${label(type)}</small></button>`;
  }).join('');
  const preview = previews.has(e.id) ? `<div data-preview-host>${previewControl(e)}</div>` : '';
  return preview + narrative + (connections ? `<h4>${u('relatedRecords')}</h4>${connections}` : '');
}
function sourceCredits(source) {
  if (source.creatorIds?.length) {
    const knownNames = new Set(source.creatorIds.map(person).filter(Boolean)
      .flatMap(p => [p.name,p.originalName,...(p.aliases || [])]));
    const otherCredits = (source.creators || []).filter(name => !knownNames.has(name));
    return `<p class="muted">${u('authorCredit')}${otherCredits.length ? ' · '+otherCredits.map(esc).join(' · ') : ''}</p>${personPills(source.creatorIds)}`;
  }
  if (source.creators?.length) return `<p class="muted">${u('authorCredit')} · ${source.creators.map(esc).join(' · ')}</p>`;
  return '';
}

function furtherReading(e) {
  const cited = new Set(e.sourceIds.map(id => source(id).url));
  const materials = uniqueSources(data.sources.filter(s => s.relatedEventIds?.includes(e.id) && !cited.has(s.url)));
  if (!materials.length) return '';
  return `<details class="record-reading"><summary>${u('furtherReading', {count:materials.length})}</summary>${materials.map(s =>
    `<article>${sourceLinks([s.id])}<p>${label(s.genre)} · ${u('lang_'+s.language)}${s.published ? ' · '+esc(s.published) : ''}</p><p>${esc(s.note)}</p></article>`
  ).join('')}</details>`;
}
function eventLocation(e) {
  const place = mapLocation(e, atlas);
  const note = `<p class="muted">${esc(e.locationNote)}</p>`;
  const villageLink = e.kind === '민간인 학살' ? `<a class="outline-button" href="?lang=${language}&amp;view=tree&amp;event=${encodeURIComponent(e.id)}#village-relationships">${u('treeVillageEventLink')}</a>` : '';
  const chronologyLink = yearMapLink(e.date.slice(0,4), e.id) + villageLink;
  if (!place) return `<section class="record-location"><h4>${u('eventGeography')}</h4><p>${esc(e.place)}</p>${note}${chronologyLink}</section>`;
  const sources = atlas.events[e.id].placeEvidenceSourceIds || [];
  const action = filtered.some(item => item.id === e.id)
    ? `<button class="outline-button" data-map="${esc(e.id)}">${u('mapAction')}</button>`
    : `<a class="outline-button" href="?view=map&amp;lang=${language}&amp;event=${encodeURIComponent(e.id)}#explore">${u('mapAction')}</a>`;
  return `<section class="record-location"><h4>${u('eventGeography')}</h4><p>${esc(e.place)}</p><figure>${locationInset(place, world)}<figcaption><strong>${esc(place.label[language])}</strong><br>${u('mapPrecision_'+place.precision)} · ${place.lat.toFixed(4)}, ${place.lng.toFixed(4)}</figcaption></figure>${note}<div class="detail-actions">${action}${chronologyLink}</div><details><summary>${u('mapLocationEvidence')}</summary><a class="source-link" href="${safeURL(place.sourceUrl)}" target="_blank" rel="noopener noreferrer">${u('mapCoordinateSource')} ↗</a>${sourceLinks(sources)}</details></section>`;
}

function personConnections(edges, heading = true) {
  if (!edges.length) return '';
  return `<section class="person-connections">${heading ? `<h4>${u('documentedPersonLinks')}</h4>` : ''}<ul>${edges.map(edge => {
    const personLink = id => `<button class="text-button" data-person="${esc(id)}">${esc(person(id).displayName)}</button>`;
    const context = event(edge.eventId);
    return `<li>${personLink(edge.from)} <span class="relation-caption">${label(edge.type)}</span> ${personLink(edge.to)}<details><summary>${u('connectionSources')} · ${date(context)}</summary><p><button class="text-button" data-record="${esc(context.id)}">${esc(context.title)}</button></p>${sourceLinks(edge.sourceIds)}</details></li>`;
  }).join('')}</ul></section>`;
}
function renderDetail() {
  const e = event(selected); if (!e || !$('#selected-detail')) return;
  $('#selected-detail').innerHTML = `<div class="detail-kicker"><span>${u('selectedDetail')}</span><span>${label(e.region)}</span></div>${chronologyPlace(e)}<time class="event-date">${date(e)}</time>${badge(e)}<h3>${esc(e.title)}</h3><p class="detail-summary">${esc(e.summary)}</p>${eventLocation(e)}${recordContext(e)}${e.people.length ? `<h4>${u('linkedPeople')}</h4>${personPills(e.people)}` : ''}${personConnections((data.personRelations || []).filter(r => r.eventId === e.id))}<h4>${u('reviewNote')}</h4><p class="review-note">${esc(e.note)}</p><h4>${u('evidenceSources')} <span class="muted">${uniqueSources(e.sourceIds.map(source)).length}</span></h4>${sourceLinks(e.sourceIds)}${furtherReading(e)}${villageFoundationIndex(e)}<div class="detail-actions"><button data-record="${e.id}">${u('recordAction')}</button>${suggestLink(e.id)}</div>`;
}
function renderMap() {
  mapController?.destroy();
  mapController=mountAtlas({root:$('#view-content'),events:filtered,sources:data.sources,people:data.people,atlas,world,filters:mapFilters,language,
    t,term:value=>term(bundle,value),date,selected,view:mapViewport,
    onView:value=>{mapViewport=value;},basemap:mapBasemap,onBasemap:value=>{mapBasemap=value;persistURL();},
    popupIds:mapPopupIds,onPopupChange:ids=>{mapPopupIds=ids;},
    onSelect:id=>{selected=id;persistURL();},onRecord:showRecord,
    onFilters:next=>{
      const focusId=document.activeElement?.id;
      if(next.year!==mapFilters.year || next.unit!==mapFilters.unit) {mapViewport=null;mapPopupIds=[];}
      mapFilters=next;renderMap();persistURL();
      if(focusId==='atlas-chrono-year' || focusId==='atlas-chrono-unit')document.getElementById(focusId)?.focus({preventScroll:true});
    },
  });
  if ((mapFilters.year || mapFilters.unit) && !mapController.shown.length) selected = '';
  $('#result-count').textContent=t('mapResultCount',{count:mapController.shown.length,total:filtered.length});
}
function renderTree() {
  const graph = relatedGraph(data, filtered);
  const fold = (key, caption, content, style, accessibleLabel='') =>
    `<details class="${style}" data-tree-key="${esc(key)}"${openTreeKeys.has(key) ? ' open' : ''}><summary${accessibleLabel ? ` aria-label="${accessibleLabel}"` : ''}>${caption}<span aria-hidden="true" class="tree-fold-hint"><span>${u('treeExpand')}</span><span>${u('treeCollapse')}</span></span></summary>${content}</details>`;
  const branch = (id, ancestors = []) => {
    if (ancestors.includes(id)) return '';
    const path = [...ancestors,id];
    const e = event(id), children = graph.edges.filter(edge => edge.from === id);
    const card = `<button class="tree-node" data-record="${esc(id)}">${settingTag(e)}<small>${date(e)}</small>${esc(e.title)}</button>`;
    if (!children.length) return card;
    const list = children.map(edge => `<li><span class="edge-label">${label(edge.type)} <button data-evidence="${data.relations.indexOf(edge)}" aria-label="${u('edgeLabel',{type:term(bundle,edge.type)})}">${u('edgeEvidence')}</button></span>${branch(edge.to,path)}</li>`).join('');
    return card + fold(path.join('/'),u('treeBranches',{count:children.length}),`<ul class="branches">${list}</ul>`,'tree-branch',u('treeBranchesFor',{title:e.title,count:children.length}));
  };
  const people = [...new Set(filtered.flatMap(e => e.people))].map(person);
  const personEdges = (data.personRelations || []).filter(r => filtered.some(e => e.id === r.eventId));
  const trees = graph.roots.map(e => `<div class="tree-group">${branch(e.id)}</div>`).join('');
  const cards = people.map(p => `<button class="person-card" data-person="${esc(p.id)}"><strong>${esc(p.displayName)}</strong>${p.displayName === p.name ? `<span>${esc(p.qualifier)}</span>` : ''}<p>${esc(p.role)}</p></button>`).join('');
  $('#view-content').innerHTML = `<section id="relationship-directory" aria-labelledby="tree-heading">
    <header class="tree-tools"><h3 id="tree-heading">${u('treeTab')}</h3><button type="button" class="outline-button" data-collapse-tree>${u('treeCollapseAll')}</button></header>
    <details id="village-relationships" class="village-relationships"></details>
    <details id="relationship-examples" class="relationship-examples"></details>
    ${fold('events',u('treeEventLinks',{count:graph.edges.length}),`<p class="tree-intro">${u('treeIntro')}</p>${trees || `<p>${u('noConnections')}</p>`}<p class="tree-intro">${u('unlinkedCount',{count:graph.unlinked.length})}</p>`,'tree-section')}
    ${personEdges.length ? fold('person-links',u('treePersonLinks',{count:personEdges.length}),personConnections(personEdges,false),'tree-section') : ''}
    ${people.length ? fold('people',u('treePersonIndex',{count:people.length}),`<div class="people-grid">${cards}</div>`,'tree-section') : ''}
  </section>`;
  mountVillageRelationships($('#village-relationships'), {data,filtered,language,u,esc,label,date,safeURL,sourceCredits,state:villageState,onSelectEvent(id) {
    selected = id;
    persistURL();
  }});
  mountRelationshipExamples($('#relationship-examples'), {data,graph:graphIndex,u,esc,label,date,safeURL,state:caseState});
  const directory = $('#relationship-directory');
  const collapse = directory.querySelector('[data-collapse-tree]');
  const reflectOpen = () => collapse.setAttribute('aria-disabled',String(!directory.querySelector('details[open]')));
  directory.addEventListener('toggle', e => {
    const key = e.target.dataset.treeKey;
    if (key) {
      if (e.target.open) openTreeKeys.add(key);
      else openTreeKeys.delete(key);
    }
    reflectOpen();
  },true);
  collapse.addEventListener('click', () => {
    openTreeKeys.clear();
    directory.querySelectorAll('details[open]').forEach(details => { details.open = false; });
    reflectOpen();
    collapse.scrollIntoView({block:'nearest'});
  });
  reflectOpen();
}
function renderSources() {
  const f=getFilters();
  sourcesShown=filterSources(data,{...libraryFilters,q:f.q,sort:f.sort},f,language);
  $('#result-count').textContent=t('libraryResult',{count:sourcesShown.length,total:uniqueSources(data.sources).length});
  const genres=[...new Set(data.sources.map(s=>s.genre))].sort((a,b)=>term(bundle,a).localeCompare(term(bundle,b),language));
  const topics=[...new Set(data.sources.flatMap(s=>s.topics || []))].sort((a,b)=>term(bundle,a).localeCompare(term(bundle,b),language));
  const options=(values,chosen,render)=>values.map(value=>`<option value="${esc(value)}" ${chosen===value?'selected':''}>${render(value)}</option>`).join('');
  const topicReview=bundle.ui['materialReview_'+libraryFilters.topic];
  const scoped=['topic','timeline','setting','region','kind','from','to','review'].some(key=>f[key]);
  const editionLinks=s=>{
    const editions=editionsOf(s,data.sources);
    return `<div class="edition-links"><h4>${u('otherEditions')}</h4>${editions.length ? editions.map(e=>`<a href="${safeURL(e.url)}" target="_blank" rel="noopener noreferrer">${u('lang_'+e.language)} · ${esc(e.title)} ↗</a>`).join('') : `<p>${u('noEditions')}</p>`}${s.translator ? `<p>${u('translatorLabel')} · ${esc(s.translator)}</p>` : ''}${s.translationReviewer ? `<p>${u('translationReviewerLabel')} · ${esc(s.translationReviewer)}</p>` : ''}${(s.verificationUrls || []).map(url=>`<a class="verification-link" href="${safeURL(url)}" target="_blank" rel="noopener noreferrer">${u('editionEvidence')}</a>`).join('')}</div>`;
  };
  $('#view-content').innerHTML=`<p class="tree-intro">${u('libraryIntro')} ${scoped?u('sourceScope'):''}</p><div class="source-controls library-controls">
    <label>${u('sourceType')}<select id="source-type" data-material-filter="type"><option value="">${u('allSourceTypes')}</option>${options(genres,libraryFilters.type,label)}</select></label>
    <label>${u('sourceLanguage')}<select id="source-language" data-material-filter="language"><option value="">${u('allLanguages')}</option>${options([...new Set(data.sources.map(s=>s.language))],libraryFilters.language,value=>u('lang_'+value))}</select></label>
    <label>${u('topicLabel')}<select id="source-topic" data-material-filter="topic"><option value="">${u('allTopics')}</option>${options(topics,libraryFilters.topic,label)}</select></label>
    <label>${u('editionFilter')}<select id="source-editions" data-material-filter="translations"><option value="">${u('allEditions')}</option><option value="verified" ${libraryFilters.translations?'selected':''}>${u('withEditions')}</option></select></label>
    <button class="text-button" data-reset-library>${u('resetLibrary')}</button></div>
    ${topicReview ? `<p class="review-note">${esc(topicReview)}</p>` : ''}
    <p class="tree-intro">${u('editorialVsEdition')} ${u('sourceNote')}</p>
    <div class="sources-list">${sourcesShown.map((s,i)=>`<article class="source-card" data-preview-host><span class="source-number">${u('sources')} ${String(i+1).padStart(2,'0')}</span><div><span class="chip">${label(s.genre)}</span><span class="chip">${u('lang_'+s.language)}</span>${s.published?`<span class="chip">${esc(s.published)}</span>`:''}</div><h3>${esc(s.title)}</h3>${originalTitle(s)}${sourceCredits(s)}${previewControl(s)}<p>${esc(s.publisher)}</p><p class="source-status">${esc(s.access)}</p><p>${esc(s.note)}</p>${LITERATURE_GENRES.includes(s.genre)?`<p class="literature-note">${u('literatureNote')}</p>`:''}<div class="source-topics">${(s.topics || []).map(topic=>`<span class="chip">${label(topic)}</span>`).join('')}</div>${editionLinks(s)}${(s.relatedEventIds || []).length?`<details class="material-events"><summary>${u('relatedRecords')}</summary>${s.relatedEventIds.map(id=>event(id)).filter(Boolean).map(e=>`<button class="person-pill" data-record="${e.id}">${settingTag(e)}${esc(e.title)}</button>`).join('')}</details>`:''}<p>${u('reviewDate',{date:s.reviewedAt || data.meta.reviewedAt})}</p><a class="material-main-link" href="${safeURL(s.url)}" target="_blank" rel="noopener noreferrer">${u('openSource')} · ${u('link_'+s.linkKind)}</a><p>${suggestLink(s.id)}</p></article>`).join('') || empty(t('noSourceType'))}</div>`;
}
function openDialog(content) {
  $('#dialog-content').innerHTML = `<div class="record-content">${content}</div>`;
  if (!$('#record-dialog').open) $('#record-dialog').showModal();
  $('#record-dialog').scrollTop = 0;
}
function showRecord(id) {
  const e = event(id); if (!e) return;
  activeDialog={kind:'record',id};
  openDialog(`<p class="eyebrow" style="margin-top:24px">${label(e.kind)} · ${label(e.region)}</p>${chronologyPlace(e)}<time class="event-date">${date(e)}</time><h2 id="dialog-title">${esc(e.title)}</h2>${badge(e)}<p>${esc(e.summary)}</p>${eventLocation(e)}${recordContext(e)}${personConnections((data.personRelations || []).filter(r => r.eventId === e.id))}<h3>${u('recordNotes')}</h3><p class="review-note">${esc(e.note)}</p>${e.people.length ? `<h3>${u('linkedPeople')}</h3>${personPills(e.people)}` : ''}<h3>${u('sources')}</h3>${sourceLinks(e.sourceIds)}${furtherReading(e)}${villageFoundationIndex(e)}<p class="muted">${u('reviewDate',{date:e.reviewedAt || data.meta.reviewedAt})}</p>${suggestLink(e.id)}`);
}
function showPerson(id) {
  const p = person(id); if (!p) return;
  activeDialog={kind:'person',id};
  const authored = data.sources.filter(s => s.creatorIds?.includes(id));
  const subjects = new Set(authored.flatMap(s => s.relatedEventIds || []));
  const records = data.events.filter(e => e.people.includes(id) || subjects.has(e.id) ||
    (e.kind === '민간인 학살' && incidentEvidence(data,e).some(link => link.personId === id)))
    .sort((a,b) => a.date.localeCompare(b.date));
  openDialog(`<h2 id="dialog-title">${esc(p.displayName)}${p.displayName === p.name ? ` <small>· ${esc(p.qualifier)}</small>` : ''}</h2><p>${esc(p.originalName)}</p><p>${esc(p.role)}</p>${personConnections((data.personRelations || []).filter(r => r.from === id || r.to === id))}<h3>${u('relatedRecords')}</h3>${records.map(e => `<p><button class="person-pill" data-record="${e.id}">${settingTag(e)}${date(e)} · ${esc(e.title)}</button></p>`).join('')}<h3>${u('personSources')}</h3>${sourceLinks(p.sourceIds)}`);
}
function showEvidence(id) {
  const r=data.relations[Number(id)]; if(!r)return;
  activeDialog={kind:'evidence',id};
  openDialog(`<h2 id="dialog-title">${label(r.type)}</h2><p>${esc(event(r.from).title)} → ${esc(event(r.to).title)}</p><h3>${u('connectionSources')}</h3>${sourceLinks(r.sourceIds)}`);
}
function reset() { Object.entries(controls).forEach(([k,s]) => {$(s).value = k === 'sort' ? 'date-asc' : '';}); Object.keys(libraryFilters).forEach(key=>libraryFilters[key]=''); mapFilters=defaultMapFilters();mapViewport=null;update(); }
function saveJSON(output,name) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=`${name}-${language}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.addEventListener('input',e=>{if(e.target.id==='rag-query')ragQuery=e.target.value;});
document.addEventListener('submit',e=>{
  if(e.target.id!=='rag-form')return;
  e.preventDefault();ragQuery=$('#rag-query').value.trim();ragSubmitted=true;renderRag();
});

document.addEventListener('click', e => {
  const yearLink = e.target.closest('a[data-year-map]');
  if (yearLink && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
    e.preventDefault();
    const url = new URL(yearLink.href);
    if ($('#record-dialog').open) $('#record-dialog').close();
    for (const [key,selector] of Object.entries(controls)) {
      $(selector).value = url.searchParams.get(key) || (key === 'sort' ? 'date-asc' : '');
    }
    mapFilters = parseMapFilters(url.searchParams);
    mapViewport = null;
    mapPopupIds = [];
    currentView = 'map';
    selected = url.searchParams.get('event') || '';
    history.pushState(null,'',url);
    update();
    $('#atlas-chronology')?.scrollIntoView({block:'start'});
    return;
  }
  const b = e.target.closest('button'); if (!b) return;
  if (b.hasAttribute('data-close')) {b.closest('dialog').close(); return;}
  if (!data) {if(b.id==='retry')location.reload();return;}
  if (b.dataset.view) {
    if (b.dataset.view === 'tree' && currentView !== 'tree') focusVillageEvent(selected);
    currentView = b.dataset.view;
    update();
  }
  if (b.dataset.select) {
    selected = b.dataset.select;
    document.querySelectorAll('.event-card').forEach(card => {const yes=card.dataset.select===selected;card.classList.toggle('selected',yes);card.setAttribute('aria-pressed',yes);});
    renderDetail(); persistURL();
    if (compactLayout.matches) showRecord(selected);
  }
  if (b.dataset.map) {
    selected = b.dataset.map;
    if ($('#record-dialog').open) $('#record-dialog').close();
    currentView = 'map';
    renderView();
    if (!mapController.shown.some(item => item.id === b.dataset.map)) {
      mapFilters = defaultMapFilters();
      renderMap();
    }
    mapController.focusRecord(b.dataset.map);
    persistURL();
  }
  if (b.dataset.record) showRecord(b.dataset.record);
  if (b.hasAttribute('data-reset-library')) {Object.keys(libraryFilters).forEach(key=>libraryFilters[key]='');renderSources();persistURL();}
  if (b.dataset.person) showPerson(b.dataset.person);
  if (b.dataset.evidence !== undefined) showEvidence(b.dataset.evidence);
  if (b.dataset.clear) {$(controls[b.dataset.clear]).value='';update();}
  if (b.hasAttribute('data-reset') || b.id === 'reset-button') reset();
  if (b.dataset.decade) {$('#from-year').value=b.dataset.decade;$('#to-year').value=Number(b.dataset.decade)+9;update();}
  if (b.id === 'about-button') $('#about-dialog').showModal();
  if (b.id === 'rag-save'&&ragAnswer)saveJSON(ragAnswer,'vietnam-peace-evidence');
  if (b.id === 'export-button') {
    if(currentView==='graphrag'){saveJSON(ragAnswer||{mode:'local-extractive',statements:[],query:ragQuery},'vietnam-peace-evidence');return;}
    if(currentView==='database'){saveJSON({...exportSelection(data,data.events,{}),foundationIndex,providers:providers.map(p=>({...p,...bundle.providers[p.id]}))},'vietnam-peace-database');return;}
    const output=currentView === 'sources' ? exportMaterials(data,sourcesShown,{...getFilters(),materials:{...libraryFilters}}) : exportSelection(data,currentView==='map' ? mapController?.shown || [] : filtered,currentView==='map' ? {...getFilters(),map:mapFilters} : getFilters());
    if(currentView==='map')output.mapLocations=exportMapLocations(mapController?.shown||[],atlas);
    saveJSON(output,'vietnam-peace-selection');
  }
});
document.addEventListener('change',e=>{
  if(!data)return;
  if(e.target.id==='chronology-mode'){chronologyLayout=e.target.value;update();}
  if(e.target.id==='timeline-orientation'){chronologyOrientation=e.target.value;update();}
  if(e.target.dataset.materialFilter){libraryFilters[e.target.dataset.materialFilter]=e.target.value;renderSources();persistURL();}
  if(e.target.id==='language-select')setLanguage(e.target.value);
});
Object.values(controls).forEach(selector=>$(selector).addEventListener(selector==='#search'||selector.includes('year')?'input':'change',()=>{
  if (!data) return;
  mapViewport = null;
  mapPopupIds = [];
  update();
}));
compactLayout.addEventListener('change',()=>{$('#filters').open=!compactLayout.matches;});
$('#record-dialog').addEventListener('close',()=>{activeDialog=null;});
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});

function focusVillageEvent(id) {
  const target = base.events.find(e => e.id === id && e.kind === '민간인 학살');
  if (target && target.id !== villageState.eventId) {
    Object.assign(villageState,{eventId:target.id,villageId:'',openRoles:new Set(),reviewOpen:false});
  }
}
function restoreLocation() {
  const params=new URLSearchParams(location.search);
  chronologyLayout = params.get('layout') === 'unified' ? 'unified' : 'tracks';
  chronologyOrientation = params.get('orientation') === 'horizontal' ? 'horizontal' : 'vertical';
  foundationGrouping = params.get('foundation-group') === 'year' ? 'year' : 'board';
  mapFilters=parseMapFilters(params);
  mapBasemap=['outline','google','compare'].includes(params.get('map-basemap')) ? params.get('map-basemap') : 'street';
  mapViewport=null;
  mapPopupIds=[];
  Object.keys(libraryFilters).forEach(key=>{libraryFilters[key]=params.get(`material-${key}`) || '';});
  currentView=['compare','timeline','map','tree','sources','database','graphrag'].includes(params.get('view')) ? params.get('view') : 'compare';
  selected=base.events.some(e=>e.id===params.get('event')) ? params.get('event') : 'e-phong';
  if (currentView === 'tree') {
    focusVillageEvent(params.get('event'));
    const placeId = params.get('village');
    villageState.villageId = incidentLocalities(params.get('event')).some(place => place.id === placeId) ? placeId : '';
    if (location.hash === '#village-relationships') villageState.open = true;
    if (location.hash === '#relationship-examples') caseState.open = true;
  }
  let saved;try{saved=localStorage.getItem('vietnam-peace-language');}catch{}
  const initialFilters=Object.fromEntries(Object.keys(controls).map(key=>[key,params.get(key) || (key==='sort'?'date-asc':'')]));
  setLanguage(resolveLanguage(params.get('lang'),saved), true, initialFilters);
  if (currentView === 'map' && !mapFilters.year && !mapFilters.unit && params.get('event') === selected) mapController?.focusRecord(selected);
  $('#stat-events').textContent=String(data.events.length).padStart(2,'0');$('#stat-people').textContent=String(data.people.length).padStart(2,'0');$('#stat-sources').textContent=String(uniqueSources(data.sources).length).padStart(2,'0');
  $('#filters').open=!compactLayout.matches;
  if (['#horizontal-events','#relationship-examples','#village-relationships','#relationship-directory','#atlas-chronology','#atlas-stage'].includes(location.hash)) {
    $(location.hash)?.scrollIntoView({block:'start',behavior:'instant'});
  }
}
window.addEventListener('popstate', () => {
  if (!base || location.search === renderedSearch) return;
  if ($('#record-dialog').open) $('#record-dialog').close();
  restoreLocation();
});
try {
  const load=async path=>{const response=await fetch(path);if(!response.ok)throw new Error(`${path}: HTTP ${response.status}`);return response.json();};
  const [original,mapData,worldData,graphData,providerData,foundationData,...bundles]=await Promise.all([load('./data.json'),load('./map-data.json'),load('./world-map.json'),load('./graph-index.json'),load('./providers.json'),load('./foundation-index.json'),...languages.map(lang=>load(`./locales/${lang}.json`))]);
  base=original;atlas=mapData;world=worldData;graphIndex=graphData;providers=providerData;foundationIndex=foundationData;catalogs=Object.fromEntries(languages.map((lang,i)=>[lang,bundles[i]]));
  restoreLocation();
} catch(error) {
  const fallback={loadError:'자료 로드 실패 · Không thể tải dữ liệu · Unable to load data',loadErrorTitle:'자료를 불러올 수 없습니다. · Không thể tải dữ liệu. · Archive data is unavailable.',loadErrorHelp:'잠시 후 다시 시도하세요. · Vui lòng thử lại sau. · Please try again shortly.',retry:'다시 시도 · Thử lại · Retry'};
  const message=key=>bundle?.ui[key]||fallback[key];
  $('#result-count').textContent=message('loadError');
  $('#view-content').innerHTML=`<div class="empty"><h3>${esc(message('loadErrorTitle'))}</h3><p>${esc(message('loadErrorHelp'))}</p><button class="outline-button" id="retry">${esc(message('retry'))}</button></div>`;
  $('#retry').onclick=()=>location.reload();
  console.error('Archive load failed:',error);
}
