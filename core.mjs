import {incidentLocalities, incidentEvidence} from './massacre-evidence.mjs';

export const LITERATURE_GENRES=['novel','poetry','short-fiction'];
const fold = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().replaceAll('đ','d');
export function filterEvents(data, filters, locale = 'ko') {
  const q = fold((filters.q || '').trim());
  return data.events.filter(e => {
    const year = Number(e.date.slice(0, 4));
    const names = e.people.map(id => data.people.find(p => p.id === id)).filter(Boolean)
      .map(p => `${p.name} ${p.originalName} ${p.qualifier} ${p.role}`).join(' ');
    const sources = e.sourceIds.map(id => data.sources.find(s => s.id === id)).filter(Boolean)
      .map(s => `${s.title} ${s.publisher} ${s.type}`).join(' ');
    const text = fold(`${e.title} ${(e.aliases || []).join(' ')} ${e.region} ${e.place} ${e.summary} ${names} ${sources} ${e.searchText || ''}`);
    return (!q || text.includes(q)) && (!filters.timeline || e.timeline === filters.timeline) && (!filters.region || e.region === filters.region)
      && (!filters.setting || e.setting === filters.setting)
      && (!filters.topic || e.topics?.includes(filters.topic))
      && (!filters.kind || e.kind === filters.kind) && (!filters.review || e.review === filters.review)
      && (!filters.from || year >= Number(filters.from)) && (!filters.to || year <= Number(filters.to));
  }).sort((a, b) => {
    if (filters.sort === 'date-desc') return b.date.localeCompare(a.date) || a.title.localeCompare(b.title, locale);
    if (filters.sort === 'region') return (a.regionLabel || a.region).localeCompare(b.regionLabel || b.region, locale) || a.date.localeCompare(b.date);
    if (filters.sort === 'title') return a.title.localeCompare(b.title, locale);
    return a.date.localeCompare(b.date) || a.title.localeCompare(b.title, locale);
  });
}

export function relatedGraph(data, events) {
  const ids = new Set(events.map(e => e.id));
  const edges = data.relations.filter(r => ids.has(r.from) && ids.has(r.to));
  const linked = new Set(edges.flatMap(r => [r.from, r.to]));
  const roots = events.filter(e => linked.has(e.id) && !edges.some(r => r.to === e.id));
  return { edges, roots, unlinked: events.filter(e => !linked.has(e.id)) };
}

export function exportSelection(data, events, filters) {
  const graph = relatedGraph(data, events);
  const eventIds = new Set(events.map(e => e.id));
  const personRelations = (data.personRelations || []).filter(link => eventIds.has(link.eventId));
  const incidentRelationships = events.filter(event => event.kind === '민간인 학살').map(event => ({
    eventId:event.id,
    localities:incidentLocalities(event).map(place => ({id:place.id,label:place.label[data.meta.language || 'ko']})),
    links:incidentEvidence(data,event),
  }));
  const incidentLinks = incidentRelationships.flatMap(incident => incident.links);
  const peopleIds = new Set([...events.flatMap(e => e.people), ...personRelations.flatMap(r => [r.from, r.to]), ...incidentLinks.map(link => link.personId).filter(Boolean)]);
  const people = data.people.filter(p => peopleIds.has(p.id));
  const sourceIds = new Set([...events.flatMap(e => e.sourceIds), ...people.flatMap(p => p.sourceIds), ...[...graph.edges, ...personRelations].flatMap(r => r.sourceIds)]);
  for (const link of incidentLinks) {
    for (const id of link.sourceIds) sourceIds.add(id);
    if (link.materialId) sourceIds.add(link.materialId);
  }
  for (const source of data.sources) {
    if (source.relatedEventIds?.some(id => eventIds.has(id))) sourceIds.add(source.id);
  }
  const evidence=exportEvidence(data,data.sources.filter(s=>sourceIds.has(s.id)),people);
  return {meta: data.meta, exportedAt: new Date().toISOString(), filters, events,...evidence,relations: graph.edges,personRelations,incidentRelationships};
}

export function editionsOf(source, sources) {
  if (!source.workId) return [];
  return sources.filter(s => s.id !== source.id && s.workId === source.workId &&
    (s.translationOf || source.translationOf) && (s.language !== source.language));
}

function includeEditions(sources, selected) {
  const ids = new Set(selected.map(s=>s.id));
  let changed=true;
  while(changed) {
    changed=false;
    for(const s of sources.filter(s=>ids.has(s.id))) {
      for(const linked of [sources.find(x=>x.id===s.translationOf),...editionsOf(s,sources)].filter(Boolean)) {
        if(!ids.has(linked.id)){ids.add(linked.id);changed=true;}
      }
    }
  }
  return sources.filter(s=>ids.has(s.id));
}

