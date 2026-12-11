import {languages,resolveLanguage,translate,term} from './i18n.mjs';
import {dateLabel,LITERATURE_GENRES} from './core.mjs';
import {COUNTRIES} from './board-core.mjs';
import {createVisualIndex,visualClusters,visualSelection,visualBranches,queryMatches,VISUAL_KINDS} from './visual-search-core.mjs';

import { settingTag } from './setting-tag.mjs';

const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?esc(u.href):'#';}catch{return '#';}};
let index,base,catalogs,bundle,language='ko',topic='justice',filters={country:'',from:'',to:'',query:''},selection,selected=null,focusId='';
const expanded=new Set(),limits=new Map(),groupOpen={person:true,event:true,source:false};
let treePaths=new Map(),pathNumbers=0,seenRecords=new Set();
const t=(key,values)=>translate(bundle,key,values),u=(key,values)=>esc(t(key,values));
const node=id=>index.byId.get(id),title=id=>node(id).locales[language].title;
const getPath=key=>treePaths.get(key);
function relation(edge,reverse){
  if(edge.type==='authoredBy'&&reverse)return t('visualAuthorWorks');
  if(edge.type==='cites'&&reverse)return t('visualCitedBy');
  if(edge.type==='person'&&reverse)return t('visualEventPerson');
  return bundle.ui[`boardEdge_${edge.type}`]||term(bundle,edge.type);
}
function persistURL(){
  const params=new URLSearchParams({lang:language,topic});
  for(const key of ['country','from','to'])if(filters[key])params.set(key,filters[key]);
  // Search text stays in page memory. URLs never carry the visitor's question/query.
  history.replaceState(null,'',`${location.pathname}?${params}`);
}
function localize(next){
  language=resolveLanguage(next);bundle=catalogs[language];document.documentElement.lang=language;
  document.title=`${t('visualLink')} · ${t('brand')}`;
  document.querySelectorAll('[data-i18n]').forEach(el=>el.textContent=t(el.dataset.i18n));
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el=>el.placeholder=t(el.dataset.i18nPlaceholder));
  $('#visual-language').value=language;$('#visual-home').href=`./?lang=${language}`;$('#visual-board').href=`board.html?lang=${language}`;
  $('#visual-country').replaceChildren(new Option(t('visualAllCountries'),''),...COUNTRIES.map(c=>new Option(t(`boardCountry${c}`),c)));
  $('#visual-country').value=filters.country;
  render();
}
function sourceLinks(ids){
  return [...new Set(ids)].map(id=>node(id)).filter(n=>n?.kind==='source').map(n=>{
    const original=base.sources.find(s=>s.id===n.id),x=n.locales[language];
    return `<div class="visual-source"><a class="source-link" href="${safeURL(n.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)} ↗<small>${u(`link_${original.linkKind}`)} · ${u('visualOriginalLanguage',{language:t(`lang_${n.language}`)})}</small></a>${n.originalTitle&&x.title!==n.originalTitle?`<p class="original-title">${u('originalTitle')}: <bdi lang="${esc(n.language)}">${esc(n.originalTitle)}</bdi></p>`:''}<p class="visual-small">${esc(x.text)}</p><p class="review-note">${esc(x.note)}</p></div>`;
  }).join('');
}
function render(){
  const clusters=visualClusters(index,filters),max=Math.max(1,...clusters.map(c=>c.count));
  selection=visualSelection(index,topic,filters);
  if(focusId&&!selection.allowed.has(focusId))focusId='';
  if(selected&&!selection.allowed.has(selected.id))selected=null;
  $('#visual-cloud').innerHTML=clusters.map(c=>`<button type="button" class="visual-word" data-topic="${esc(c.topic)}" style="--word-size:${Math.sqrt(c.count/max).toFixed(3)}" aria-pressed="${c.topic===topic}" aria-label="${esc(term(bundle,c.topic))}: ${u('visualCount',{count:c.count})}">${esc(term(bundle,c.topic))}<small>${c.count}</small></button>`).join('');
  $('#visual-results').textContent=t('visualSavedScope',{topic:term(bundle,topic),count:selection.count});
  $('#visual-return').hidden=!focusId;
  renderTree();renderInspector();persistURL();
}
function pathKey(path){return JSON.stringify(path);}
function registerPath(path){const key=String(pathNumbers++);treePaths.set(key,path);return key;}
function treeRow(path,connection){
  const id=path.at(-1),n=node(id),key=registerPath(path),lookup=pathKey(path),isExpanded=expanded.has(lookup),repeated=seenRecords.has(id);seenRecords.add(id);
  const candidates=visualBranches(index,selection,path,{limit:170}),limit=limits.get(lookup)||5,children=candidates.slice(0,limit),x=n.locales[language];
  const label=connection?`<div class="visual-edge-label">${connection.reverse?'←':'→'} ${esc(relation(connection.edge,connection.reverse))}</div>`:'';
  return `<li><div class="visual-node-wrap">${label}<div class="visual-node ${n.kind} ${selected?.id===id?'is-selected':''}"><div class="visual-node-meta">${settingTag(n,language)}<span>${u(`boardKind_${n.kind}`)}</span>${n.date?`<time>${esc(dateLabel(n,language))}${n.dateDisputed?' · '+u('dateDisputed'):''}</time>`:''}${n.genre?`<span>${esc(term(bundle,n.genre))}</span>`:''}</div><button type="button" class="visual-node-title" data-inspect="${key}" aria-label="${u('visualInspectRecord',{title:x.title})}">${esc(x.title)}</button>${repeated?`<span class="visual-repeat">↪ ${u('visualRepeat')}</span>`:''}<div class="visual-node-actions"><button type="button" data-inspect="${key}">${u('visualInspect')}</button>${candidates.length?`<button type="button" data-expand="${key}" aria-expanded="${isExpanded}" aria-controls="visual-children-${key}" aria-label="${u(isExpanded?'visualCollapseRecord':'visualExpandRecord',{title:x.title})}">${isExpanded?'−':'+'} ${u(isExpanded?'visualCollapse':'visualExpand')} · ${candidates.length}</button>`:''}</div></div>${path.length>3?`<p class="visual-small">${u('visualDepth')}</p>`:''}${candidates.length?`<div id="visual-children-${key}" ${isExpanded?'':'hidden'}>${isExpanded?`<ul class="visual-tree-list">${children.map(child=>treeRow([...path,child.id],child)).join('')}</ul>${candidates.length>limit?`<button type="button" class="visual-more" data-more-path="${key}">${u('visualMore',{count:candidates.length-limit})}</button>`:''}`:''}</div>`:''}</div></li>`;
}
function renderTree(){
  treePaths=new Map();pathNumbers=0;seenRecords=new Set();
  const rootTitle=focusId?title(focusId):term(bundle,topic);
  const root=`<div class="visual-tree-root"><small>${u(focusId?'visualChosen':'visualTopics')}</small>${esc(rootTitle)}</div>`;
  let html;
  if(focusId)html=`<ul class="visual-tree-list">${treeRow([focusId])}</ul>`;
  else html=`<div class="visual-tree-groups">${VISUAL_KINDS.map(kind=>{
    const ids=selection.groups[kind],limit=limits.get(kind)||5;
    return `<details class="visual-tree-group" data-group="${kind}" ${groupOpen[kind]?'open':''}><summary>${u(`boardKind_${kind}`)}<small>${u('visualCount',{count:kind==='source'?new Set(ids.map(id=>node(id).url)).size:ids.length})}</small></summary>${ids.length?`<ul class="visual-tree-list">${ids.slice(0,limit).map(id=>treeRow([id])).join('')}</ul>${ids.length>limit?`<button type="button" class="visual-more" data-more-group="${kind}">${u('visualMore',{count:ids.length-limit})}</button>`:''}`:`<p class="visual-small">${u(kind==='person'?'visualNoPeople':'visualEmpty')}</p>`}</details>`;
  }).join('')}</div>`;
  $('#visual-tree-content').innerHTML=root+(selection.ids.length||focusId?html:`<p class="visual-empty">${u('visualEmpty')}</p>`);
  renderBreadcrumb();
}
function renderBreadcrumb(){
  const path=selected?.path||[];
  $('#visual-breadcrumb').innerHTML=`<span>${u('visualPath')}: </span><button type="button" class="visual-breadcrumb-item" data-return>${esc(term(bundle,topic))}</button>${path.map((id,i)=>`<span aria-hidden="true"> › </span><button type="button" class="visual-breadcrumb-item" data-crumb="${i}">${esc(title(id))}</button>`).join('')}`;
}
function renderInspector(){
  const el=$('#visual-inspector');
  let html=`<span class="visual-step" aria-hidden="true">03</span><h2 id="visual-inspector-heading">${u('visualChosen')}</h2>`;
  if(!selected){el.innerHTML=html+`<p class="visual-small">${u('visualSelectHelp')}</p>`;return;}
  const n=node(selected.id),x=n.locales[language],reason=selection.members.get(n.id);
  const previous=selected.path.at(-2),edge=selected.edge;
  html+=`${settingTag(n,language)}<span class="visual-node-meta">${u(`boardKind_${n.kind}`)}${n.genre?' · '+esc(term(bundle,n.genre)):''}</span><h3>${esc(x.title)}</h3>${n.date?`<p>${esc(dateLabel(n,language))}${n.dateDisputed?' · '+u('dateDisputed'):''}</p>`:''}${x.place?`<p class="visual-small">${esc(x.place)}</p>`:''}<p>${esc(x.text)}</p>`;
  if(LITERATURE_GENRES.includes(n.genre))html+=`<p class="review-note">${u('ragLiterature')}</p>`;
  html+=`<div class="visual-why"><strong>${u('visualWhy')}</strong>${edge&&previous?`${esc(title(previous))}<br>${selected.reverse?'←':'→'} ${esc(relation(edge,selected.reverse))}<br>${u(selected.reverse?'visualEdgeReverse':'visualEdgeForward')}`:u(`visualReason_${reason.reason}`)}${filters.query&&queryMatches(n,filters.query)?`<br>${u('visualQueryMatch')}`:''}</div>`;
  if(n.review)html+=`<p class="visual-small">${esc(term(bundle,n.review))}</p>`;
  if(x.note)html+=`<p class="review-note">${esc(x.note)}</p>`;
  html+=`<div class="visual-actions"><button type="button" data-focus>${u('visualFocus')}</button>${n.kind==='event'?`<a href="./?lang=${language}&view=timeline&event=${encodeURIComponent(n.id)}#explore">${u('boardOpenArchive')} ↗</a>`:''}</div>`;
  if(edge)html+=`<details open><summary>${u('visualEvidence')}</summary><p class="visual-small">${esc(relation(edge,selected.reverse))}</p>${sourceLinks(edge.sourceIds)}</details>`;
  else if(reason.sourceIds.length)html+=`<details open><summary>${u('visualEvidence')}</summary>${sourceLinks(reason.sourceIds)}</details>`;
  const ownIds=n.sourceIds.filter(id=>!edge?.sourceIds.includes(id)&&!(!edge&&reason.sourceIds.includes(id)));
  if(ownIds.length)html+=`<details><summary>${u('visualRecordEvidence')}</summary>${sourceLinks(ownIds)}</details>`;
  html+=`<p class="visual-small">${u('visualCountNote')}</p>`;el.innerHTML=html;
}
function choose(path){
  const id=path.at(-1),previous=path.at(-2);
  const edge=previous?index.graph.edges.filter(e=>(e.from===previous&&e.to===id)||(e.to===previous&&e.from===id)).sort((a,b)=>(b.type==='authoredBy')-(a.type==='authoredBy'))[0]:null;
  selected={id,path:[...path],edge,reverse:edge?.to===previous};
  renderTree();renderInspector();
}
function refocus(selector){$(selector)?.focus({preventScroll:true});}
document.addEventListener('click',event=>{
  if(!index)return;const b=event.target.closest('button');if(!b)return;
  if(b.dataset.topic){
    topic=b.dataset.topic;focusId='';selected=null;expanded.clear();limits.clear();render();
    const target=[...$('#visual-cloud').querySelectorAll('button')].find(el=>el.dataset.topic===topic);target?.focus({preventScroll:true});
  }
  if(b.dataset.inspect){
    const path=getPath(b.dataset.inspect);if(path){choose(path);refocus('#visual-inspector [data-focus]');}
  }
  if(b.dataset.expand){
    const path=getPath(b.dataset.expand),lookup=pathKey(path);
    expanded.has(lookup)?expanded.delete(lookup):expanded.add(lookup);renderTree();
    const entry=[...treePaths].find(([,p])=>pathKey(p)===lookup);if(entry)refocus(`[data-expand="${entry[0]}"]`);
  }
  if(b.dataset.moreGroup){limits.set(b.dataset.moreGroup,(limits.get(b.dataset.moreGroup)||5)+5);renderTree();}
  if(b.dataset.morePath){const path=getPath(b.dataset.morePath),lookup=pathKey(path);limits.set(lookup,(limits.get(lookup)||5)+5);renderTree();}
  if(b.hasAttribute('data-focus')&&selected){focusId=selected.id;expanded.add(pathKey([focusId]));selected={id:focusId,path:[focusId]};render();}
  if(b.id==='visual-return'||b.hasAttribute('data-return')){focusId='';selected=null;render();}
  if(b.dataset.crumb!==undefined&&selected){choose(selected.path.slice(0,+b.dataset.crumb+1));}
  if(b.id==='visual-reset'){
    filters={country:'',from:'',to:'',query:''};for(const id of ['visual-query','visual-country','visual-from','visual-to'])$('#'+id).value='';
    $('#visual-error').hidden=true;focusId='';selected=null;expanded.clear();limits.clear();render();
  }
});
document.addEventListener('toggle',event=>{if(event.target.dataset.group)groupOpen[event.target.dataset.group]=event.target.open;},true);
$('#visual-language').addEventListener('change',event=>{if(index)localize(event.target.value);});
$('#visual-form').addEventListener('submit',event=>{
  event.preventDefault();if(!index)return;
  const from=$('#visual-from'),to=$('#visual-to');
  const invalid=!from.checkValidity()||!to.checkValidity()||(from.value&&to.value&&+from.value>+to.value);
  $('#visual-error').hidden=!invalid;$('#visual-error').textContent=invalid?t('yearError'):'';
  if(invalid)return;
  filters={country:$('#visual-country').value,from:from.value,to:to.value,query:$('#visual-query').value.trim()};
  focusId='';selected=null;expanded.clear();limits.clear();render();
});
try{
  const load=async file=>{const r=await fetch(file);if(!r.ok)throw new Error('loadError');return r.json();};
  const [graph,data,...bundles]=await Promise.all([load('graph-index.json'),load('data.json'),...languages.map(l=>load(`locales/${l}.json`))]);
  base=data;index=createVisualIndex(graph,data);catalogs=Object.fromEntries(languages.map((l,i)=>[l,bundles[i]]));
  const params=new URLSearchParams(location.search);language=resolveLanguage(params.get('lang'));
  if(index.topics.includes(params.get('topic')))topic=params.get('topic');
  if(COUNTRIES.includes(params.get('country')))filters.country=params.get('country');
  for(const key of ['from','to'])if(/^\d{4}$/.test(params.get(key)||'')&&+params.get(key)>=1800&&+params.get(key)<=2100)filters[key]=params.get(key);
  if(filters.from&&filters.to&&+filters.from>+filters.to)filters.from=filters.to='';
  $('#visual-from').value=filters.from;$('#visual-to').value=filters.to;
  const initial=visualSelection(index,topic,filters).groups.person[0];if(initial)selected={id:initial,path:[initial]};
  localize(language);
}catch(error){
  $('#visual-error').hidden=false;$('#visual-error').textContent='자료를 불러오지 못했습니다. 새로고침해 주세요. · Không thể tải dữ liệu. Vui lòng tải lại trang. · Unable to load data. Please reload the page.';
  console.error('Visual search could not load',error);
}
