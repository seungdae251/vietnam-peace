const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mediaURL(value,{local=false}={}) {
  if(typeof value!=='string')return null;
  if(local&&/^\.?\/media\/[a-zA-Z0-9/_-]+\.(?:avif|webp|png|jpe?g|svg)$/.test(value))return value;
  try {const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
export function mediaPlan(item,language='ko') {
  const source=mediaURL(item?.sourceUrl),src=mediaURL(item?.src,{local:true});
  const text=value=>typeof value==='object'?value?.[language]:value;
  const alt=text(item?.alt),caption=text(item?.caption)||'',credit=text(item?.credit)||'';
  const original={source,caption,credit,type:'link'};
  if(item?.type!=='image'||!src||!source||item.rights!=='approved'||!alt||!credit)return original;
  const width=Number(item.width),height=Number(item.height);
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>30000||height>30000)return original;
  const variants=(item.variants||[]).filter(v=>Number.isInteger(v.width)&&v.width>0&&v.width<=width&&mediaURL(v.src,{local:true}))
    .sort((a,b)=>a.width-b.width);
  const seen=new Set();
  return {...original,type:'image',src,alt,width,height,variants:variants.filter(v=>{if(seen.has(v.width))return false;seen.add(v.width);return true;})};
}
export function renderMedia(item,language,t) {
  const plan=mediaPlan(item,language);
  const license=mediaURL(item?.licenseUrl);
  const licenseLink=license&&item.licenseName ? ` <a href="${esc(license)}" target="_blank" rel="noopener noreferrer">${esc(item.licenseName)}</a>` : '';
  const link=plan.source?`<a href="${esc(plan.source)}" target="_blank" rel="noopener noreferrer">${esc(t('mediaOpenOriginal'))} ↗</a>`:'';
  if(plan.type!=='image')return `<div class="media-link-only"><p>${esc(t('mediaLinkOnly'))}</p>${link}</div>`;
  const srcset=plan.variants.length?` srcset="${plan.variants.map(v=>`${esc(v.src)} ${v.width}w`).join(', ')}" sizes="(max-width: 600px) calc(100vw - 44px), (max-width: 960px) calc(100vw - 70px), 720px"`:'';
  return `<figure class="responsive-media"><div class="media-image-wrap" style="aspect-ratio:${plan.width}/${plan.height}"><img src="${esc(plan.src)}"${srcset} width="${plan.width}" height="${plan.height}" alt="${esc(plan.alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-responsive-media><p class="media-error" role="status" hidden>${esc(t('mediaLoadFailed'))}</p></div><figcaption>${esc(plan.caption)}<span class="media-credit">${esc(plan.credit)}${licenseLink}</span>${link}</figcaption></figure>`;
}
// Capture handles images inserted later by language changes, filters and dialogs.
export function installMediaFallback(root=document) {
  const failed=event=>{
    const img=event.target;
    if(!img.matches?.('img[data-responsive-media]'))return;
    img.hidden=true;
    const wrap=img.closest('.media-image-wrap');
    wrap?.classList.add('media-is-error');
    const note=wrap?.querySelector('.media-error');if(note)note.hidden=false;
  };
  root.addEventListener('error',failed,true);
  return ()=>root.removeEventListener('error',failed,true);
}
