'use strict';

(() => {
  const content=document.getElementById('toolkit-content');
  const loading=document.getElementById('loading');
  const toast=document.getElementById('copy-status');
  const printSheet=document.getElementById('print-sheet');
  const texts=new Map();
  let toastTimer;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeUrl=value=>{try{const u=new URL(value,location.href);return ['http:','https:'].includes(u.protocol)?u.href:'';}catch{return '';}};
  const track=(name,details={})=>window.civicTrack?.(name,{page:'toolkit',...details});
  function link(url,label,cls='',item=''){
    const href=safeUrl(url);if(!href)return '';
    const external=new URL(href).origin!==location.origin;
    return `<a href="${esc(href)}"${cls?` class="${esc(cls)}"`:''}${external?' target="_blank" rel="noopener"':''} data-track="source_click" data-item-id="${esc(item)}">${esc(label)}</a>`;
  }
  function section(id,number,title,intro,body){return `<section class="toolkit-section" id="${id}" aria-labelledby="${id}-title"><div class="section-heading"><span class="section-number" aria-hidden="true">${number}</span><div><h2 id="${id}-title">${esc(title)}</h2><p>${esc(intro)}</p></div></div>${body}</section>`;}
  function buttons(id,zh,en,primary='en'){
    texts.set(id,{zh,en,primary});
    return `<div class="slogan-actions"><button type="button" class="small-button" data-copy="${esc(id)}" data-language="zh">复制中文</button><button type="button" class="small-button" data-copy="${esc(id)}" data-language="en">Copy English</button><button type="button" class="small-button primary" data-print="${esc(id)}">打印标语</button></div>`;
  }
  function credit(photo){return `<p class="photo-credit">摄影：${esc(photo.author||'Yang Li')} · ${link(photo.source_url,'Wikimedia Commons','','photo-source-'+photo.id)}<br>${link(photo.license_url,photo.license||'CC BY-SA 4.0','','photo-license-'+photo.id)}</p>`;}
  function photoImage(photo,priority=false){const src=safeUrl(photo.src);return src?`<img src="${esc(src)}" width="${Number(photo.width)||1500}" height="${Number(photo.height)||1000}" alt="${esc(photo.title_zh||photo.description_zh)}" ${priority?'fetchpriority="high"':'loading="lazy"'} decoding="async">`:'';}
  function render(data){
    const photos=Array.isArray(data.photos)?data.photos:[];
    const photoMap=new Map(photos.map(p=>[String(p.id),p]));
    const nyc=(data.nyc_slogans||[]).map((s,i)=>{
      const photo=photoMap.get(String(s.photo_id));
      return `<article class="evidence-card">${photo?`<a class="evidence-photo" href="${esc(safeUrl(photo.download_url||photo.src))}" target="_blank" rel="noopener" data-track="source_click" data-item-id="nyc-photo-${esc(photo.id)}">${photoImage(photo,i<2)}</a>`:''}<div class="evidence-copy"><span class="evidence-label">纽约游行现场 · 12 月 5 日</span><h3 class="sign-text" lang="en">${esc(s.text)}</h3><p class="sign-translation">${esc(s.translation)}</p><p class="evidence-caption">${esc(s.caption)}</p>${buttons('nyc-'+i,s.translation,s.text)}${photo?credit(photo):''}${s.source_url&&(!photo||s.source_url!==photo.source_url)?`<p class="photo-credit">${link(s.source_url,'查看现场来源 ↗','','nyc-source-'+i)}</p>`:''}</div></article>`;
    }).join('');
    const nycSection=section('nyc-signs','01','纽约现场用过的标语','12 月 5 日纽约游行的真实标牌与横幅。英文为现场原文，中文为译意。',`<div class="evidence-grid">${nyc}</div>${references('更多现场照片与标语 · 新闻摄影',data.news,'news')}<p class="section-tail"><a href="#media-reference">观看现场视频与 X 原帖 ↓</a></p>`);
    const poster=data.poster||{};
    const posterHtml=(poster.pdf||poster.png)?`<aside class="poster-strip"><div><h3>把持续行动的入口一起带上</h3><p>整合页二维码海报：方便现场参与者继续关注、联署与转发。</p></div><div class="poster-links">${link(poster.pdf,'下载 A4 海报 PDF ↗','download-button','toolkit-poster-pdf')}${link(poster.png,'下载海报图片 ↗','download-button','toolkit-poster-png')}</div></aside>`:'';
    const photoCards=photos.map(p=>`<article class="photo-card"><a href="${esc(safeUrl(p.download_url||p.src))}" target="_blank" rel="noopener" data-track="source_click" data-item-id="photo-preview-${esc(p.id)}">${photoImage(p)}</a><div class="photo-card-body"><h3>${esc(p.title_zh)}</h3><p>${esc(p.description_zh)}</p><p class="photo-dimensions">${Number(p.width)||''} × ${Number(p.height)||''} px</p><div class="photo-actions">${link(p.download_url||p.src,'下载高清照片 ↗','download-button','photo-download-'+p.id)}${link(p.source_url,'来源 ↗','','photo-source-'+p.id)}</div>${credit(p)}</div></article>`).join('');
    const photoSection=section('print-materials','02','可打印照片与海报','前排横幅、手写标语、领呼者与跨桥队伍。点击照片查看大图，下载高清文件用于排版。',`${posterHtml}<div class="photo-grid">${photoCards}</div><p class="license-line">这组现场照片采用 CC BY-SA 4.0 许可。打印或分享时保留摄影者、来源与许可说明；裁切或改编请注明，并按相同许可分享改编作品。</p>`);
    const groups=(data.slogan_groups||[]).map((g,gi)=>`<section class="slogan-group" aria-labelledby="slogan-group-${gi}"><h3 id="slogan-group-${gi}">${esc(g.title)}</h3><div class="slogan-grid">${(g.pairs||[]).map((p,pi)=>`<article class="slogan-card"><p class="slogan-en" lang="en">${esc(p.en)}</p><p class="slogan-zh">${esc(p.zh)}</p><p class="slogan-source">${link(p.source_url,(p.source_label||'来源')+' ↗','','slogan-source-'+gi+'-'+pi)}</p>${buttons('slogan-'+gi+'-'+pi,p.zh,p.en)}</article>`).join('')}</div></section>`).join('');
    const sloganSection=section('slogans','03','中英标语与口号','每个主题 2–3 条，选自纽约现场、X 原帖与口号参考表。中文为译意，可复制或打印。',groups);
    function references(title,items,type){if(!items?.length)return '';return `<section class="reference-group" aria-labelledby="reference-${type}-title"><h3 id="reference-${type}-title">${esc(title)}</h3><div class="reference-grid">${items.map((p,i)=>`<article class="reference-card"><p class="reference-byline">${esc(p.publisher||p.author||'')} · ${esc(p.date||'')}</p><h4>${link(p.url,(p.title_zh||p.title||'查看原文')+' ↗','',type+'-'+i)}</h4><p>${esc(p.description_zh||'')}</p></article>`).join('')}</div></section>`;}
    const mediaSection=section('media-reference','04','现场视频与影像原帖','看标语如何呈现、队伍如何组织、现场如何表达。媒体作品保留原链接；印刷素材请优先使用上方授权照片。',references('YouTube 现场报道',data.youtube,'youtube')+references('X 原帖：视频与照片',data.x_media,'x'));
    content.innerHTML=nycSection+photoSection+sloganSection+mediaSection;
    loading.hidden=true;
  }
  function announce(message){clearTimeout(toastTimer);toast.textContent=message;toastTimer=setTimeout(()=>toast.textContent='',3500);}
  async function copyText(text){
    if(navigator.clipboard&&window.isSecureContext){try{await navigator.clipboard.writeText(text);return true;}catch{}}
    const field=document.createElement('textarea');field.value=text;field.setAttribute('readonly','');field.style.cssText='position:fixed;left:-9999px;top:0';document.body.append(field);field.select();field.setSelectionRange(0,text.length);
    let ok=false;try{ok=document.execCommand('copy');}catch{}field.remove();return ok;
  }
  function manualCopy(text,trigger){
    document.querySelector('.copy-fallback')?.remove();
    const box=document.createElement('div');box.className='copy-fallback';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','复制标语');
    const note=document.createElement('p');note.textContent='请选择下面的文字并复制。';const field=document.createElement('textarea');field.value=text;field.readOnly=true;field.setAttribute('aria-label','标语文字');const close=document.createElement('button');close.type='button';close.className='small-button';close.textContent='完成';const remove=()=>{box.remove();trigger?.focus();};close.addEventListener('click',remove);box.addEventListener('keydown',event=>{if(event.key==='Escape')remove();if(event.key==='Tab'){event.preventDefault();(document.activeElement===field?close:field).focus();}});box.append(note,field,close);document.body.append(box);field.focus();field.select();
  }
  function printSlogan(pair){
    printSheet.replaceChildren();
    const primary=document.createElement('p');primary.className='print-primary'+(pair.en.length>100?' long':pair.en.length>62?' compact':'');primary.lang='en';primary.textContent=pair.en;
    const secondary=document.createElement('p');secondary.className='print-secondary';secondary.textContent=pair.zh;
    const site=document.createElement('p');site.className='print-site';site.textContent='Justice for Jacky Liang · middlewalk94.github.io/ccl/';
    printSheet.append(primary,secondary,site);document.body.classList.add('toolkit-printing');window.print();
  }
  window.addEventListener('afterprint',()=>document.body.classList.remove('toolkit-printing'));
  document.addEventListener('click',async event=>{
    const copy=event.target.closest('[data-copy]');
    if(copy){const pair=texts.get(copy.dataset.copy);if(!pair)return;const lang=copy.dataset.language;const value=pair[lang];if(!value)return;const ok=await copyText(value);if(ok)announce(lang==='zh'?'中文标语已复制':'English slogan copied');else manualCopy(value,copy);track('copy_action',{item_id:copy.dataset.copy,language:lang});return;}
    const print=event.target.closest('[data-print]');if(print){const pair=texts.get(print.dataset.print);if(pair){track('section_click',{section:'toolkit_print',item_id:print.dataset.print});printSlogan(pair);}return;}
    const source=event.target.closest('a[data-track]');if(source)track(source.dataset.track,{item_id:source.dataset.itemId||'',destination:source.dataset.destination||'',link_url:source.href});
    else{const anchor=event.target.closest('a[href^="#"]');if(anchor)track('section_click',{section:anchor.hash.slice(1)});}
  });
  fetch('toolkit-data.json?v=20261207-slogans').then(response=>{if(!response.ok)throw new Error('HTTP '+response.status);return response.json();}).then(render).catch(()=>{loading.innerHTML='工具包暂时未能载入。请刷新重试，或<a href="index.html">返回整合页</a>。';});
})();
