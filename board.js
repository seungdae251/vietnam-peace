import {languages,resolveLanguage,translate,term} from './i18n.mjs';
import {dateLabel,LITERATURE_GENRES} from './core.mjs';
import {COUNTRIES,LIMITS,createBoard,activeBoard,loadWorkspace,saveWorkspace,addPins,removePin,addHypothesis,
  searchNodes,neighbors,findPath,boardEdges,evidenceGroups,layoutBoard,exportBoard,importBoard} from './board-core.mjs';

import { settingTag } from './setting-tag.mjs';

const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?esc(u.href):'#';}catch{return '#';}};
let graph,base,catalogs,bundle,language='ko',workspace,storage,storageStatus,storageLocked=false;
let selection=null,query='',kind='all',resultLimit=12,pathResult=null,view,drag,lastEdit='';
const undo=[];
const board=()=>activeBoard(workspace),node=id=>graph.nodes.find(n=>n.id===id);
const t=(key,values)=>translate(bundle,key,values),u=(key,values)=>esc(t(key,values));
const title=id=>node(id)?.locales[language].title||id;
const country=c=>t(`boardCountry${c}`);
const edgeKey=e=>e.classification==='context'?'boardContextEdge':e.classification==='hypothesis'?'boardHypothesisEdge':'boardArchiveEdge';
const edgeLabel=e=>bundle.ui[`boardEdge_${e.type}`]||term(bundle,e.type);
const stamp=()=>{board().updatedAt=new Date().toISOString();};
function message(key=''){ $('#board-message').textContent=key?t(key):''; }
function status(){
  $('#storage-status').textContent=t(({ready:'boardReady',saved:'boardSaved',memory:'boardMemory',invalid:'boardStorageInvalid'})[storageStatus]);
  $('#board-undo').disabled=!undo.length;
}
function save(){
  stamp();storageStatus=storageLocked?'invalid':saveWorkspace(storage,workspace,graph);status();
}
function commit(action,{redraw=true,group=''}={}){
  const previous=JSON.stringify(workspace);
  try{action();}catch(error){workspace=JSON.parse(previous);message(bundle.ui[error.message]?error.message:'boardInvalid');return false;}
  if(JSON.stringify(workspace)!==previous){
    if(!group||lastEdit!==group){undo.push(previous);if(undo.length>20)undo.shift();}
    lastEdit=group;save();
  }
  if(redraw)render();else renderBoardOptions();
  return true;
}
function options(select,entries){
  const previous=select.value,selected=new Set([...select.selectedOptions].map(o=>o.value));
  select.replaceChildren(...entries.map(([value,label])=>new Option(label,value)));
  if(select.multiple){for(const option of select.options)option.selected=selected.has(option.value);}
  else if(entries.some(([value])=>value===previous))select.value=previous;
}
function renderBoardOptions(){
  options($('#board-select'),workspace.boards.map(b=>[b.id,b.title||t('boardDefault')]));$('#board-select').value=board().id;status();
}
function localize(next){
  language=resolveLanguage(next);bundle=catalogs[language];document.documentElement.lang=language;
  document.title=`${t('boardTab')} · ${t('brand')}`;
  document.querySelectorAll('[data-i18n]').forEach(el=>el.textContent=t(el.dataset.i18n));
  for(const attr of ['placeholder','aria-label'])document.querySelectorAll(`[data-i18n-${attr}]`).forEach(el=>el.setAttribute(attr,t(el.getAttribute(`data-i18n-${attr}`))));
  $('#board-language').value=language;$('#archive-home').href=`./?lang=${language}`;$('#board-visual-link').href=`visual-search.html?lang=${language}`;
  $('#board-inspector').setAttribute('aria-label',t('boardInspector'));
  $('#board-countries').innerHTML=COUNTRIES.map(c=>`<label><input type="checkbox" value="${c}" ${board().scope.countries.includes(c)?'checked':''}>${esc(country(c))}</label>`).join('');
  options($('#board-topic'),[['',t('allTopics')],...[...new Set(graph.nodes.flatMap(n=>n.topics))].sort().map(v=>[v,term(bundle,v)])]);
  options($('#board-kind'),[['all',t('boardKindAll')],...['event','person','source'].map(v=>[v,t(`boardKind_${v}`)])]);
  options($('#board-mode'),[['network',t('boardNetwork')],['chronology',t('boardChronology')]]);
  try{storage?.setItem('vietnam-peace-language',language);}catch{}
  history.replaceState(null,'',`${location.pathname}?lang=${language}`);
  message();render();
}
function render(){
  renderBoardOptions();
  for(const [id,key] of [['board-title','title'],['board-question','question'],['board-notes','notes']])$('#'+id).value=board()[key];
  $('#board-from').value=board().scope.from;$('#board-to').value=board().scope.to;$('#board-topic').value=board().scope.topic;
  $('#board-countries').querySelectorAll('input').forEach(el=>el.checked=board().scope.countries.includes(el.value));
  $('#board-mode').value=board().mode;$('#board-context').checked=board().context;
  $('#board-count').textContent=t('boardRecordCount',{count:board().pins.length});
  $('#board-time-help').hidden=board().mode!=='chronology';$('#board-empty').hidden=!!board().pins.length;
  $('#board-clear').disabled=!board().pins.length;
  const entries=board().pins.map(p=>[p.nodeId,title(p.nodeId)]);
  for(const id of ['board-link-from','board-link-to','board-path-from','board-path-to'])options($('#'+id),entries);
  const evidence=[...new Set(board().pins.flatMap(p=>node(p.nodeId).sourceIds))];
  options($('#board-link-sources'),evidence.map(id=>[id,title(id)]));
  $('#board-recent').innerHTML=board().queries.map(q=>`<button data-query="${esc(q)}">${esc(q)}</button>`).join('');
  renderResults();renderGraph();renderInspector();renderPath();
}
function recordCard(n){
  const x=n.locales[language],pinned=board().pins.some(p=>p.nodeId===n.id);
  return `<article class="board-result">${settingTag(n,language)}<span class="board-kind">${u(`boardKind_${n.kind}`)}${n.date?` · ${esc(dateLabel(n,language))}`:''}</span><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p><div class="board-actions"><button data-inspect="${esc(n.id)}">${u('boardPreview')}</button><button data-add="${esc(n.id)}" ${pinned?'disabled':''}>${u(pinned?'boardPinned':'boardAdd')}</button></div></article>`;
}
function renderResults(){
  const matches=searchNodes(graph,query,{language,scope:board().scope,kind,limit:graph.nodes.length});
  $('#board-result-count').textContent=t('boardResults',{count:matches.length});
  $('#board-results').innerHTML=matches.slice(0,resultLimit).map(({node:n})=>recordCard(n)).join('')||`<p>${u('boardNoResults')}</p>`;
  $('#board-more').hidden=matches.length<=resultLimit;
}
function sourceLinks(ids){
  return evidenceGroups(ids,graph).map(group=>`<div><p class="muted">${u('boardSourceFamily',{family:group[0].evidenceFamily||t('boardFamilyUnknown')})}</p>${group.map(s=>{
    const x=s.locales[language],original=base.sources.find(r=>r.id===s.id);
    return `<a class="source-link" href="${safeURL(s.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)} ↗<small>${u(`link_${original.linkKind}`)} · ${u(`lang_${s.language}`)}</small></a>${s.originalTitle&&s.originalTitle!==x.title?`<p class="muted">${u('originalTitle')}: <bdi lang="${esc(s.language)}">${esc(s.originalTitle)}</bdi></p>`:''}<p>${esc(x.text)}</p><p class="review-note">${esc(x.note)}</p>`;
  }).join('')}</div>`).join('');
}
function renderInspector(){
  let html=`<h2>${u('boardInspector')}</h2>`;
  if(!selection){$('#board-inspector').innerHTML=html+`<p>${u('boardSelectRecord')}</p>`;return;}
  if(selection.kind==='edge'){
    const e=boardEdges(board(),graph).find(e=>e.id===selection.id);
    if(!e){selection=null;renderInspector();return;}
    html+=`<h3>${u(edgeKey(e))}</h3><p>${esc(title(e.from))} → ${esc(title(e.to))}</p><p>${esc(e.label||edgeLabel(e))}</p><p>${esc(e.note||'')}</p>`;
    if(e.classification==='hypothesis')html+=`<p class="review-note">${u('boardLinkHelp')}</p><button data-remove-link="${esc(e.id.slice(8))}">${u('boardRemove')}</button>`;
    if(e.classification==='context')html+=`<p class="review-note">${u('boardSharedQuery')}</p>`;
    html+=e.sourceIds.length?`<h3>${u('boardEvidence')}</h3>${sourceLinks(e.sourceIds)}`:`<p>${u('boardNoEdgeEvidence')}</p>`;
  }else{
    const n=node(selection.id);if(!n){selection=null;renderInspector();return;}
    const x=n.locales[language],pin=board().pins.find(p=>p.nodeId===n.id);
    html+=`${settingTag(n,language)}<span class="board-kind">${u(`boardKind_${n.kind}`)}</span><h3>${esc(x.title)}</h3>${n.date?`<p>${esc(dateLabel(n,language))}${n.dateDisputed?` · ${u('dateDisputed')}`:''}</p>`:''}<p>${esc(x.place||'')}</p><p>${esc(x.text)}</p><p class="review-note">${esc(x.note)}</p>`;
    if(n.review)html+=`<p>${esc(term(bundle,n.review))}</p>`;
    if(n.genre)html+=`<p>${esc(term(bundle,n.genre))} · ${u(`lang_${n.language}`)}</p>`;
    if(LITERATURE_GENRES.includes(n.genre))html+=`<p class="review-note">${u('ragLiterature')}</p>`;
    if(n.kind==='event')html+=`<a href="./?lang=${language}&view=timeline&event=${encodeURIComponent(n.id)}#explore">${u('boardOpenArchive')} ↗</a>`;
    html+=`<div class="board-actions">${!pin?`<button data-add="${esc(n.id)}">${u('boardAdd')}</button>`:`<button data-remove="${esc(n.id)}">${u('boardRemove')}</button>`}<button data-add-evidence="${esc(n.id)}">${u('boardAddEvidence')}</button></div>`;
    if(pin)html+=`<label><span>${u('boardStatus')}</span><select id="board-pin-status">${['unreviewed','relevant','question'].map(s=>`<option value="${s}" ${s===pin.status?'selected':''}>${u(`boardStatus_${s}`)}</option>`).join('')}</select></label><label><span>${u('boardPinNote')}</span><textarea id="board-pin-note" rows="4" maxlength="5000">${esc(pin.note)}</textarea></label>`;
    html+=`<hr><h3>${u('boardNeighbors')}</h3>`;
    const related=neighbors(graph,n.id,{scope:board().scope});
    html+=related.length?related.map(({node:n,edge:e})=>`<div class="board-result"><small>${esc(edgeLabel(e))}</small><button data-inspect="${esc(n.id)}">${esc(title(n.id))}</button><button data-add="${esc(n.id)}" ${board().pins.some(p=>p.nodeId===n.id)?'disabled':''}>${u('boardAdd')}</button></div>`).join(''):`<p>${u('boardNoNeighbors')}</p>`;
    html+=`<hr><h3>${u('boardEvidence')}</h3><p class="muted">${u('boardFamilyHelp')}</p>${sourceLinks(n.sourceIds)}`;
  }
  $('#board-inspector').innerHTML=html;
}
function renderPath(){
  const el=$('#board-path-result');if(!pathResult){el.replaceChildren();return;}
  el.innerHTML=pathResult.found?`<ol class="board-path-list">${pathResult.found.nodes.map((id,i)=>`<li><button data-inspect="${esc(id)}">${esc(title(id))}</button>${i?`<p>${esc(edgeLabel(pathResult.found.edges[i-1]))}</p>${sourceLinks(pathResult.found.edges[i-1].sourceIds)}`:''}</li>`).join('')}</ol><button id="board-add-path">${u('boardAddPath')}</button>`:`<p>${u('boardNoPath')}</p>`;
}
function fitted(layout){
  const ps=[...layout.positions.values()];
  if(!ps.length)return {x:0,y:0,w:1250,h:650};
  if(board().mode==='chronology')return {x:0,y:0,w:layout.width,h:layout.height};
  const minX=Math.min(...ps.map(p=>p.x-150)),minY=Math.min(...ps.map(p=>p.y-90));
  return {x:minX,y:minY,w:Math.max(Math.max(...ps.map(p=>p.x+150))-minX,400),h:Math.max(Math.max(...ps.map(p=>p.y+90))-minY,240)};
}
function applyView(){ $('#board-canvas').setAttribute('viewBox',`${view.x} ${view.y} ${view.w} ${view.h}`); }
function renderGraph(){
  const layout=layoutBoard(board(),graph),edges=boardEdges(board(),graph);
  if(!view)view=fitted(layout);
  const nodes=board().pins.map(p=>node(p.nodeId));
  const pairs=new Map();
  const lines=edges.map(e=>{
    const a=layout.positions.get(e.from),b=layout.positions.get(e.to),pair=[e.from,e.to].sort().join('|'),index=pairs.get(pair)||0;
    pairs.set(pair,index+1);
    const distance=Math.hypot(b.x-a.x,b.y-a.y)||1,offset=index*90;
    const d=index?`M${a.x} ${a.y} Q${(a.x+b.x)/2-(b.y-a.y)/distance*offset} ${(a.y+b.y)/2+(b.x-a.x)/distance*offset} ${b.x} ${b.y}`:`M${a.x} ${a.y} L${b.x} ${b.y}`;
    return `<g data-edge="${esc(e.id)}" role="button" tabindex="0" aria-label="${u(edgeKey(e))}: ${esc(title(e.from))} → ${esc(title(e.to))}"><title>${u(edgeKey(e))} · ${esc(e.label||edgeLabel(e))}</title><path class="board-edge-hit" d="${d}"/><path class="board-edge ${e.classification} ${selection?.id===e.id?'selected':''}" d="${d}"/></g>`;
  }).join('');
  const cards=nodes.map(n=>{
    const p=layout.positions.get(n.id),chars=Array.from(title(n.id)),rows=[];
    // Bound labels; the complete localized title is always available to assistive technology and the inspector.
    let line='',width=0;
    for(const char of chars){
      const size=/[\u0000-\u024f]/u.test(char)?7:13;
      if(width+size>184){rows.push(line);line='';width=0;if(rows.length===3){rows[2]=rows[2].slice(0,-1)+'…';break;}}
      line+=char;width+=size;
    }
    if(line&&rows.length<3)rows.push(line);
    return `<g data-node="${esc(n.id)}" class="board-node ${n.kind} ${selection?.id===n.id?'selected':''}" transform="translate(${p.x},${p.y})" tabindex="0" role="button" aria-label="${esc(title(n.id))}" aria-pressed="${selection?.id===n.id}"><title>${esc(title(n.id))}</title><rect x="-106" y="-44" width="212" height="88" rx="8"/><text x="-96" y="-26" class="node-meta">${esc(n.locales[language].settingLabel || t(`boardKind_${n.kind}`))}${n.date?' · '+esc(n.date.slice(0,4)):''}</text><text x="-96" y="-6">${rows.map((r,i)=>`<tspan x="-96" dy="${i?17:0}">${esc(r)}</tspan>`).join('')}</text></g>`;
  }).join('');
  const lanes=board().mode==='chronology'?layout.lanes.map((c,i)=>`<text class="board-lane" x="12" y="${layout.laneY[i]-60}">${esc(country(c))}</text>`).join('')+`<text class="board-lane" x="34" y="28">${layout.start} → ${layout.end}</text><text class="board-lane" x="12" y="${layout.bottom-65}">${u('boardUntimed')}</text>`:'';
  $('#board-canvas').innerHTML=lanes+lines+cards;applyView();
}
function zoom(factor,anchor={x:.5,y:.5}){
  const w=Math.min(20000,Math.max(250,view.w*factor)),ratio=w/view.w,h=view.h*ratio;
  view={x:view.x+(view.w-w)*anchor.x,y:view.y+(view.h-h)*anchor.y,w,h};applyView();
}
function point(event){
  const svg=$('#board-canvas'),matrix=svg.getScreenCTM();
  return new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
}
function inspect(kind,id){
  selection={kind,id};renderGraph();renderInspector();
  const target=[...$('#board-canvas').querySelectorAll('[data-node],[data-edge]')].find(el=>el.dataset[kind==='node'?'node':'edge']===id);target?.focus({preventScroll:true});
}
function add(ids){if(commit(()=>addPins(board(),ids,graph))){view=null;renderGraph();}}
function start(topic){
  const ids=topic==='1965'?graph.nodes.filter(n=>n.kind==='event'&&n.date.startsWith('1965')&&['VN','US','KR'].includes(n.country)).map(n=>n.id):topic==='brown'?['e-kr-brown','en-frus-korea-82']:['e-us-kent','e-cambodia'];
  add(ids);
}
function runSearch(){
  query=$('#board-query').value.trim();resultLimit=12;
  commit(()=>{if(query)board().queries=[...board().queries.filter(q=>q!==query),query].slice(-12);});
}
document.addEventListener('focusin',()=>{lastEdit='';});
document.addEventListener('input',e=>{
  if(!workspace)return;
  const fields={'board-title':'title','board-question':'question','board-notes':'notes'};
  if(fields[e.target.id])commit(()=>board()[fields[e.target.id]]=e.target.value,{redraw:false,group:e.target.id});
  if(e.target.id==='board-pin-note')commit(()=>board().pins.find(p=>p.nodeId===selection.id).note=e.target.value,{redraw:false,group:e.target.id});
});
document.addEventListener('change',async e=>{
  if(!workspace)return;
  const id=e.target.id;
  if(id==='board-language')localize(e.target.value);
  if(id==='board-select')commit(()=>{workspace.activeBoardId=e.target.value;selection=null;view=null;pathResult=null;query='';$('#board-query').value='';});
  if(id==='board-mode')commit(()=>{board().mode=e.target.value;view=null;});
  if(id==='board-context')commit(()=>board().context=e.target.checked);
  if(id==='board-pin-status')commit(()=>board().pins.find(p=>p.nodeId===selection.id).status=e.target.value);
  if(e.target.closest('#board-scope')){
    const from=$('#board-from'),to=$('#board-to');
    const invalid=!from.checkValidity()||!to.checkValidity()||(from.value&&to.value&&+from.value>+to.value);
    if(invalid){message('yearError');return;}message();
    commit(()=>{board().scope={countries:[...$('#board-countries').querySelectorAll('input:checked')].map(e=>e.value),from:from.value,to:to.value,topic:$('#board-topic').value};kind=$('#board-kind').value;pathResult=null;});
  }
  if(id==='board-import'){
    const file=e.target.files[0];if(!file)return;
    try{
      if(file.size>LIMITS.bytes)throw new Error('boardInvalid');
      const imported=importBoard(await file.text(),graph);
      if(commit(()=>{if(workspace.boards.length>=LIMITS.boards)throw new Error('boardLimit');workspace.boards.push(imported.board);workspace.activeBoardId=imported.board.id;selection=null;view=null;pathResult=null;}))message(imported.archiveChanged?'boardImportChanged':'boardImported');
    }catch(error){message(bundle.ui[error.message]?error.message:'boardInvalid');}
    e.target.value='';
  }
});
document.addEventListener('submit',e=>{
  if(!workspace)return;e.preventDefault();
  if(e.target.id==='board-search-form')runSearch();
  if(e.target.id==='board-link-form')commit(()=>{
    addHypothesis(board(),{from:$('#board-link-from').value,to:$('#board-link-to').value,label:$('#board-link-label').value,note:$('#board-link-note').value,sourceIds:[...$('#board-link-sources').selectedOptions].map(o=>o.value)},graph);
    $('#board-link-label').value='';$('#board-link-note').value='';
  });
  if(e.target.id==='board-path-form'){pathResult={found:findPath(graph,$('#board-path-from').value,$('#board-path-to').value,{scope:board().scope})};renderPath();}
});
document.addEventListener('click',e=>{
  if(!workspace)return;
  const b=e.target.closest('button');if(!b)return;
  const id=b.id;message();
  if(b.dataset.add)add([b.dataset.add]);
  if(b.dataset.inspect)inspect('node',b.dataset.inspect);
  if(b.dataset.addEvidence)add(node(b.dataset.addEvidence).sourceIds);
  if(b.dataset.remove)commit(()=>{removePin(board(),b.dataset.remove);selection=null;pathResult=null;});
  if(b.dataset.removeLink)commit(()=>{board().links=board().links.filter(l=>l.id!==b.dataset.removeLink);selection=null;});
  if(b.dataset.starter)start(b.dataset.starter);
  if(b.dataset.query){$('#board-query').value=b.dataset.query;runSearch();}
  if(id==='board-more'){resultLimit+=12;renderResults();}
  if(id==='board-new')commit(()=>{
    if(workspace.boards.length>=LIMITS.boards)throw new Error('boardLimit');
    const fresh=createBoard(t('boardDefault'));workspace.boards.push(fresh);workspace.activeBoardId=fresh.id;selection=null;view=null;pathResult=null;query='';$('#board-query').value='';
  });
  if(id==='board-undo'&&undo.length){workspace=JSON.parse(undo.pop());lastEdit='';selection=null;pathResult=null;view=null;save();render();}
  if(id==='board-clear')commit(()=>{board().pins=[];board().links=[];selection=null;pathResult=null;view=null;});
  if(id==='board-fit'){view=null;renderGraph();}
  if(id==='board-zoom-in')zoom(.8);
  if(id==='board-zoom-out')zoom(1.25);
  if(b.dataset.pan){
    const delta={left:[-.2,0],right:[.2,0],up:[0,-.2],down:[0,.2]}[b.dataset.pan];
    view={...view,x:view.x+view.w*delta[0],y:view.y+view.h*delta[1]};applyView();
  }
  if(id==='board-add-path'&&pathResult?.found)add(pathResult.found.nodes);
  if(id==='board-export'){
    const url=URL.createObjectURL(new Blob([JSON.stringify(exportBoard(board(),graph),null,2)],{type:'application/json;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='vietnam-peace-investigation.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
});
const svg=$('#board-canvas');
svg.addEventListener('wheel',e=>{
  // Preserve ordinary page scrolling on touch-oriented devices.
  if(matchMedia('(pointer:coarse)').matches&&!e.ctrlKey)return;
  e.preventDefault();const p=point(e),factor=Math.exp(Math.max(-.3,Math.min(.3,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1)*.002)));
  zoom(factor,{x:(p.x-view.x)/view.w,y:(p.y-view.y)/view.h});
},{passive:false});
svg.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.target.closest('[data-edge]'))return;
  const el=e.target.closest('[data-node]'),p=point(e),pin=el?board().pins.find(p=>p.nodeId===el.dataset.node):null;
  drag={id:pin?.nodeId,start:p,screen:{x:e.clientX,y:e.clientY},view:{...view},previous:JSON.stringify(workspace),moved:false};
  if(pin)drag.position=layoutBoard(board(),graph).positions.get(pin.nodeId);
  if(e.pointerType==='mouse')svg.setPointerCapture(e.pointerId);
});
svg.addEventListener('pointermove',e=>{
  if(!drag||e.pointerType!=='mouse')return;
  if(Math.hypot(e.clientX-drag.screen.x,e.clientY-drag.screen.y)<4&&!drag.moved)return;
  drag.moved=true;
  const p=point(e),dx=p.x-drag.start.x,dy=p.y-drag.start.y;
  if(drag.id){
    if(board().mode==='chronology')return;
    const pin=board().pins.find(p=>p.nodeId===drag.id);pin.x=Math.max(-5000,Math.min(10000,drag.position.x+dx));pin.y=Math.max(-5000,Math.min(10000,drag.position.y+dy));renderGraph();
  }else{
    // Compute delta against the original transform while panning.
    const matrix=svg.getScreenCTM();const scaleX=Math.hypot(matrix.a,matrix.b);
    view={...drag.view,x:drag.view.x-(e.clientX-drag.screen.x)/scaleX,y:drag.view.y-(e.clientY-drag.screen.y)/scaleX};applyView();
  }
});
svg.addEventListener('pointerup',e=>{
  if(!drag)return;const finished=drag;drag=null;
  if(finished.moved&&finished.id&&board().mode==='network'){undo.push(finished.previous);if(undo.length>20)undo.shift();save();}
  if(!finished.moved){const el=e.target.closest('[data-node]');if(el||finished.id)inspect('node',el?.dataset.node||finished.id);}
});
svg.addEventListener('pointercancel',()=>{if(drag?.moved&&drag.id){workspace=JSON.parse(drag.previous);renderGraph();}drag=null;});
svg.addEventListener('click',e=>{const el=e.target.closest('[data-edge]');if(el)inspect('edge',el.dataset.edge);});
svg.addEventListener('keydown',e=>{
  const el=e.target.closest('[data-node],[data-edge]');
  if(el&&['Enter',' '].includes(e.key)){e.preventDefault();inspect(el.dataset.node?'node':'edge',el.dataset.node||el.dataset.edge);}
  if(el?.dataset.node&&e.shiftKey&&board().mode==='network'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();const id=el.dataset.node;commit(()=>{
      const p=layoutBoard(board(),graph).positions.get(id),pin=board().pins.find(p=>p.nodeId===id);
      pin.x=Math.max(-5000,Math.min(10000,p.x+({ArrowLeft:-20,ArrowRight:20}[e.key]||0)));pin.y=Math.max(-5000,Math.min(10000,p.y+({ArrowUp:-20,ArrowDown:20}[e.key]||0)));
    });inspect('node',id);
  }
});
try{
  const load=async file=>{const r=await fetch(file);if(!r.ok)throw new Error('loadError');return r.json();};
  const [g,d,...bundles]=await Promise.all([load('graph-index.json'),load('data.json'),...languages.map(l=>load(`locales/${l}.json`))]);
  graph=g;base=d;catalogs=Object.fromEntries(languages.map((l,i)=>[l,bundles[i]]));
  let saved;try{storage=localStorage;saved=storage.getItem('vietnam-peace-language');}catch{}
  language=resolveLanguage(new URLSearchParams(location.search).get('lang'),saved);bundle=catalogs[language];
  const loaded=loadWorkspace(storage,graph,t('boardDefault'));workspace=loaded.workspace;storageStatus=loaded.status;storageLocked=storageStatus==='invalid';
  localize(language);
}catch(error){
  $('#board-message').textContent='자료를 불러오지 못했습니다. 새로고침해 주세요. · Không thể tải dữ liệu. Vui lòng tải lại trang. · Unable to load data. Please reload the page.';
  console.error('Investigation board failed to load',error);
}