export function filterSources(data, filters = {}, eventFilters = {}, locale = 'ko') {
  const q=fold((filters.q || '').trim());
  const hasEventFilters=['topic','timeline','setting','region','kind','from','to','review'].some(key=>eventFilters[key]);
  const scoped=hasEventFilters ? filterEvents(data,{...eventFilters,q:''},locale) : [];
  const eventIds=new Set(scoped.map(e=>e.id)),sourceIds=new Set(scoped.flatMap(e=>e.sourceIds));
  const matches = data.sources.filter(s=>{
    const search=fold([s.title,s.originalTitle,s.publisher,s.note,s.searchText,...(s.creators || []),s.translator].filter(Boolean).join(' '));
    return (!hasEventFilters || sourceIds.has(s.id) || (s.relatedEventIds || []).some(id=>eventIds.has(id))) &&
      (!q || search.includes(q)) && (!filters.type || s.genre === filters.type) &&
      (!filters.language || s.language === filters.language) && (!filters.topic || (s.topics || []).includes(filters.topic)) &&
      (!filters.translations || editionsOf(s,data.sources).length > 0);
  });
  return uniqueSources(matches).sort((a,b)=>{
    if(filters.sort==='title')return a.title.localeCompare(b.title,locale);
    if(filters.sort==='region')return a.publisher.localeCompare(b.publisher,locale) || a.title.localeCompare(b.title,locale);
    if(!a.published)return b.published ? 1 : a.title.localeCompare(b.title,locale);
    if(!b.published)return -1;
    return filters.sort==='date-desc' ? b.published.localeCompare(a.published) : a.published.localeCompare(b.published);
  });
}

export function exportMaterials(data, materials, filters) {
  return {meta:data.meta,exportedAt:new Date().toISOString(),filters,
    selectedMaterialIds:materials.map(s=>s.id),...exportEvidence(data,materials)};
}

function exportEvidence(data,initialSources,initialPeople=[]){
  const sourceIds=new Set(initialSources.map(s=>s.id)),peopleIds=new Set(initialPeople.map(p=>p.id));
  let changed=true;
  while(changed){
    const size=sourceIds.size+peopleIds.size;
    const sources=includeEditions(data.sources,data.sources.filter(s=>sourceIds.has(s.id)));
    for(const s of sources){
      sourceIds.add(s.id);
      for(const id of s.contextMediaSourceIds||[])sourceIds.add(id);
      for(const id of s.creatorIds||[])peopleIds.add(id);
    }
    for(const p of data.people.filter(p=>peopleIds.has(p.id)))for(const id of p.sourceIds)sourceIds.add(id);
    changed=size!==sourceIds.size+peopleIds.size;
  }
  return {sources:data.sources.filter(s=>sourceIds.has(s.id)),people:data.people.filter(p=>peopleIds.has(p.id))};
}

export function uniqueSources(sources) {
  const byURL = new Map();
  for (const source of sources) if (!byURL.has(source.url)) byURL.set(source.url, source);
  return [...byURL.values()];
}

const dateFormatters = new Map();
function formatDate(value, precision, locale) {
  if (locale === 'ko') {
    const dotted = value.replaceAll('-', '.');
    if (precision === 'year') return `${dotted}년`;
    if (precision === 'month') return `${dotted} · 월 단위`;
    return dotted;
  }
  if (precision === 'year') return locale === 'vi' ? `Năm ${value}` : value;
  const key = locale + precision;
  if (!dateFormatters.has(key)) {
    dateFormatters.set(key, new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
      year:'numeric', month:'short', day:precision === 'day' ? 'numeric' : undefined, timeZone:'UTC',
    }));
  }
  const date = new Date(`${value}${precision === 'month' ? '-01' : ''}T00:00:00Z`);
  const formatted = dateFormatters.get(key).format(date);
  return precision === 'month' ? `${formatted} · ${locale === 'vi' ? 'chỉ rõ tháng' : 'month only'}` : formatted;
}

export function dateLabel(event, locale = 'ko') {
  const start = formatDate(event.date, event.precision, locale);
  if (!event.endDate || event.endDate === event.date) return start;
  const precision = {4:'year', 7:'month', 10:'day'}[event.endDate.length];
  return `${start} – ${formatDate(event.endDate, precision, locale)}`;
}
