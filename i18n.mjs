export const languages = ['ko', 'en', 'vi'];

export function resolveLanguage(requested, saved) {
  return languages.includes(requested) ? requested : languages.includes(saved) ? saved : 'ko';
}

export function translate(bundle, key, values = {}) {
  if (!(key in bundle.ui)) throw new Error(`Missing translation: ${key}`);
  return bundle.ui[key].replace(/\{(\w+)\}/g, (match, name) => String(values[name] ?? match));
}

export function term(bundle, value) { return bundle.terms[value] ?? value; }

export function personDisplayName(person, people) {
  const sameName = people.some(other => other.id !== person.id &&
    ((other.originalName && other.originalName === person.originalName) || other.name === person.name));
  return sameName ? `${person.name} (${person.qualifier})` : person.name;
}

export function localizeData(base, bundle, allBundles, language) {
  const result = { ...base, meta: {...base.meta, language},
    events: base.events.map(e => ({...e, ...bundle.events[e.id], regionLabel:term(bundle,e.region), settingLabel:term(bundle,e.setting)})),
    people: base.people.map(p => ({...p, ...bundle.people[p.id]})),
    personRelations: (base.personRelations || []).map(link => ({...link, typeLabel:term(bundle, link.type)})),
    sources: base.sources.map(s => ({...s, ...bundle.sources[s.id], originalTitle:s.originalTitle || s.title})),
  };
  for (const person of result.people) person.displayName = personDisplayName(person,result.people);
  const texts = (collection,id) => [base[collection].find(x=>x.id===id), ...allBundles.map(b=>b[collection][id])]
    .filter(Boolean).flatMap(x=>[...Object.values(x).filter(v=>typeof v==='string'),...(x.aliases||[])]).join(' ');
  // Search every language while keeping canonical IDs/filter values unchanged.
  for (const e of result.events) {
    const value=[texts('events',e.id), ...e.people.map(id=>texts('people',id)),
      ...e.sourceIds.map(id=>texts('sources',id)),
      ...allBundles.flatMap(b=>[term(b,e.region),term(b,e.setting),term(b,e.kind),term(b,e.review)])].join(' ');
    Object.defineProperty(e,'searchText',{value,enumerable:false});
  }
  for (const s of result.sources) {
    const value=[texts('sources',s.id),...(s.creatorIds||[]).map(id=>texts('people',id)), ...(s.topics || []).flatMap(topic=>allBundles.map(b=>term(b,topic))),
      ...allBundles.map(b=>term(b,s.genre))].join(' ');
    Object.defineProperty(s,'searchText',{value,enumerable:false});
  }
  return result;
}
