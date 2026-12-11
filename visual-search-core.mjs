import {scopeGraph,COUNTRIES} from './board-core.mjs';
import {sourceTopicsForEvent} from './graph-rag.mjs';

const KIND_TOPIC={'민간인 학살':'civilian','증언·기억':'memory','진상규명·소송':'justice'};
const fold=value=>String(value??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replaceAll('đ','d');
export const VISUAL_KINDS=['person','event','source'];

export function createVisualIndex(graph,data){
  const byId=new Map(graph.nodes.map(n=>[n.id,n])),records=new Map(data.events.map(e=>[e.id,e]));
  const topics=[...new Set(graph.nodes.flatMap(n=>n.topics||[]))].sort();
  const memberships=new Map(topics.map(topic=>[topic,new Map()]));
  const add=(topic,id,reason,sourceIds=[])=>{
    const members=memberships.get(topic);if(members&&!members.has(id))members.set(id,{reason,sourceIds:[...new Set(sourceIds)]});
  };
  for(const n of graph.nodes){
    if(n.kind==='event'){
      const record=records.get(n.id);
      if(KIND_TOPIC[record.kind])add(KIND_TOPIC[record.kind],n.id,'kind',n.sourceIds);
      for(const topic of record.topics||[])add(topic,n.id,'topic',n.sourceIds);
    }
    if(n.kind==='source')for(const topic of n.topics)add(topic,n.id,'topic',[n.id]);
  }
  for(const edge of graph.edges.filter(e=>e.type==='edition'&&e.sourceIds.length)){
    add('translation',edge.from,'edition',edge.sourceIds);add('translation',edge.to,'edition',edge.sourceIds);
  }
  // An event can inherit a topic from its cited source, with that reason preserved.
  for(const n of graph.nodes.filter(n=>n.kind==='event'))for(const sid of n.sourceIds){
    for(const topic of sourceTopicsForEvent(byId.get(sid),n.id))add(topic,n.id,'sourceTopic',[sid]);
  }
  for(const [topic,members] of memberships){
    const events=[...members.keys()].filter(id=>byId.get(id)?.kind==='event');
    // One event-to-person/source step only. Shared sources never pull further events into a cluster.
    for(const edge of graph.edges){
      if(events.includes(edge.from)&&['person','cites','relatedMaterial'].includes(edge.type))add(topic,edge.to,edge.type==='person'?'person':'attached',edge.sourceIds);
    }
    for(const edge of graph.edges)if(edge.type==='authoredBy'&&members.has(edge.from))add(topic,edge.to,'authorship',edge.sourceIds);
    for(const n of graph.nodes.filter(n=>n.kind==='person')){
      const matching=n.sourceIds.filter(sid=>byId.get(sid)?.topics.includes(topic));
      if(matching.length)add(topic,n.id,'sourceTopic',matching);
    }
  }
  return {graph,byId,topics,memberships};
}
export function visualScope(index,{country='',from='',to=''}={}){
  const validYear=value=>!value||(/^\d{4}$/.test(String(value))&&+value>=1800&&+value<=2100);
  if(!validYear(from)||!validYear(to)||(from&&to&&+from>+to)||(country&&!COUNTRIES.includes(country)))return new Set();
  return scopeGraph(index.graph,{countries:country?[country]:COUNTRIES,from:String(from),to:String(to)});
}
export function queryMatches(node,query){
  const phrase=fold(query).trim().replace(/\s+/g,' ');
  if(!phrase)return true;
  const haystack=fold(node.search);
  if(haystack.includes(phrase))return true;
  const terms=phrase.match(/[\p{L}\p{N}]+/gu)||[];
  const words=new Set(haystack.match(/[\p{L}\p{N}]+/gu)||[]);
  return !!terms.length&&terms.every(term=>words.has(term));
}
export function uniqueRecordCount(index,ids){
  return new Set([...ids].map(id=>{
    const n=index.byId.get(id);return n.kind==='source'?`url:${n.url}`:id;
  })).size;
}
export function visualClusters(index,filters={}){
  const scope=visualScope(index,filters);
  const matching=new Set([...scope].filter(id=>queryMatches(index.byId.get(id),filters.query)));
  return index.topics.map(topic=>{
    const ids=[...index.memberships.get(topic).keys()].filter(id=>matching.has(id));
    return {topic,ids,count:uniqueRecordCount(index,ids),recordCount:ids.length,
      counts:Object.fromEntries(VISUAL_KINDS.map(kind=>[kind,uniqueRecordCount(index,ids.filter(id=>index.byId.get(id).kind===kind))]))};
  });
}
export function visualSelection(index,topic,filters={}){
  const scope=visualScope(index,filters),members=index.memberships.get(topic)||new Map();
  const allowed=new Set([...members.keys()].filter(id=>scope.has(id)));
  const ids=[...allowed].filter(id=>queryMatches(index.byId.get(id),filters.query));
  const groups=Object.fromEntries(VISUAL_KINDS.map(kind=>[kind,ids.filter(id=>index.byId.get(id).kind===kind).sort((a,b)=>{
    const x=index.byId.get(a),y=index.byId.get(b);return String(x.date||'9999').localeCompare(String(y.date||'9999'))||a.localeCompare(b);
  })]));
  return {topic,allowed,ids,groups,count:uniqueRecordCount(index,ids),members};
}
export function visualBranches(index,selection,path,{limit=6}={}){
  const current=path.at(-1);if(!selection.allowed.has(current)||path.length>3)return [];
  const seen=new Set();
  return index.graph.edges.filter(e=>e.from===current||e.to===current).sort((a,b)=>(b.type==='authoredBy')-(a.type==='authoredBy')).map(edge=>({edge,id:edge.from===current?edge.to:edge.from,reverse:edge.to===current}))
    .filter(item=>selection.allowed.has(item.id)&&(!item.edge.eventId||selection.allowed.has(item.edge.eventId))&&!path.includes(item.id)&&!seen.has(item.id)&&seen.add(item.id))
    .sort((a,b)=>VISUAL_KINDS.indexOf(index.byId.get(a.id).kind)-VISUAL_KINDS.indexOf(index.byId.get(b.id).kind)||a.id.localeCompare(b.id))
    .slice(0,Math.max(0,Math.min(170,limit)));
}
