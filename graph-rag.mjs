// Local, extractive graph-assisted RAG. No network, embeddings or LLM calls.
export const LANES = ['war', 'us', 'korea'];
const fold = text => String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replaceAll('đ','d');
const stop = new Set('the a an of in on and or to for is was were how what when why with from about did does do are this that 어떻게 무엇 관련 대한 상황 알려줘 hãy những của và là trong về'.split(' '));
export function tokens(text) {
  const words = fold(text).match(/[\p{L}\p{N}]+/gu) || [];
  return [...new Set(words.filter(w=>!stop.has(w)&&w.length>1).flatMap(w=>/[가-힣]/u.test(w)&&w.length>2 ? [w,...Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2))] : [w]))];
}
export function timelineRows(events) {
  const years=[...new Set(events.map(e=>e.date.slice(0,4)))].sort();
  return years.map(year=>({year,lanes:Object.fromEntries(LANES.map(lane=>[lane,events.filter(e=>e.date.startsWith(year)&&e.timeline===lane)]))}));
}
export function chronologyYears(events, descending = false) {
  const ordered = [...events].sort((a, b) => {
    const order = descending ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
    return order || a.id.localeCompare(b.id);
  });
  const years = new Map();
  for (const event of ordered) {
    const year = event.date.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(event);
  }
  return Array.from(years, ([year, events]) => ({year, events}));
}
export function sourceTopicsForEvent(source, eventId) {
  if (!source || (source.relatedEventIds?.length && !source.relatedEventIds.includes(eventId))) return [];
  return source.topics || [];
}
export function buildGraph(data,bundles) {
  const nodes=[],edges=[];
  const add = (collection,kind,record) => {
    const locales=Object.fromEntries(Object.entries(bundles).map(([lang,b])=>{
      const x=b[collection][record.id];
      return [lang,{title:kind==='person' ? (x.qualifier ? `${x.name} (${x.qualifier})` : x.name) : x.title,
        text:kind==='event'?x.summary:kind==='person'?x.role:x.note,
        note:kind==='event'?x.note:kind==='source'?x.access:'',
        ...kind==='event'?{place:x.place,settingLabel:b.terms[record.setting]}:{}}];
    }));
    const topics=[...new Set([...(record.topics||[]),...(kind==='event'?record.sourceIds.flatMap(id=>sourceTopicsForEvent(data.sources.find(s=>s.id===id),record.id)):[])])];
    const country=kind==='event'?(record.country||({'미국':'US','한국':'KR','프랑스':'FR','꽝남':'VN','꽝응아이':'VN','다낭':'VN','호찌민시':'VN','베트남 북부':'VN','베트남 전역':'VN'})[record.region]):undefined;
    const creatorText=(record.creatorIds||[]).flatMap(id=>[data.people.find(p=>p.id===id)?.originalName,...(data.people.find(p=>p.id===id)?.aliases||[]),...Object.values(bundles).map(b=>b.people[id]?.name)]).filter(Boolean).join(' ');
    const search=Object.values(locales).map(x=>[x.title,x.text,x.place].join(' ')).join(' ')+' '+(record.originalTitle||record.originalName||'')+' '+(record.aliases||[]).join(' ')+' '+creatorText+' '+(record.date||'')+' '+
      Object.values(bundles).map(b=>[...topics.map(topic=>b.terms[topic]),b.terms[record.region],b.terms[record.setting],record.publisher,...(record.creators||[])].filter(Boolean).join(' ')).join(' ');
    nodes.push({id:record.id,kind,locales,date:record.date,precision:record.precision,endDate:record.endDate,dateDisputed:record.dateDisputed,review:record.review,
      country,setting:record.setting,topics,genre:record.genre,timeline:record.timeline,sourceIds:record.sourceIds||[record.id],url:record.url,originalTitle:record.originalTitle,
      originalName:record.originalName,relatedEventIds:record.relatedEventIds,evidenceFamily:record.evidenceFamily,reviewScope:record.reviewScope,collectionStatus:record.collectionStatus,language:record.language,creatorIds:record.creatorIds,search});
  };
  data.events.forEach(e=>add('events','event',e));
  data.people.forEach(p=>add('people','person',p));
  data.sources.forEach(s=>add('sources','source',s));
  const edge=(from,to,type,sourceIds)=>edges.push({id:`g${edges.length}`,from,to,type,sourceIds});
  const peopleById = new Map(data.people.map(p => [p.id, p]));
  for (const e of data.events) {
    e.sourceIds.forEach(id => edge(e.id, id, 'cites', [id]));
    for (const id of e.people) {
      const shared = e.sourceIds.filter(sid => peopleById.get(id)?.sourceIds.includes(sid));
      edge(e.id, id, 'person', shared.length ? shared : e.sourceIds);
    }
  }
  for(const p of data.people)p.sourceIds.forEach(id=>edge(p.id,id,'cites',[id]));
  data.relations.forEach(r=>edge(r.from,r.to,r.type,r.sourceIds));
  for (const link of data.personRelations || []) {
    edges.push({id:`person:${link.eventId}:${link.from}:${link.to}:${link.type}`, ...link});
  }
  for(const s of data.sources){
    for(const pid of s.creatorIds||[])edge(s.id,pid,'authoredBy',[s.id]);
    if(s.translationOf)edge(s.id,s.translationOf,'edition',s.verificationUrls?.length?[s.id]:[]);
    for(const eid of s.relatedEventIds||[])if(!edges.some(e=>e.from===eid&&e.to===s.id))edge(eid,s.id,'relatedMaterial',[s.id]);
  }
  const byURL=new Map();
  for(const s of data.sources){if(byURL.has(s.url))edge(s.id,byURL.get(s.url),'sameURL',[s.id,byURL.get(s.url)]);else byURL.set(s.url,s.id);}
  // Editorial timeline/decade groups, not algorithmic or LLM community claims.
  const communities=LANES.flatMap(lane=>{
    const members=data.events.filter(e=>e.timeline===lane);
    const decades=[...new Set(members.map(e=>e.date.slice(0,3)+'0'))];
    return decades.map(decade=>({id:`${lane}-${decade}`,lane,decade,nodeIds:members.filter(e=>e.date.startsWith(decade.slice(0,3))).map(e=>e.id)}));
  });
  return {schemaVersion:1,mode:'local-extractive',nodes,edges,communities};
}
export function retrieve(graph,query,{language='ko',eventIds,limit=8}={}) {
  const terms=tokens(query);
  if(!terms.length)return {mode:graph.mode,query,items:[],paths:[],communities:[]};
  const byId=new Map(graph.nodes.map(n=>[n.id,n]));
  let allowed;
  if(eventIds){
    allowed=new Set(eventIds);
    for(const e of graph.edges)if(eventIds.includes(e.from)&&['cites','person','relatedMaterial'].includes(e.type))allowed.add(e.to);
    for(const id of [...allowed])for(const sid of byId.get(id)?.sourceIds||[])allowed.add(sid);
  }
  const candidates=graph.nodes.filter(n=>!allowed||allowed.has(n.id));
  const docs=candidates.map(n=>({n,words:new Set(tokens(n.search)),title:fold(n.locales[language]?.title),body:fold(n.search)}));
  const frequency=new Map(terms.map(t=>[t,docs.filter(d=>d.words.has(t)).length]));
  const ranked=docs.map(d=>{
    const matches=terms.filter(t=>d.words.has(t));
    const score=matches.reduce((sum,t)=>sum+(Math.log(1+docs.length/(1+frequency.get(t))))*(d.title.includes(t)?3:1),0);
    return {node:d.n,score,matches,reason:'match',path:[]};
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.node.id.localeCompare(b.node.id));
  if(!ranked.length)return {mode:graph.mode,query,items:[],paths:[],communities:[]};
  const seeds=ranked.slice(0,Math.min(5,limit)),found=new Map(seeds.map(x=>[x.node.id,x]));
  for(const seed of seeds){
    const neighbors=graph.edges.filter(e=>e.from===seed.node.id||e.to===seed.node.id);
    for(const e of neighbors){
      const id=e.from===seed.node.id?e.to:e.from,n=byId.get(id);
      if(!n||n.kind!=='event'||(allowed&&!allowed.has(id)))continue;
      // Never turn shared source/edition or related literature into causal event edges.
      const score=seed.score*0.45/(seed.node.kind==='source'?Math.sqrt(neighbors.length):1);
      if(!found.has(id)||found.get(id).score<score)found.set(id,{node:n,score,matches:[],reason:'neighbor',path:[e.id],via:seed.node.id});
    }
  }
  const items=[...found.values()].sort((a,b)=>b.score-a.score||a.node.id.localeCompare(b.node.id)).slice(0,limit).map(x=>({...x,content:x.node.locales[language],citations:[...new Set([...x.node.sourceIds,...x.path.flatMap(id=>graph.edges.find(e=>e.id===id)?.sourceIds||[])])].map(id=>byId.get(id)).filter(n=>n?.kind==='source').map(n=>({id:n.id,url:n.url,...n.locales[language]}))}));
  const ids=new Set(items.map(x=>x.node.id));
  const paths=graph.edges.filter(e=>ids.has(e.from)&&ids.has(e.to)&&byId.get(e.from)?.kind==='event'&&byId.get(e.to)?.kind==='event');
  return {mode:graph.mode,query,language,items,paths,communities:graph.communities.map(c=>({...c,nodeIds:c.nodeIds.filter(id=>ids.has(id))})).filter(c=>c.nodeIds.length)};
}
// The response is assembled only from stored editorial text and attached citations.
export function generateExtractive(result) {
  return {mode:'local-extractive',query:result.query,language:result.language,abstained:!result.items.length,
    statements:result.items.map(item=>({id:item.node.id,kind:item.node.kind,date:item.node.date,title:item.content.title,text:item.content.text,note:item.content.note,reason:item.reason,via:item.via,sourceIds:item.citations.map(c=>c.id),citations:item.citations})),paths:result.paths,communities:result.communities};
}
