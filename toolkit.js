'use strict';

(() => {
  let dataPromise;
  const mounted=new WeakSet();
  const mountPromises=new WeakMap();
  const texts=new Map();
  let toastTimer;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeUrl=value=>{try{const u=new URL(value,location.href);return ['http:','https:'].includes(u.protocol)?u.href:'';}catch{return '';}};
  const track=(name,details={})=>window.civicTrack?.(name,{page:'toolkit',...details});
  function link(url,label,cls='',item=''){
    const href=safeUrl(url);if(!href)return '';
    const external=new URL(href).origin!==location.origin;
    return `<a href="${esc(href)}"${cls?` class="${esc(cls)}"`:''}${external?' target="_blank" rel="noopener"':''} data-toolkit-track="source_click" data-item-id="${esc(item)}">${esc(label)}</a>`;
  }
  function section(id,number,title,intro,body){return `<section class="toolkit-section" id="${id}" aria-labelledby="${id}-title"><div class="section-heading"><span class="section-number" aria-hidden="true">${number}</span><div><h2 id="${id}-title">${esc(title)}</h2><p>${esc(intro)}</p></div></div>${body}</section>`;}
  function buttons(id,zh,en,printUrl){
    texts.set(id,{zh,en});
    return `<div class="slogan-actions"><button type="button" class="small-button" data-copy="${esc(id)}" data-language="zh">复制中文</button><button type="button" class="small-button" data-copy="${esc(id)}" data-language="en">Copy English</button><a class="small-button primary" href="${esc(safeUrl(printUrl))}" target="_blank" rel="noopener" data-print="${esc(id)}" aria-label="打印英文标语：${esc(en.replace(/\s+/g,' '))}">打印英文标语 ↗</a></div>`;
  }
  function credit(photo){return `<p class="photo-credit">摄影：${esc(photo.author||'Yang Li')} · ${link(photo.source_url,'Wikimedia Commons','','photo-source-'+photo.id)}<br>${link(photo.license_url,photo.license||'CC BY-SA 4.0','','photo-license-'+photo.id)}</p>`;}
  function photoImage(photo,priority=false){const src=safeUrl(photo.src);return src?`<img src="${esc(src)}" width="${Number(photo.width)||1500}" height="${Number(photo.height)||1000}" alt="${esc(photo.title_zh||photo.description_zh)}" ${priority?'fetchpriority="high"':'loading="lazy"'} decoding="async">`:'';}
  function render(data,content){
    const photos=Array.isArray(data.photos)?data.photos:[];
    const photoMap=new Map(photos.map(p=>[String(p.id),p]));
    const nyc=(data.nyc_slogans||[]).map((s,i)=>{
      const photo=photoMap.get(String(s.photo_id));
      return `<article class="evidence-card">${photo?`<a class="evidence-photo" href="${esc(safeUrl(photo.download_url||photo.src))}" target="_blank" rel="noopener" data-toolkit-track="source_click" data-item-id="nyc-photo-${esc(photo.id)}">${photoImage(photo,i<2)}</a>`:''}<div class="evidence-copy"><span class="evidence-label">纽约游行现场 · 12 月 5 日</span><h3 class="sign-text" lang="en">${esc(s.text)}</h3><p class="sign-translation">${esc(s.translation)}</p>${buttons('nyc-'+i,s.translation,s.text,s.print_url)}${photo?credit(photo):''}${s.source_url&&(!photo||s.source_url!==photo.source_url)?`<p class="photo-credit">${link(s.source_url,'查看现场来源 ↗','','nyc-source-'+i)}</p>`:''}</div></article>`;
    }).join('');
    const nycSection=section('nyc-signs','01','纽约现场用过的标语','12 月 5 日纽约游行的真实标牌与横幅。英文为现场原文，中文为译意。',`<div class="evidence-grid">${nyc}</div><p class="section-tail"><a href="#media-reference">查看游行现场照片、报道与视频 ↓</a></p>`);
    const poster=data.poster||{};
    const posterHtml=(poster.pdf||poster.png)?`<aside class="poster-resource-links"><strong>整合页二维码海报</strong>${link(poster.pdf,'A4 PDF ↗','','toolkit-poster-pdf')}${link(poster.png,'海报图片 ↗','','toolkit-poster-png')}</aside>`:'';
    const photoCards=photos.map(p=>`<article class="photo-card"><a href="${esc(safeUrl(p.download_url||p.src))}" target="_blank" rel="noopener" data-toolkit-track="source_click" data-item-id="photo-preview-${esc(p.id)}">${photoImage(p)}</a><div class="photo-card-body"><h3>${esc(p.title_zh)}</h3><p class="photo-dimensions">${Number(p.width)||''} × ${Number(p.height)||''} px</p><div class="photo-actions">${link(p.download_url||p.src,'下载高清照片 ↗','download-button','photo-download-'+p.id)}${link(p.source_url,'来源 ↗','','photo-source-'+p.id)}</div>${credit(p)}</div></article>`).join('');
    const materials=data.print_materials||{};
    const materialCard=p=>`<article class="photo-card material-card" data-material-id="${esc(p.id)}"><a class="material-preview" href="${esc(safeUrl(p.src))}" target="_blank" rel="noopener" data-toolkit-track="source_click" data-item-id="material-preview-${esc(p.id)}">${photoImage(p)}</a><div class="photo-card-body"><h4>${esc(p.title_zh)}</h4><p class="photo-dimensions">${Number(p.width)} × ${Number(p.height)} px${p.format_note?' · '+esc(p.format_note):''}</p><a class="download-button" href="${esc(safeUrl(p.src))}" download data-toolkit-track="source_click" data-item-id="material-download-${esc(p.id)}">下载原图 ↓</a>${p.source_url?`<p class="photo-credit">${link(p.source_url,p.source_label||'查看出处 ↗','','material-source-'+p.id)}</p>`:''}${p.alternate?`<p class="photo-credit"><a href="${esc(safeUrl(p.alternate.src))}" download data-toolkit-track="source_click" data-item-id="material-alternate-${esc(p.id)}">${esc(p.alternate.label)} ↓</a></p>`:''}${p.credit_text?`<p class="photo-credit">${esc(p.credit_text)}</p>`:''}</div></article>`;
    const photoGroups=`<section class="material-group"><h3>纪念与声援海报</h3><div class="photo-grid memorial-grid">${(materials.posters||[]).map(materialCard).join('')}</div></section><section class="material-group"><h3>受害者与袭击现场照片</h3><div class="photo-grid victim-photo-grid">${(materials.victim_photos||[]).map(materialCard).join('')}</div></section>`;
    const groups=(data.slogan_groups||[]).map((g,gi)=>`<section class="slogan-group" aria-labelledby="slogan-group-${gi}"><h4 id="slogan-group-${gi}">${esc(g.title)}</h4><div class="slogan-grid">${(g.pairs||[]).map((p,pi)=>`<article class="slogan-card"><p class="slogan-en" lang="en">${esc(p.en)}</p><p class="slogan-zh">${esc(p.zh)}</p><p class="slogan-source">${link(p.source_url,(p.source_label||'来源')+' ↗','','slogan-source-'+gi+'-'+pi)}</p>${buttons('slogan-'+gi+'-'+pi,p.zh,p.en,p.print_url)}</article>`).join('')}</div></section>`).join('');
    const printSection=section('print-materials','02','打印素材与中英口号','下载照片与海报，复制中英口号；英文打印版一条一页、白底大字。',photoGroups+`<section class="material-group slogan-collection" id="slogans" aria-labelledby="slogans-title"><h3 id="slogans-title">中英标语与口号</h3>${groups}</section>`+posterHtml);
    function references(title,items,type){if(!items?.length)return '';return `<section class="reference-group" aria-labelledby="reference-${type}-title"><h3 id="reference-${type}-title">${esc(title)}</h3><div class="reference-grid">${items.map((p,i)=>`<article class="reference-card"><p class="reference-byline">${esc(p.publisher||p.author||'')} · ${esc(p.date||'')}</p><h4>${link(p.url,(p.title_zh||p.title||'查看原文')+' ↗','',type+'-'+i)}</h4><p>${esc(p.description_zh||'')}</p></article>`).join('')}</div></section>`;}
    const mediaSection=section('media-reference','03','纽约游行现场影像','游行照片、新闻摄影、现场视频与原帖。',`<section class="material-group"><h3>纽约游行照片</h3><div class="photo-grid">${photoCards}</div><p class="license-line">这组现场照片采用 CC BY-SA 4.0 许可。使用时保留摄影者、来源与许可说明；裁切或改编请注明，并按相同许可分享改编作品。</p></section>`+references('新闻摄影与报道',data.news,'news')+references('YouTube 现场报道',data.youtube,'youtube')+references('X 原帖：视频与照片',data.x_media,'x'));
    content.innerHTML=nycSection+printSection+mediaSection;
  }
  function ensureUI(){
    let ui=document.getElementById('civic-toolkit-ui');
    if(!ui){ui=document.createElement('div');ui.id='civic-toolkit-ui';ui.className='embedded-toolkit toolkit-ui';document.body.append(ui);}
    let toast=document.getElementById('civic-toolkit-copy-status');
    if(!toast){toast=document.createElement('div');toast.id='civic-toolkit-copy-status';toast.className='copy-toast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');ui.append(toast);}
    return {ui,toast};
  }
  function announce(message){const {toast}=ensureUI();clearTimeout(toastTimer);toast.textContent=message;toastTimer=setTimeout(()=>toast.textContent='',3500);}
  async function copyText(text){
    if(navigator.clipboard&&window.isSecureContext){try{await navigator.clipboard.writeText(text);return true;}catch{}}
    const field=document.createElement('textarea');field.value=text;field.setAttribute('readonly','');field.style.cssText='position:fixed;left:-9999px;top:0';document.body.append(field);field.select();field.setSelectionRange(0,text.length);
    let ok=false;try{ok=document.execCommand('copy');}catch{}field.remove();return ok;
  }
  function manualCopy(text,trigger){
    const {ui}=ensureUI();
    ui.querySelector('.copy-fallback')?.remove();
    const box=document.createElement('div');box.className='copy-fallback';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','复制标语');
    const note=document.createElement('p');note.textContent='请选择下面的文字并复制。';const field=document.createElement('textarea');field.value=text;field.readOnly=true;field.setAttribute('aria-label','标语文字');const close=document.createElement('button');close.type='button';close.className='small-button';close.textContent='完成';const remove=()=>{box.remove();trigger?.focus();};close.addEventListener('click',remove);box.addEventListener('keydown',event=>{if(event.key==='Escape')remove();if(event.key==='Tab'){event.preventDefault();(document.activeElement===field?close:field).focus();}});box.append(note,field,close);ui.append(box);field.focus();field.select();
  }
  document.addEventListener('click',async event=>{
    if(!event.target.closest('#toolkit-content.embedded-toolkit'))return;
    const copy=event.target.closest('[data-copy]');
    if(copy){const pair=texts.get(copy.dataset.copy);if(!pair)return;const lang=copy.dataset.language;const value=pair[lang];if(!value)return;const ok=await copyText(value);if(ok)announce(lang==='zh'?'中文标语已复制':'English slogan copied');else manualCopy(value,copy);track('copy_action',{item_id:copy.dataset.copy,language:lang});return;}
    const print=event.target.closest('[data-print]');if(print){track('section_click',{section:'toolkit_print',item_id:print.dataset.print});return;}
    const source=event.target.closest('a[data-toolkit-track]');if(source)track(source.dataset.toolkitTrack,{item_id:source.dataset.itemId||'',destination:source.dataset.destination||'',link_url:source.href});
    else{const anchor=event.target.closest('a[href^="#"]');if(anchor)track('section_click',{section:anchor.hash.slice(1)});}
  });
  window.mountCivicToolkit=function(){
    const content=document.getElementById('toolkit-content');
    if(!content)return Promise.resolve(false);
    content.classList.add('embedded-toolkit');
    if(mounted.has(content))return Promise.resolve(true);
    if(mountPromises.has(content))return mountPromises.get(content);
    ensureUI();
    content.innerHTML='<p class="loading" role="status">正在载入工具包…</p>';
    if(!dataPromise)dataPromise=fetch('toolkit-data.json?v=20261207-poster-ratio').then(response=>{if(!response.ok)throw new Error('HTTP '+response.status);return response.json();}).catch(error=>{dataPromise=undefined;throw error;});
    const pending=dataPromise.then(data=>{
      render(data,content);mounted.add(content);return true;
    }).catch(()=>{
      content.innerHTML='<p class="loading" role="status">工具包暂时未能载入。<button type="button" class="small-button" data-toolkit-retry>重新载入</button></p>';return false;
    }).finally(()=>mountPromises.delete(content));
    mountPromises.set(content,pending);
    return pending;
  };
  document.addEventListener('click',event=>{
    if(event.target.closest('#toolkit-content [data-toolkit-retry]'))window.mountCivicToolkit();
  });
})();
