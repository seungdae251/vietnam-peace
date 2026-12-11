import {unitChronologies} from './unit-chronology.mjs';

export const SYMBOLS = {
  massacre: { glyph: '★', color: '#9a432f', kind: '민간인 학살' },
  war: { glyph: '◆', color: '#536b76', kind: '전쟁 배경' },
  memory: { glyph: '●', color: '#376a52', kind: '증언·기억' },
  justice: { glyph: '■', color: '#73528c', kind: '진상규명·소송' },
  politics: { glyph: '▲', color: '#a1762d', kind: '미국 정치·전쟁 정책' },
  protest: { glyph: '✚', color: '#287a73', kind: '미국 반전·시민운동' },
  press: { glyph: '▣', color: '#65519a', kind: '미국 언론·사법' },
};
export const COUNTRIES = ['VN','US','KR','FR','CH','KH','LA','JP'];
export const MIN_MAP_WIDTH = 0.008;
export const symbolOf = event => SYMBOLS[event.mapCategory] ? event.mapCategory : Object.keys(SYMBOLS).find(k => SYMBOLS[k].kind === event.kind);
export const defaultMapFilters = () => ({ symbols: Object.keys(SYMBOLS), countries: [...COUNTRIES], location:'all', disputed:false, year:'', unit:'' });
export function parseMapFilters(params) {
  const result=defaultMapFilters();
  for(const [key,allowed] of [['symbols',Object.keys(SYMBOLS)],['countries',COUNTRIES]]) {
    if(params.has(`map-${key}`))result[key]=[...new Set(params.get(`map-${key}`).split(',').filter(v=>allowed.includes(v)))];
  }
  if(['all','located','unlocated'].includes(params.get('map-location')))result.location=params.get('map-location');
  if (/^[0-9]{4}$/.test(params.get('map-year') || '')) result.year=params.get('map-year');
  if (unitChronologies.some(unit=>unit.id===params.get('map-unit'))) result.unit=params.get('map-unit');
  result.disputed=params.get('map-disputed')==='1';return result;
}
export function writeMapFilters(params,filters) {
  const defaults=defaultMapFilters();
  for(const key of ['symbols','countries'])if([...filters[key]].sort().join()!==[...defaults[key]].sort().join())params.set(`map-${key}`,filters[key].join(',')||'none');
  if(filters.location!=='all')params.set('map-location',filters.location);
  if(filters.disputed)params.set('map-disputed','1');
  if(filters.year)params.set('map-year',filters.year);
  if(filters.unit)params.set('map-unit',filters.unit);
  return params;
}
export function mapLocation(event,atlas) { return atlas.places.find(p=>p.id===atlas.events[event.id]?.placeId)||null; }
export function countryOf(event,atlas) {
  return mapLocation(event,atlas)?.country || event.country || ({'미국':'US','한국':'KR','프랑스':'FR','꽝남':'VN','꽝응아이':'VN','다낭':'VN','호찌민시':'VN','베트남 북부':'VN','베트남 전역':'VN'})[event.region] || null;
}
export function filterMapEvents(events,atlas,filters) {
  const unit=filters.unit && unitChronologies.find(entry=>entry.id===filters.unit);
  const unitEventIds=unit && new Set(unit.events.map(entry=>entry.eventId));
  return events.filter(e=>{
    const place=mapLocation(e,atlas);
    const country=countryOf(e,atlas);
    return filters.symbols.includes(symbolOf(e)) && (country ? filters.countries.includes(country) : COUNTRIES.every(c=>filters.countries.includes(c))) &&
      (filters.location==='all'||(filters.location==='located'?Boolean(place):!place))&&(!filters.disputed||e.dateDisputed) &&
      (!filters.year || (e.date.slice(0,4)<=filters.year && (e.endDate || e.date).slice(0,4)>=filters.year)) &&
      (!filters.unit || unitEventIds?.has(e.id));
  });
}
// Web Mercator in a 1000-unit world. Clamp poles, preserve true coordinates.
export function project({lat,lng}) {
  const phi=Math.max(-85,Math.min(85,lat))*Math.PI/180;
  return {x:(lng+180)/360*1000,y:(1-Math.log(Math.tan(Math.PI/4+phi/2))/Math.PI)/2*1000};
}
export function fitView(points,width=1000,height=560) {
  if(!points.length)return {x:0,y:160,w:1000,h:560};
  const xy=points.map(project),xs=xy.map(p=>p.x),ys=xy.map(p=>p.y);
  let w=Math.max(.24,(Math.max(...xs)-Math.min(...xs))*1.6),h=Math.max(.24,(Math.max(...ys)-Math.min(...ys))*1.6);
  w=Math.max(w,h*width/height);h=w*height/width;
  return {x:(Math.min(...xs)+Math.max(...xs)-w)/2,y:(Math.min(...ys)+Math.max(...ys)-h)/2,w,h};
}
export function zoomView(view,factor,anchor={x:.5,y:.5}) {
  const w=Math.max(MIN_MAP_WIDTH,Math.min(1000,view.w/factor)),h=w*view.h/view.w;
  const x=Math.max(0,Math.min(1,anchor.x)),y=Math.max(0,Math.min(1,anchor.y));
  return {x:view.x+(view.w-w)*x,y:view.y+(view.h-h)*y,w,h};
}
// Only visible tiles, no prefetch or persistent tile archive. Browser caching applies.
export function visibleTiles(view,width=1000) {
  if(![view.x,view.y,view.w,view.h,width].every(Number.isFinite)||view.w<=0||view.h<=0)return [];
  const z=Math.max(0,Math.min(18,Math.floor(Math.log2(Math.max(280,width)/256*1000/view.w))));
  const n=2**z,size=1000/n,tiles=[];
  const left=Math.max(0,Math.floor(view.x/size)),right=Math.min(n-1,Math.ceil((view.x+view.w)/size)-1);
  const top=Math.max(0,Math.floor(view.y/size)),bottom=Math.min(n-1,Math.ceil((view.y+view.h)/size)-1);
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)tiles.push({key:`${z}/${x}/${y}`,url:`https://tile.openstreetmap.org/${z}/${x}/${y}.png`,x:x*size,y:y*size,size});
  return tiles;
}
export function mapCoverage(events,atlas) {
  const cases=events.filter(e=>symbolOf(e)==='massacre');
  return {total:cases.length,mapped:cases.filter(e=>mapLocation(e,atlas)).length,
    places:new Set(cases.map(e=>mapLocation(e,atlas)?.id).filter(Boolean)).size};
}
export function exportMapLocations(events,atlas) {
  return events.map(e=>({eventId:e.id,setting:e.setting,settingLabel:e.settingLabel,location:mapLocation(e,atlas),evidence:atlas.events[e.id]||null}));
}
// Normalize pixel, line and page deltas; trackpad pinches arrive as ctrl+wheel.
export function wheelZoomFactor({deltaY,deltaMode=0,ctrlKey=false},pageHeight=560) {
  if(!Number.isFinite(deltaY))return 1;
  const pixels=deltaY*(deltaMode===1?16:deltaMode===2?pageHeight:1);
  return Math.exp(-Math.max(-1.2,Math.min(1.2,pixels*(ctrlKey ? 0.01 : 0.002))));
}
// Screen-space groups contain each record once; no coordinate jitter is applied.
export function clusterEvents(events,atlas,view,width=1000) {
  const groups=[];
  for(const event of [...events].sort((a,b)=>a.id.localeCompare(b.id))) {
    const place=mapLocation(event,atlas);if(!place)continue;
    const point=project(place),radius=38*view.w/width;
    let group=groups.find(g=>Math.hypot(g.x-point.x,g.y-point.y)<=radius);
    if(!group){group={x:point.x,y:point.y,events:[],places:[],symbols:[]};groups.push(group);}
    group.events.push(event);group.places.push(place);
    if(!group.symbols.includes(symbolOf(event)))group.symbols.push(symbolOf(event));
  }
  return groups;
}
