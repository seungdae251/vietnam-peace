import {tokens} from './graph-rag.mjs';

export const BOARD_KEY='vietnam-peace-investigations-v1';
export const LIMITS={boards:20,pins:80,links:160,bytes:2_000_000};
export const COUNTRIES=['VN','US','KR','FR','CH','KH','LA','JP'];
const text=(value,max=500)=>typeof value==='string'?value.slice(0,max):'';
const now=()=>new Date().toISOString();
const ident=()=>globalThis.crypto?.randomUUID?.()||`b-${Date.now()}-${Math.random().toString(36).slice(2,10)}`;
const fail=code=>{throw new Error(code);};
const point=value=>Number.isFinite(value)?Math.max(-5000,Math.min(10000,value)):undefined;
const year=value=>/^\d{4}$/.test(String(value))&&Number(value)>=1800&&Number(value)<=2100?String(value):'';

export function createBoard(title='',id=ident()) {
  return {id,title:text(title,120),question:'',notes:'',createdAt:now(),updatedAt:now(),pins:[],links:[],queries:[],mode:'network',context:false,
    scope:{countries:[...COUNTRIES],from:'',to:'',topic:''}};
}
export function createWorkspace(title='') {const board=createBoard(title);return {schemaVersion:1,activeBoardId:board.id,boards:[board]};}
export function normalizeBoard(raw,graph) {
  if(!raw||typeof raw!=='object'||!Array.isArray(raw.pins)||!Array.isArray(raw.links)||raw.pins.length>LIMITS.pins||raw.links.length>LIMITS.links)fail('boardInvalid');
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  const board=createBoard(text(raw.title,120),text(raw.id,100)||ident());
  board.question=text(raw.question,2000);board.notes=text(raw.notes,20000);
  for(const key of ['createdAt','updatedAt'])if(typeof raw[key]==='string'&&Number.isFinite(Date.parse(raw[key])))board[key]=new Date(raw[key]).toISOString();
  const seen=new Set();
  for(const pin of raw.pins){
    if(!pin||!nodes.has(pin.nodeId))fail('boardUnknownRecord');
    if(seen.has(pin.nodeId))continue;seen.add(pin.nodeId);
    board.pins.push({nodeId:pin.nodeId,note:text(pin.note,5000),status:['unreviewed','relevant','question'].includes(pin.status)?pin.status:'unreviewed',
      ...(point(pin.x)!==undefined&&point(pin.y)!==undefined?{x:point(pin.x),y:point(pin.y)}:{})});
  }
  const linkIds=new Set();
  for(const link of raw.links){
    if(!link||!seen.has(link.from)||!seen.has(link.to)||link.from===link.to||!text(link.label,160).trim())fail('boardInvalid');
    if(!Array.isArray(link.sourceIds)||link.sourceIds.some(id=>nodes.get(id)?.kind!=='source'))fail('boardInvalid');
    const id=text(link.id,100)||ident();if(linkIds.has(id))fail('boardInvalid');linkIds.add(id);
    board.links.push({id,from:link.from,to:link.to,label:text(link.label,160),note:text(link.note,5000),sourceIds:[...new Set(link.sourceIds)],classification:'hypothesis'});
  }
  board.queries=Array.isArray(raw.queries)?raw.queries.filter(q=>typeof q==='string').slice(-12).map(q=>text(q,500)):[];
  board.mode=raw.mode==='chronology'?'chronology':'network';board.context=raw.context===true;
  const scope=raw.scope||{};
  board.scope={countries:Array.isArray(scope.countries)?COUNTRIES.filter(c=>scope.countries.includes(c)):[...COUNTRIES],from:year(scope.from),to:year(scope.to),topic:text(scope.topic,80)};
  if(board.scope.from&&board.scope.to&&board.scope.from>board.scope.to)fail('boardInvalid');
  return board;
}
export function normalizeWorkspace(raw,graph) {
  if(raw?.schemaVersion!==1||!Array.isArray(raw.boards)||!raw.boards.length||raw.boards.length>LIMITS.boards)fail('boardInvalid');
  const boards=raw.boards.map(b=>normalizeBoard(b,graph));
  if(new Set(boards.map(b=>b.id)).size!==boards.length)fail('boardInvalid');
  return {schemaVersion:1,boards,activeBoardId:boards.some(b=>b.id===raw.activeBoardId)?raw.activeBoardId:boards[0].id};
}
export function loadWorkspace(storage,graph,title='') {
  let raw;
  try{raw=storage?.getItem(BOARD_KEY);}catch{return {workspace:createWorkspace(title),status:'memory'};}
  if(!raw)return {workspace:createWorkspace(title),status:storage?'ready':'memory'};
  try{if(raw.length>LIMITS.bytes)fail('boardInvalid');return {workspace:normalizeWorkspace(JSON.parse(raw),graph),status:'saved'};}
  catch{return {workspace:createWorkspace(title),status:'invalid'};}
}
export function saveWorkspace(storage,workspace,graph) {
  try{
    const serialized=JSON.stringify(normalizeWorkspace(workspace,graph));
    if(serialized.length>LIMITS.bytes)fail('boardLimit');
    storage.setItem(BOARD_KEY,serialized);return 'saved';
  }catch{return 'memory';}
}
export function activeBoard(workspace) {return workspace.boards.find(b=>b.id===workspace.activeBoardId)||workspace.boards[0];}
export function addPins(board,ids,graph) {
  const valid=new Set(graph.nodes.map(n=>n.id)),seen=new Set(board.pins.map(p=>p.nodeId));
  const additions=[...new Set(ids)].filter(id=>valid.has(id)&&!seen.has(id));
  if(board.pins.length+additions.length>LIMITS.pins)fail('boardLimit');
  additions.forEach(nodeId=>board.pins.push({nodeId,note:'',status:'unreviewed'}));return additions.length;
}
export function removePin(board,id) {board.pins=board.pins.filter(p=>p.nodeId!==id);board.links=board.links.filter(e=>e.from!==id&&e.to!==id);}
export function addHypothesis(board,{from,to,label,note='',sourceIds=[]},graph) {
  const ids=new Set(board.pins.map(p=>p.nodeId));
  if(!ids.has(from)||!ids.has(to)||from===to||!text(label,160).trim()||board.links.length>=LIMITS.links)fail('boardInvalid');
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  if(sourceIds.some(id=>nodes.get(id)?.kind!=='source'))fail('boardInvalid');
  const link={id:ident(),from,to,label:text(label,160).trim(),note:text(note,5000),sourceIds:[...new Set(sourceIds)],classification:'hypothesis'};
  board.links.push(link);return link;
}
export function scopeGraph(graph,scope={}) {
  const countries=scope.countries||COUNTRIES;
  const events=graph.nodes.filter(n=>n.kind==='event'&&countries.includes(n.country)&&
    (!scope.from||n.date.slice(0,4)>=scope.from)&&(!scope.to||n.date.slice(0,4)<=scope.to)&&(!scope.topic||n.topics.includes(scope.topic)));
  const constrained=scope.from||scope.to||scope.topic||COUNTRIES.some(c=>!countries.includes(c));
  if(!constrained)return new Set(graph.nodes.map(n=>n.id));
  const allowed=new Set(events.map(n=>n.id));
  // Only event-to-evidence/person adjacency, never a chain through a shared source.
  for(const e of graph.edges)if(allowed.has(e.from)&&['cites','person','relatedMaterial'].includes(e.type))allowed.add(e.to);
  // Scope through original events only; adding source citations cannot reintroduce events.
  for(const event of events)for(const id of event.sourceIds)allowed.add(id);
  // A scoped source may expose its verified author, without traversing that author to other works/events.
  const scopedSources=new Set([...allowed].filter(id=>graph.nodes.find(n=>n.id===id)?.kind==='source'));
  for(const edge of graph.edges)if(edge.type==='authoredBy'&&scopedSources.has(edge.from))allowed.add(edge.to);
  if(scope.topic)for(const node of graph.nodes)if(node.kind==='source'&&node.topics.includes(scope.topic)&&!scope.from&&!scope.to&&COUNTRIES.every(c=>countries.includes(c)))allowed.add(node.id);
  return allowed;
}
export function searchNodes(graph,query,{language='ko',scope={},kind='all',limit=12}={}) {
  const allowed=scopeGraph(graph,scope),terms=tokens(text(query,500));
  return graph.nodes.filter(n=>allowed.has(n.id)&&(kind==='all'||n.kind===kind)).map(node=>{
    const words=new Set(tokens(node.search)),title=tokens(node.locales[language].title);
    const matched=terms.filter(t=>words.has(t));
    const exactName = terms.length && node.originalName && tokens(node.originalName).join(' ') === terms.join(' ');
    const score=matched.reduce((sum,t)=>sum+(title.includes(t)?5:1),0) + (exactName ? 5 * terms.length : 0);
    return {node,score,matched};
  }).filter(item=>!terms.length||item.score>0).sort((a,b)=>b.score-a.score||
    (a.node.kind==='event'?0:1)-(b.node.kind==='event'?0:1)||String(a.node.date||'9999').localeCompare(String(b.node.date||'9999'))||a.node.id.localeCompare(b.node.id)).slice(0,limit);
}
export function neighbors(graph,id,{scope={},limit=12}={}) {
  const allowed=scopeGraph(graph,scope),byId=new Map(graph.nodes.map(n=>[n.id,n]));
  return graph.edges.filter(e=>e.from===id||e.to===id).map(edge=>({edge,node:byId.get(edge.from===id?edge.to:edge.from)}))
    .filter(x=>x.node&&allowed.has(x.node.id)&&(!x.edge.eventId||allowed.has(x.edge.eventId))).sort((a,b)=>(a.node.kind==='event'?0:1)-(b.node.kind==='event'?0:1)||a.node.id.localeCompare(b.node.id)).slice(0,limit);
}
export function findPath(graph,from,to,{scope={},maxDepth=3}={}) {
  if(from===to||!graph.nodes.some(n=>n.id===from)||!graph.nodes.some(n=>n.id===to))return null;
  const allowed=scopeGraph(graph,scope);if(!allowed.has(from)||!allowed.has(to))return null;
  const queue=[{id:from,nodes:[from],edges:[]}],visited=new Set([from]);
  while(queue.length){
    const route=queue.shift();if(route.edges.length>=Math.min(4,Math.max(1,maxDepth)))continue;
    for(const edge of graph.edges){
      if(!edge.sourceIds.length||(edge.eventId&&!allowed.has(edge.eventId))||!['from','to'].some(key=>edge[key]===route.id))continue;
      const next=edge.from===route.id?edge.to:edge.from;
      if(visited.has(next)||!allowed.has(next))continue;
      const result={id:next,nodes:[...route.nodes,next],edges:[...route.edges,edge]};
      if(next===to)return result;visited.add(next);queue.push(result);
    }
  }
  return null;
}
export function boardEdges(board,graph) {
  const ids=new Set(board.pins.map(p=>p.nodeId));
  const edges=graph.edges.filter(e=>ids.has(e.from)&&ids.has(e.to)).map(e=>({...e,id:`archive:${e.id}`,classification:'archive'}));
  edges.push(...board.links.map(e=>({...e,id:`private:${e.id}`,classification:'hypothesis'})));
  if(board.context){
    const events=board.pins.map(p=>graph.nodes.find(n=>n.id===p.nodeId)).filter(n=>n.kind==='event');
    // A date bucket is context, never a sourced historical connection or exact simultaneity.
    for(let i=0;i<events.length;i++)for(let j=i+1;j<events.length;j++){
      const a=events[i],b=events[j];
      if(a.country!==b.country&&a.date.slice(0,4)===b.date.slice(0,4)&&!edges.some(e=>(e.from===a.id&&e.to===b.id)||(e.to===a.id&&e.from===b.id)))
        edges.push({id:`context:${a.id}:${b.id}`,from:a.id,to:b.id,type:'sharedYear',classification:'context',sourceIds:[],year:a.date.slice(0,4)});
    }
  }
  return edges;
}
export function evidenceGroups(ids,graph) {
  const groups=new Map();
  for(const id of new Set(ids)){
    const source=graph.nodes.find(n=>n.id===id&&n.kind==='source');if(!source)continue;
    // Unknown family is not evidence that institutional independence was verified.
    const key=source.evidenceFamily||source.url||id;
    if(!groups.has(key))groups.set(key,[]);groups.get(key).push(source);
  }
  return [...groups.values()];
}
export function layoutBoard(board,graph) {
  const nodes=board.pins.map(p=>({pin:p,node:graph.nodes.find(n=>n.id===p.nodeId)})).filter(x=>x.node);
  const positions=new Map(),lanes=COUNTRIES.filter(country=>nodes.some(({node})=>node.kind==='event'&&node.country===country));
  if(board.mode==='chronology'){
    const events=nodes.filter(x=>x.node.kind==='event'),dates=events.map(x=>Number(x.node.date.slice(0,4)));
    const start=dates.length?Math.min(...dates):2000,end=dates.length?Math.max(...dates):2000,occupied=new Map();
    for(const {node} of events.sort((a,b)=>a.node.date.localeCompare(b.node.date))){
      const lane=Math.max(0,lanes.indexOf(node.country)),x=140+(Number(node.date.slice(0,4))-start)/Math.max(1,end-start)*1060;
      const previous=occupied.get(lane)||[];let row=0;while(previous.some(p=>p.row===row&&Math.abs(p.x-x)<205))row++;
      previous.push({x,row});occupied.set(lane,previous);
      positions.set(node.id,{x,row,lane});
    }
    const laneY=[];let cursor=100;
    for(let lane=0;lane<lanes.length;lane++){laneY[lane]=cursor;cursor+=Math.max(1,...(occupied.get(lane)||[]).map(p=>p.row+1))*100+75;}
    for(const p of positions.values())p.y=laneY[p.lane]+p.row*100;
    const bottom=cursor+40;
    nodes.filter(x=>x.node.kind!=='event').forEach(({node},i)=>positions.set(node.id,{x:140+(i%5)*240,y:bottom+Math.floor(i/5)*110}));
    return {positions,width:1400,height:Math.max(bottom+150,...[...positions.values()].map(p=>p.y+130)),start,end,lanes,laneY,bottom};
  }
  const counts={event:0,person:0,source:0};
  for(const {node,pin} of nodes){
    const index=counts[node.kind]++,column={person:0,event:1,source:3}[node.kind];
    const x=pin.x??140+column*280+(node.kind==='event'?index%2*260:0),y=pin.y??110+Math.floor(index/(node.kind==='event'?2:1))*115;
    positions.set(node.id,{x,y});
  }
  return {positions,width:Math.max(1250,...[...positions.values()].map(p=>p.x+150)),height:Math.max(650,...[...positions.values()].map(p=>p.y+100))};
}
export function exportBoard(board,graph) {
  const normalized=normalizeBoard(board,graph),ids=new Set(normalized.pins.map(p=>p.nodeId));
  const edges=boardEdges(normalized,graph);
  for(const pin of normalized.pins)for(const sid of graph.nodes.find(n=>n.id===pin.nodeId)?.sourceIds||[])ids.add(sid);
  for(const edge of edges)for(const sid of edge.sourceIds)ids.add(sid);
  return {format:'vietnam-peace-investigation',schemaVersion:1,archiveFingerprint:graph.inputSHA256,exportedAt:now(),board:normalized,
    evidenceSnapshot:structuredClone({nodes:graph.nodes.filter(n=>ids.has(n.id)).map(({search,...n})=>n),edges}),
    notice:{ko:'개인 조사 보드. 가설·동시기 연결은 아카이브의 사실 판단이 아니다.',en:'Personal investigation board. Hypotheses and temporal context are not archive findings.',vi:'Bảng điều tra cá nhân. Giả thuyết và bối cảnh thời gian không phải kết luận của kho.'}};
}
export function importBoard(serialized,graph) {
  if(typeof serialized!=='string'||serialized.length>LIMITS.bytes)fail('boardInvalid');
  let envelope;try{envelope=JSON.parse(serialized);}catch{fail('boardInvalid');}
  if(envelope?.format!=='vietnam-peace-investigation'||envelope.schemaVersion!==1)fail('boardInvalid');
  const board=normalizeBoard(envelope.board,graph);board.id=ident();board.updatedAt=now();
  return {board,archiveChanged:envelope.archiveFingerprint!==graph.inputSHA256};
}
