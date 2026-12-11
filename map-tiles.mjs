import {visibleTiles} from './map-core.mjs';

// Direct browser images retain normal cache behavior. No proxy, bulk download,
// geolocation, API key or persisted tiles. Per-image referrer policy supplies
// only the page origin; the rest of the application's policy stays unchanged.
export function mountTiles(root,onFailure) {
  let disposed=false,failed=false;
  const images=new Map();
  return {
    update(view,width) {
      if(disposed||failed)return;
      const tiles=visibleTiles(view,width),keep=new Set(tiles.map(t=>t.key));
      for(const [key,img] of images)if(!keep.has(key)){img.onerror=null;img.remove();images.delete(key);}
      for(const tile of tiles){
        let img=images.get(tile.key);
        if(!img){
          img=document.createElement('img');img.alt='';img.draggable=false;
          img.referrerPolicy='strict-origin-when-cross-origin';img.decoding='async';
          img.onerror=()=>{if(disposed||failed)return;failed=true;onFailure();};
          img.src=tile.url;images.set(tile.key,img);root.append(img);
        }
        Object.assign(img.style,{left:`${(tile.x-view.x)/view.w*100}%`,top:`${(tile.y-view.y)/view.h*100}%`,width:`${tile.size/view.w*100}%`,height:`${tile.size/view.h*100}%`});
      }
    },
    clear(){for(const img of images.values()){img.onerror=null;img.remove();}images.clear();failed=false;},
    destroy(){disposed=true;for(const img of images.values()){img.onerror=null;img.remove();}images.clear();},
  };
}
