import { settingTag } from './setting-tag.mjs';
import { chronologicalEvents, mountMapChronology, visibleUnitTransfers } from './map-chronology.mjs';
import { unitChronologies } from './unit-chronology.mjs';
import { SYMBOLS, COUNTRIES, symbolOf, mapLocation, filterMapEvents, project, fitView, zoomView, wheelZoomFactor, clusterEvents, defaultMapFilters, mapCoverage } from './map-core.mjs';
import {mountTiles} from './map-tiles.mjs';
import {archiveViewport, geographicCamera, googlePinLink} from './map-camera.mjs';
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?esc(url.href):'#';}catch{return '#';}};
let googlePromise, googleAuthFailed=false;
function loadGoogle(key,language) {
  if(googleAuthFailed)return Promise.reject(new Error('google'));
  if(googlePromise)return googlePromise;
  googlePromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');let timer;
    const fail=()=>{
      if(googleAuthFailed)return;
      googleAuthFailed=true;
      clearTimeout(timer);
      script.remove();
      delete window.__peaceMapReady;
      delete window.gm_authFailure;
      window.dispatchEvent(new Event('peace-map-auth-failure'));
      reject(new Error('google'));
    };
    window.__peaceMapReady=()=>{clearTimeout(timer);delete window.__peaceMapReady;resolve(window.google);};
    window.gm_authFailure=fail;
    script.onerror=fail;script.async=true;script.referrerPolicy='origin';
    script.src=`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&libraries=marker&callback=__peaceMapReady&language=${language}`;
    timer=setTimeout(fail,20000);document.head.append(script);
  });
  return googlePromise;
}
const glyphs = group => group.symbols.map(key=>`<span style="color:${SYMBOLS[key].color}">${SYMBOLS[key].glyph}</span>`).join('');

function landPath(feature) {
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const rings = polygons.flatMap(polygon => polygon.map(ring => ring.map(([lng, lat], i) => {
    const point = project({lng, lat});
    return `${i ? 'L' : 'M'}${point.x.toFixed(3)},${point.y.toFixed(3)}`;
  }).join('') + 'Z'));
  return `<path class="atlas-land ${feature.properties.code === 'VNM' ? 'atlas-vietnam' : ''}" d="${rings.join('')}"/>`;
}

// A local locator shows the region around the representative point even when offline.
export function locationInset(place, world) {
  const center = project(place);
  const width = 48, height = 25;
  const outlines = world.features.filter(({bbox}) => {
    const nw = project({lng:bbox[0], lat:bbox[3]}), se = project({lng:bbox[2], lat:bbox[1]});
    return nw.x <= center.x + width / 2 && se.x >= center.x - width / 2 &&
      nw.y <= center.y + height / 2 && se.y >= center.y - height / 2;
  }).map(landPath).join('');
  return `<svg class="location-inset" aria-hidden="true" viewBox="${center.x-width/2} ${center.y-height/2} ${width} ${height}">${outlines}<circle cx="${center.x}" cy="${center.y}" r="0.85"/></svg>`;
}

export function mountAtlas({root,events,sources=[],people=[],atlas,world,filters,language,t,term,date,selected,onSelect,onRecord,onFilters,view,onView,basemap='street',onBasemap=()=>{},popupIds=[],onPopupChange=()=>{}}) {
  let disposed=false,viewport=view,groups=[],googleMap=null,googleMarkers=[],googleListener,resizeObserver;
  let googleTransfers=[];
  let activeEvents=[],drag=null,touchPanEnabled=false,paintFrame=0;
  let tilesFailed=false, connectionAttempt=0;
  let cancelPreparation, capabilityListener;
  let localBasemap = basemap === 'outline' ? 'outline' : 'street';
  const showsGoogle=()=>basemap==='google'||basemap==='compare';
  const visibleBasemap=()=>showsGoogle() && !googleMap ? localBasemap : basemap;
  const shown=filterMapEvents(events,atlas,filters),located=shown.filter(e=>mapLocation(e,atlas)),unlocated=shown.filter(e=>!mapLocation(e,atlas));
  const massacres=located.filter(e=>symbolOf(e)==='massacre');
  const following = Boolean(filters.year || filters.unit);
  const steps = following ? chronologicalEvents(shown) : [];
  const stepIndex = new Map(steps.map((event,index)=>[event.id,index+1]));
  const transfers = visibleUnitTransfers(unitChronologies.find(unit => unit.id === filters.unit),steps)
    .filter(transfer => mapLocation(transfer.from,atlas) && mapLocation(transfer.to,atlas));
  const activeStep = group => following && group.events.find(event => event.id === activeEvents[0]?.id);
  const markerStep = group => {
    if (!following) return '';
    const item = activeStep(group);
    return '#' + (item ? stepIndex.get(item.id) : Math.min(...group.events.map(event=>stepIndex.get(event.id))));
  };
  function markerLabel(group) {
    const place=group.places[0];
    const onePlace=group.places.every(p=>p.id===place.id);
    const event=activeStep(group) || (group.events.length===1 && group.events[0]);
    const count=t('mapGroupLabel',{count:group.events.length,types:group.symbols.map(k=>term(SYMBOLS[k].kind)).join(', ')});
    return [markerStep(group),event?.title,onePlace && place.label[language],count].filter(Boolean).join(' · ');
  }
  const transferLines = transfers.map(transfer => {
    const from = project(mapLocation(transfer.from,atlas)), to = project(mapLocation(transfer.to,atlas));
    const segment = `x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}" vector-effect="non-scaling-stroke"`;
    return `<g class="atlas-transfer-line" aria-hidden="true"><line class="transfer-halo" ${segment}/><line ${segment}/></g>`;
  }).join('');
  viewport ||= fitView((following || !massacres.length ? located : massacres).map(e=>mapLocation(e,atlas)));
  const coverage=mapCoverage(shown,atlas),regions=[...new Set(massacres.map(e=>e.region))];
  const u=key=>esc(t(key));
  const count=key=>events.filter(e=>symbolOf(e)===key).length;
  const coordinateCaption=p=>`${p.label[language]} · ${t(`mapPrecision_${p.precision}`)}`;
  const scopeLabels = { nationwide: 'mapNationwide', regional: 'mapRegional' };
  const unlocatedCaption = event => u(scopeLabels[event.spatialScope] || 'mapNoSinglePoint');
  root.innerHTML=`<section class="atlas-filters"><fieldset><legend>${u('mapSymbols')}</legend><div class="atlas-legend">${Object.entries(SYMBOLS).map(([key,s])=>`<label><input type="checkbox" data-map-symbol="${key}" ${filters.symbols.includes(key)?'checked':''}><span class="atlas-glyph" style="color:${s.color}" aria-hidden="true">${s.glyph}</span><span>${esc(term(s.kind))} <small>${count(key)}</small></span></label>`).join('')}</div></fieldset><fieldset><legend>${u('mapCountries')}</legend><div class="atlas-countries">${COUNTRIES.map(country=>`<label><input type="checkbox" data-map-country="${country}" ${filters.countries.includes(country)?'checked':''}>${u(`mapCountry${country}`)}</label>`).join('')}</div></fieldset><div class="atlas-selects"><label>${u('mapLocationFilter')}<select id="atlas-location">${['all','located','unlocated'].map(k=>`<option value="${k}" ${filters.location===k?'selected':''}>${u(`mapLocation_${k}`)}</option>`).join('')}</select></label><label class="atlas-check"><input type="checkbox" id="atlas-disputed" ${filters.disputed?'checked':''}>${u('mapDisputedOnly')}</label><button type="button" class="text-button" data-atlas-action="reset">${u('mapResetFilters')}</button></div><p class="atlas-filter-note">${u('mapFilterLogic')}</p></section>
  <p class="atlas-status" role="status">${esc(t('mapSummary',{count:shown.length,points:new Set(located.map(e=>mapLocation(e,atlas).id)).size,missing:unlocated.length}))}</p>
  <div class="atlas-toolbar"><div><button class="outline-button" data-atlas-action="out" aria-label="${u('mapZoomOut')}">−</button><button class="outline-button" data-atlas-action="in" aria-label="${u('mapZoomIn')}">+</button><button class="outline-button" data-atlas-action="fit">${u('mapFitAll')}</button><button class="outline-button" data-atlas-action="vietnam">${u('mapVietnam')}</button><button class="outline-button" data-atlas-action="usa">${u('mapUSA')}</button><button class="outline-button atlas-touch-toggle" data-atlas-action="touch" aria-pressed="false">${u('mapTouchEnable')}</button></div><span id="atlas-mode-label">${u('mapLocalMode')}</span></div>
  <div class="atlas-map-stage" id="atlas-stage" tabindex="-1" role="region" aria-label="${u('mapOverviewLabel')}">
    <div class="atlas-map-panes">
      <section id="atlas-local-pane" class="atlas-provider-pane"><h3 class="atlas-pane-title"></h3>
        <div class="atlas-canvas" id="atlas-canvas"><svg id="atlas-svg" viewBox="0 0 1000 560" role="group" aria-label="${u('mapOverviewLabel')}" tabindex="0"></svg></div>
      </section>
      <section id="atlas-google-pane" class="atlas-provider-pane" hidden><h3 class="atlas-pane-title">Google Maps</h3>
        <div class="atlas-provider-google">
          <div id="atlas-google" aria-label="${u('mapGoogleMode')}"></div>
        </div>
      </section>
    </div><section id="atlas-popup" class="atlas-popup" hidden tabindex="-1" aria-labelledby="atlas-popup-title"><header><h3 id="atlas-popup-title"></h3><button type="button" data-atlas-action="close-popup" aria-label="${u('mapClosePopup')}">×</button></header><div id="atlas-popup-body" class="atlas-popup-body"></div></section>
  </div>
  <a class="atlas-google-external" data-google-pin hidden target="_blank" rel="noopener noreferrer"></a>
  <p class="atlas-caption">${u('mapAccuracyNotice')}</p><p class="atlas-credit"><a href="${esc(atlas.meta.basemapSource)}" target="_blank" rel="noopener noreferrer">Natural Earth</a> · <a href="${esc(atlas.meta.coordinateLicense)}" target="_blank" rel="noopener noreferrer">GeoNames (CC BY)</a> · ${u('mapBasemapNote')}</p>
  <p class="atlas-help">${u('mapControlsHelp')}</p><div id="atlas-picked" aria-live="polite"></div>
  <details class="atlas-records" open><summary>${u('mapRecordList')}</summary><div class="atlas-event-list">${shown.map(e=>`<button class="map-item" data-atlas-record="${esc(e.id)}" aria-pressed="${e.id===selected}"><span style="color:${SYMBOLS[symbolOf(e)].color}" aria-hidden="true">${SYMBOLS[symbolOf(e)].glyph}</span> ${settingTag(e)}<small>${esc(date(e))} · ${esc(term(e.region))}</small>${esc(e.title)}<small>${mapLocation(e,atlas)?esc(coordinateCaption(mapLocation(e,atlas))):unlocatedCaption(e)}</small></button>`).join('')||`<p>${u('mapNoMatches')}</p>`}</div></details>
`;
  if(events.some(e=>symbolOf(e)==='massacre')) root.querySelector('.atlas-filters').insertAdjacentHTML('beforebegin',`<section class="atlas-regions"><div><p class="eyebrow">${u('mapMassacreHeading')}</p><p>${esc(t('mapMassacreCoverage',coverage))}</p></div><button class="outline-button" data-atlas-action="massacres">${u('mapMassacresOnly')}</button><nav aria-label="${u('mapRegionJump')}"><button data-atlas-action="massacre-fit">${u('mapMassacreFit')}</button>${regions.map(region=>`<button data-atlas-region="${esc(region)}">${esc(t('mapRegionCount',{region:term(region),count:massacres.filter(e=>e.region===region).length}))}</button>`).join('')}</nav></section>`);
  const providerLabels={street:'mapStreetMode',google:'mapGoogleMode',compare:'mapProviderCompare',outline:'mapLocalMode'};
  root.querySelector('.atlas-toolbar').insertAdjacentHTML('beforeend',`<label class="atlas-basemap">${u('mapBasemap')}<select id="atlas-basemap">${Object.entries(providerLabels).filter(([value])=>value==='street'||value==='outline').map(([value,key])=>`<option value="${value}">${u(key)}</option>`).join('')}</select></label>`);
  root.querySelector('#atlas-canvas').insertAdjacentHTML('afterbegin','<div class="atlas-tiles" id="atlas-tiles" aria-hidden="true"></div>');
  root.querySelector('#atlas-canvas').insertAdjacentHTML('beforeend','<a class="atlas-osm-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>');
  root.querySelector('.atlas-help').insertAdjacentHTML('beforebegin',`<p class="atlas-help" id="atlas-tile-status" role="status">${u('mapTilesNotice')}</p>`);
  const filterPanel=root.querySelector('.atlas-filters');
  filterPanel.outerHTML=`<details class="atlas-filter-disclosure"><summary>${u('filterTitle')}</summary>${filterPanel.outerHTML}</details>`;
  const svg=root.querySelector('#atlas-svg'),canvas=root.querySelector('#atlas-canvas'),googleRoot=root.querySelector('#atlas-google'),popup=root.querySelector('#atlas-popup'),tileRoot=root.querySelector('#atlas-tiles');
  const stage=root.querySelector('#atlas-stage'),localPane=root.querySelector('#atlas-local-pane'),googlePane=root.querySelector('#atlas-google-pane');
  const providerSelect=root.querySelector('#atlas-basemap');
  const pinLink=root.querySelector('[data-google-pin]');
  const tiles=mountTiles(tileRoot,()=>{
    if(disposed)return;
    tilesFailed=true;
    localBasemap='outline';
    if(basemap==='street'){basemap='outline';onBasemap(basemap);}
    showPanels();
    root.querySelector('#atlas-tile-status').textContent=t('mapTilesFailed');
    paint();
  });
  function hostPopup(inGoogle){
    const host=inGoogle?googlePane.querySelector('.atlas-provider-google'):canvas;
    if(popup.parentElement!==host)host.append(popup);
  }
  function showPanels(){
    const provider=visibleBasemap();
    localPane.hidden=provider==='google';
    googlePane.hidden=provider!=='google' && provider!=='compare' && !googlePane.classList.contains('is-preparing');
    stage.classList.toggle('is-compare',provider==='compare');
    hostPopup(localPane.hidden||(provider==='compare'&&googlePane.contains(popup)));
    for(const value of ['google','compare']){
      const entry=providerSelect.querySelector(`option[value="${value}"]`);
      if(googleMap && !entry)providerSelect.add(new Option(t(providerLabels[value]),value));
      else if(!googleMap)entry?.remove();
    }
    providerSelect.value=provider;
    root.querySelector('#atlas-tile-status').hidden=localPane.hidden;
    root.querySelector('#atlas-mode-label').textContent=t(providerLabels[provider]);
  }
  showPanels();
  const coarse=matchMedia('(any-pointer:coarse)');
  const applyTouchMode=()=>{svg.style.touchAction=touchPanEnabled?'none':'pan-y';googleMap?.setOptions({gestureHandling:coarse.matches&&!touchPanEnabled?'cooperative':'greedy'});};
  applyTouchMode();coarse.addEventListener('change',applyTouchMode);
  const screenWidth=()=>Math.max(1,canvas.clientWidth||googlePane.clientWidth||stage.clientWidth||1000);
  const screenHeight=()=>canvas.clientHeight||googlePane.querySelector('.atlas-provider-google').clientHeight||screenWidth()*.56;
  const pointPaths=world.features.map(landPath).join('');
  const grid=Array.from({length:19},(_,i)=>{const x=i*1000/18;return `<path d="M${x},0V1000"/>`;}).join('')+Array.from({length:7},(_,i)=>{const y=project({lat:i*20-60,lng:0}).y;return `<path d="M0,${y}H1000"/>`;}).join('');
  function paint(syncGoogle=true) {
    if(disposed)return;
    const ratio=screenHeight()/screenWidth();
    if(Math.abs(viewport.h/viewport.w-ratio)>.001){const h=viewport.w*ratio;viewport={...viewport,y:viewport.y+(viewport.h-h)/2,h};}
    svg.setAttribute('viewBox',`0 0 1000 ${1000*ratio}`);
    const focused=document.activeElement?.closest('[data-group]')?.dataset.groupFirst;
    groups=clusterEvents(located,atlas,viewport,screenWidth());
    const scale=1000/viewport.w,offsetX=-viewport.x*scale,offsetY=-viewport.y*scale;
    const labels=[];
    const markers=groups.map((group,i)=>{
      const x=(group.x-viewport.x)*scale,y=(group.y-viewport.y)*scale;
      if(x< -120||x>1120||y< -120||y>1000*ratio+120)return '';
      const unit=1000/screenWidth(),size=Math.max(following?33:group.events.length>1?30:23,group.symbols.length*13)*unit;
      const text=following ? `${group.symbols.length===1?SYMBOLS[group.symbols[0]].glyph+' ':''}${markerStep(group)}` : group.symbols.map(k=>SYMBOLS[k].glyph).join('');
      const label=markerLabel(group);
      const active=group.events.some(e=>activeEvents.some(item=>item.id===e.id));
      const place=group.places[0],unitLabel=1000/screenWidth();
      if(viewport.w<32&&group.places.every(p=>p.id===place.id)&&!labels.some(p=>Math.abs(p.x-x)<210*unitLabel&&Math.abs(p.y-y)<55*unitLabel))labels.push({x,y,text:place.label[language]});
      return `<g class="atlas-marker ${active?'is-selected':''}" transform="translate(${x},${y})" tabindex="0" role="button" aria-label="${esc(label)}" aria-expanded="${active && !popup.hidden}" aria-controls="atlas-popup" data-group="${i}" data-group-first="${esc(group.events[0].id)}"><title>${esc(group.events.map(e=>e.title).join(' / '))}</title><rect x="-${size}" y="${-21*unit}" width="${size*2}" height="${42*unit}" rx="${17*unit}"/><text class="atlas-symbol-text" y="${group.events.length>1?0:7*unit}" style="font-size:${(following?14:18)*unit}px" text-anchor="middle" fill="${group.symbols.length===1?SYMBOLS[group.symbols[0]].color:'#244b40'}">${text}</text>${group.events.length>1?`<text class="atlas-count-text" y="${14*unit}" style="font-size:${11*unit}px" text-anchor="middle">${group.events.length}</text>`:''}</g>`;
    }).join('');
    const street=!tilesFailed&&['street','compare'].includes(visibleBasemap());
    tileRoot.hidden=!street;root.querySelector('.atlas-osm-credit').hidden=!street;
    if(street)tiles.update(viewport,screenWidth());else tiles.clear();
    svg.innerHTML=`${street?'':`<rect width="1000" height="${1000*ratio}" fill="#e8eff0"/><g transform="translate(${offsetX},${offsetY}) scale(${scale})"><g class="atlas-grid">${grid}</g>${pointPaths}</g>`}${transferLines ? `<g transform="translate(${offsetX},${offsetY}) scale(${scale})">${transferLines}</g>` : ''}${markers}${labels.map(p=>`<text class="atlas-place-label" x="${p.x}" y="${p.y+39*1000/screenWidth()}" style="font-size:${11*1000/screenWidth()}px" text-anchor="middle">${esc(p.text)}</text>`).join('')}`;
    localPane.querySelector('.atlas-pane-title').textContent=t(street?'mapStreetMode':'mapLocalMode');
    const camera=geographicCamera(viewport,screenWidth());
    const singlePlace=activeEvents.length && mapLocation(activeEvents[0],atlas);
    const samePlace=singlePlace && activeEvents.every(event=>mapLocation(event,atlas)?.id===singlePlace.id);
    pinLink.hidden=!samePlace;
    if(samePlace){
      pinLink.href=googlePinLink(singlePlace);
      pinLink.textContent=t('mapGooglePin',{place:singlePlace.label[language]})+' ↗';
    } else pinLink.removeAttribute('href');
    if(syncGoogle&&showsGoogle()&&googleMap)googleMap.moveCamera(camera);
    if(focused)[...svg.querySelectorAll('[data-group-first]')].find(el=>el.dataset.groupFirst===focused)?.focus({preventScroll:true});
    onView({...viewport});
  }
  function highlight(picked) {
    activeEvents=picked;
    updateStep(picked[0].id);
    onSelect(picked[0].id);
    root.querySelectorAll('[data-atlas-record]').forEach(b=>b.setAttribute('aria-pressed',String(picked.some(e=>e.id===b.dataset.atlasRecord))));
    paint(false);
    googlePaint();
  }
  function pick(picked,{focus=true}={}) {
    picked=picked.filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));if(!picked.length)return;
    onPopupChange(picked.map(e=>e.id));
    root.querySelector('#atlas-popup-title').textContent=t('mapGroupTitle',{count:picked.length});
    root.querySelector('#atlas-popup-body').innerHTML=`${picked.map(e=>{
      const place=mapLocation(e,atlas);
      const evidence=[...new Map(e.sourceIds.map(id=>sources.find(s=>s.id===id)).filter(Boolean).map(s=>[s.url,s])).values()];
      const persons=e.people.map(id=>people.find(p=>p.id===id)).filter(Boolean);
      return `<article data-popup-record="${esc(e.id)}"><span class="atlas-glyph" style="color:${SYMBOLS[symbolOf(e)].color}">${SYMBOLS[symbolOf(e)].glyph}</span>${settingTag(e)}<h4>${esc(e.title)}</h4><p>${esc(date(e))} · ${esc(term(e.region))}</p><p>${esc(e.summary)}</p>${persons.length?`<div class="atlas-popup-people">${persons.map(p=>`<button class="person-pill" data-person="${esc(p.id)}">${esc(p.displayName||p.name)}</button>`).join('')}</div>`:''}<p class="atlas-popup-review">${esc(term(e.review))}${e.dateDisputed?` · ${u('dateDisputed')}`:''}</p>${place?`<p class="atlas-location-note">${esc(coordinateCaption(place))} <a href="${safeURL(place.sourceUrl)}" target="_blank" rel="noopener noreferrer">${u('mapCoordinateSource')} ↗</a></p>`:`<p>${unlocatedCaption(e)}</p>`}<details><summary>${u('mapPopupEvidence')}</summary><p>${esc(e.note)}</p><p>${esc(e.locationNote)}</p>${evidence.map(s=>`<a class="atlas-popup-source" href="${safeURL(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗<small>${esc(s.publisher)} · ${esc(s.access)}</small>${s.originalTitle&&s.originalTitle!==s.title?`<small>${u('originalTitle')}: ${esc(s.originalTitle)}</small>`:''}</a>`).join('')}</details><button class="outline-button" data-atlas-detail="${esc(e.id)}">${u('detailsAction')}</button>${place?` <a href="${esc(googlePinLink(place))}" target="_blank" rel="noopener noreferrer">${esc(t('mapGooglePin',{place:place.label[language]}))}</a>`:''}</article>`;
    }).join('')}${picked.length>1?`<button class="outline-button" data-atlas-action="group-fit">${u('mapExpandGroup')}</button>`:''}`;
    for(const e of picked){
      const place=mapLocation(e,atlas),article=root.querySelector(`[data-popup-record="${e.id}"]`);
      if(!place)continue;
      article.querySelector('.atlas-location-note').insertAdjacentHTML('afterend',`<p class="atlas-location-note">${u('mapCoordinates')}: ${place.lat.toFixed(4)}, ${place.lng.toFixed(4)}<br>${u(place.sourceReviewScope==='indexed-entry'?'mapIndexedCoordinate':'mapReadCoordinate')}</p><details class="atlas-spatial-evidence"><summary>${u('mapLocationEvidence')}</summary><p>${esc(e.locationNote)}</p>${(atlas.events[e.id]?.placeEvidenceSourceIds||e.sourceIds).map(id=>sources.find(s=>s.id===id)).filter(Boolean).map(s=>`<a class="atlas-popup-source" href="${safeURL(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗</a>`).join('')}${(atlas.events[e.id]?.additionalEvidence||[]).map(s=>`<a class="atlas-popup-source" href="${safeURL(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.originalTitle)} ↗<small>${esc(s.note[language])}</small></a>`).join('')}</details>`);
    }
    popup.hidden=false;
    root.querySelector('#atlas-picked').textContent=t('mapPopupOpened',{count:picked.length});
    highlight(picked);
    if(focus)popup.focus({preventScroll:true});
  }
  function closePopup() {
    const returnId=activeEvents[0]?.id;
    activeEvents=following ? activeEvents.slice(0,1) : [];
    popup.hidden=true;onPopupChange([]);
    root.querySelector('#atlas-picked').textContent='';
    root.querySelectorAll('[data-atlas-record]').forEach(b=>b.setAttribute('aria-pressed',String(following && b.dataset.atlasRecord===returnId)));
    paint(false);
    googlePaint();
    if(localPane.hidden)providerSelect.focus({preventScroll:true});
    else {
      const index=groups.findIndex(group=>group.events.some(e=>e.id===returnId));
      (svg.querySelector(`[data-group="${index}"]`)||svg).focus({preventScroll:true});
    }
  }
  function googlePaint(prepare=false) {
    if(!googleMap||disposed||(!prepare&&!showsGoogle()))return;
    for(const marker of googleMarkers)marker.map=null;
    const grouped=clusterEvents(located,atlas,viewport,screenWidth());
    googleMarkers=grouped.map(group=>{
      const content=document.createElement('div');content.className='atlas-google-marker';
      content.classList.toggle('is-selected',group.events.some(event=>activeEvents.some(active=>active.id===event.id)));
      content.innerHTML=`${glyphs(group)}${following ? `<strong>${markerStep(group)}</strong>` : ''}${group.events.length>1?`<b>${group.events.length}</b>`:''}`;
      const marker=new google.maps.marker.AdvancedMarkerElement({map:googleMap,position:{lat:group.places[0].lat,lng:group.places[0].lng},anchorTop:'-50%',title:markerLabel(group),gmpClickable:true});
      marker.append(content);
      marker.addEventListener('gmp-click',()=>{hostPopup(true);pick(group.events);});return marker;
    });
  }
  function readGoogleCamera(){
    if(disposed||!googleMap||!showsGoogle())return;
    const center=googleMap.getCenter()?.toJSON(),zoom=googleMap.getZoom();
    if(!center||!Number.isFinite(zoom))return;
    viewport=archiveViewport({center,zoom},screenWidth(),screenHeight());
    paint(false);
    googlePaint();
  }
  const changeView=points=>{
    if(points.length){
      viewport=fitView(points,screenWidth(),screenHeight());
      paint();
    }
  };
  function clearGoogle(){
    cancelPreparation?.();
    capabilityListener?.remove();
    googleListener?.remove();
    googleMarkers.forEach(marker=>{marker.map=null;});
    googleMarkers=[];
    for(const line of googleTransfers)line.setMap(null);
    googleTransfers=[];
    googleMap=null;
    googleRoot.replaceChildren();
    googlePane.classList.remove('is-preparing');
  }
  // Google determines marker support asynchronously from the map ID.
  // Keep the archive map interactive while the SDK checks its own sized canvas.
  function waitForMarkers(map) {
    if(map.getMapCapabilities().isAdvancedMarkersAvailable)return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const finish=available=>{
        clearTimeout(timer);
        changed.remove();
        loaded.remove();
        cancelPreparation=null;
        if(available)resolve();else reject(new Error('markers'));
      };
      const changed=map.addListener('mapcapabilities_changed',()=>{
        const supported=map.getMapCapabilities().isAdvancedMarkersAvailable;
        if(typeof supported==='boolean')finish(supported);
      });
      const loaded=map.addListener('tilesloaded',()=>finish(map.getMapCapabilities().isAdvancedMarkersAvailable));
      const timer=setTimeout(()=>finish(false),15000);
      cancelPreparation=()=>finish(false);
    });
  }
  async function prepareGoogle(key){
    const attempt=++connectionAttempt;
    try{
      await loadGoogle(key,language);
      if(disposed||attempt!==connectionAttempt)return;
      if(typeof window.google?.maps?.marker?.AdvancedMarkerElement!=='function')return;
      const camera=geographicCamera(viewport,screenWidth());
      googlePane.hidden=false;
      googlePane.classList.add('is-preparing');
      const candidate=new google.maps.Map(googleRoot,{
        ...camera, mapId:'DEMO_MAP_ID', isFractionalZoomEnabled:true,
        mapTypeControl:false, streetViewControl:false, rotateControl:false,
        tilt:0, heading:0, tiltInteractionEnabled:false, headingInteractionEnabled:false,
        gestureHandling:coarse.matches&&!touchPanEnabled?'cooperative':'greedy',
      });
      await waitForMarkers(candidate);
      if(disposed||attempt!==connectionAttempt)return;
      googleMap=candidate;
      const currentCamera=geographicCamera(viewport,screenWidth());
      googleTransfers=transfers.map(transfer=>new google.maps.Polyline({
        map:googleMap, clickable:false, strokeOpacity:0,
        path:[transfer.from,transfer.to].map(event=>{
          const {lat,lng}=mapLocation(event,atlas);
          return {lat,lng};
        }),
        icons:[{icon:{path:'M 0,-1 0,1',strokeColor:'#913f25',strokeWeight:3,strokeOpacity:1,scale:2},offset:'0',repeat:'12px'}],
      }));
      googlePaint(true);
      googlePane.classList.remove('is-preparing');
      showPanels();
      viewport=archiveViewport(currentCamera,screenWidth(),screenHeight());
      googleListener=googleMap.addListener('idle',readGoogleCamera);
      capabilityListener=googleMap.addListener('mapcapabilities_changed',()=>{
        if(!googleMap.getMapCapabilities().isAdvancedMarkersAvailable)authFailed();
      });
      paint();
    }catch{
      if(disposed||attempt!==connectionAttempt)return;
      authFailed();
    }
  }
  function changeProvider(next){
    const camera=geographicCamera(viewport,screenWidth());
    if(next==='street'||next==='outline')localBasemap=next;
    basemap=next;tilesFailed=false;
    tiles.clear();
    root.querySelector('#atlas-tile-status').textContent=t('mapTilesNotice');
    showPanels();
    viewport=archiveViewport(camera,screenWidth(),screenHeight());
    paint();
    googlePaint();
    onBasemap(next);
  }
  const click=e=>{
    const region=e.target.closest('[data-atlas-region]');if(region){changeView(massacres.filter(item=>item.region===region.dataset.atlasRegion).map(item=>mapLocation(item,atlas)));return;}
    const group=e.target.closest('[data-group]');if(group){hostPopup(false);pick(groups[Number(group.dataset.group)].events);return;}
    const record=e.target.closest('[data-atlas-record]');if(record){focusRecord(record.dataset.atlasRecord);return;}
    const detail=e.target.closest('[data-atlas-detail]');if(detail){onRecord(detail.dataset.atlasDetail);return;}
    const action=e.target.closest('[data-atlas-action]')?.dataset.atlasAction;if(!action)return;
    if(action==='close-popup'){closePopup();return;}
    if(action==='reset'){onFilters(defaultMapFilters());return;}
    if(action==='massacres'){onView(null);onFilters({...filters,symbols:['massacre'],countries:['VN']});return;}
    if(action==='massacre-fit')changeView(massacres.map(e=>mapLocation(e,atlas)));
    if(action==='touch'){touchPanEnabled=!touchPanEnabled;applyTouchMode();const b=root.querySelector('[data-atlas-action="touch"]');b.setAttribute('aria-pressed',String(touchPanEnabled));b.textContent=t(touchPanEnabled?'mapTouchDisable':'mapTouchEnable');}
    if(action==='in'||action==='out'){viewport=zoomView(viewport,action==='in'?1.7:1/1.7);paint();}
    if(action==='fit')changeView(located.map(e=>mapLocation(e,atlas)));
    if(action==='vietnam'||action==='usa')changeView(located.map(e=>mapLocation(e,atlas)).filter(p=>p.country===(action==='usa'?'US':'VN')));
    if(action==='group-fit')changeView(activeEvents.map(e=>mapLocation(e,atlas)).filter(Boolean));

  };
  function focusRecord(id) {
    const item = shown.find(e=>e.id===id);
    if (!item) return;
    const place = mapLocation(item,atlas);
    hostPopup(localPane.hidden);
    if (place) changeView([place]);
    pick([item]);
    stage.scrollIntoView({behavior:'smooth',block:'center'});
  }
  const change=e=>{
    if(e.target.id==='atlas-chrono-year')onFilters({...filters,year:e.target.value});
    if(e.target.id==='atlas-chrono-unit')onFilters({...filters,unit:e.target.value});
    if(e.target.id==='atlas-basemap')changeProvider(e.target.value);
    if(e.target.hasAttribute('data-map-symbol')){const next={...filters,symbols:[...root.querySelectorAll('[data-map-symbol]:checked')].map(el=>el.dataset.mapSymbol)};onFilters(next);}
    if(e.target.hasAttribute('data-map-country'))onFilters({...filters,countries:[...root.querySelectorAll('[data-map-country]:checked')].map(el=>el.dataset.mapCountry)});
    if(e.target.id==='atlas-location')onFilters({...filters,location:e.target.value});
    if(e.target.id==='atlas-disputed')onFilters({...filters,disputed:e.target.checked});
  };
  const keyboard=e=>{
    if(e.key==='Escape'&&!popup.hidden){e.preventDefault();closePopup();return;}
    if(e.target.closest('[data-group]')&&['Enter',' '].includes(e.key)){e.preventDefault();click(e);return;}
    if(e.target!==svg)return;
    if(['+','=','-'].includes(e.key)){e.preventDefault();viewport=zoomView(viewport,e.key==='-'?1/1.7:1.7);paint();}
    const delta={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.15],ArrowDown:[0,.15]}[e.key];
    if(delta){e.preventDefault();viewport={...viewport,x:viewport.x+viewport.w*delta[0],y:viewport.y+viewport.h*delta[1]};paint();}
  };
  const down=e=>{if(e.target.closest('[data-group]')||(e.pointerType==='touch'&&(!touchPanEnabled||!e.isPrimary)))return;drag={x:e.clientX,y:e.clientY,view:{...viewport}};svg.setPointerCapture(e.pointerId);};
  const move=e=>{if(!drag)return;viewport={...drag.view,x:drag.view.x-(e.clientX-drag.x)/svg.getBoundingClientRect().width*drag.view.w,y:drag.view.y-(e.clientY-drag.y)/svg.getBoundingClientRect().height*drag.view.h};paint();};
  const up=()=>{drag=null;};
  const wheel=e=>{
    if(localPane.hidden||e.altKey||e.metaKey||!e.deltaY)return;
    const rect=svg.getBoundingClientRect();if(!rect.width||!rect.height)return;
    e.preventDefault();drag=null;
    viewport=zoomView(viewport,wheelZoomFactor(e,rect.height),{x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height});
    if(!paintFrame)paintFrame=requestAnimationFrame(()=>{paintFrame=0;paint();});
  };
  const authFailed=()=>{
    if(disposed)return;
    ++connectionAttempt;
    clearGoogle();
    showPanels();
    paint(false);
  };
  window.addEventListener('peace-map-auth-failure',authFailed);
  root.addEventListener('click',click);root.addEventListener('change',change);root.addEventListener('keydown',keyboard);
  svg.addEventListener('pointerdown',down);svg.addEventListener('pointermove',move);svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',up);
  svg.addEventListener('wheel',wheel,{passive:false});
  resizeObserver=new ResizeObserver(()=>paint());resizeObserver.observe(stage);
  const updateStep = mountMapChronology({root,events,steps,transfers,filters,sources,t,date,esc,safeURL,
    placeOf:e=>mapLocation(e,atlas),coordinateCaption,
    onStep:item=>{
      const place=mapLocation(item,atlas);
      changeView(place ? [place] : located.map(event=>mapLocation(event,atlas)));
      popup.hidden=true;
      onPopupChange([]);
      root.querySelector('#atlas-picked').textContent='';
      highlight([item]);
    },
    onFit:points=>{
      changeView(points);
      stage.focus({preventScroll:true});
      stage.scrollIntoView({block:'nearest'});
    },
  });
  paint();
  const restored=shown.filter(e=>popupIds.includes(e.id));
  if(restored.length)pick(restored,{focus:false});
  else {
    if(popupIds.length)onPopupChange([]);
    if(steps.length)highlight([steps.find(item=>item.id===selected) || steps[0]]);
  }
  const siteKey=document.querySelector('meta[name="google-maps-browser-key"]')?.content.trim();
  if(siteKey&&!googleAuthFailed)prepareGoogle(siteKey);
  return {shown,focusRecord,destroy(){disposed=true;tiles.destroy();cancelAnimationFrame(paintFrame);resizeObserver.disconnect();coarse.removeEventListener('change',applyTouchMode);window.removeEventListener('peace-map-auth-failure',authFailed);root.removeEventListener('click',click);root.removeEventListener('change',change);root.removeEventListener('keydown',keyboard);svg.removeEventListener('pointerdown',down);svg.removeEventListener('pointermove',move);svg.removeEventListener('pointerup',up);svg.removeEventListener('pointercancel',up);svg.removeEventListener('wheel',wheel);clearGoogle();}};
}
