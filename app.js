'use strict';

(() => {
  const tr = (source, params = {}) => window.CivicI18n?.t(source, params) ?? String(source ?? '').replace(/\{(\w+)\}/g, (_, key) => params[key] ?? `{${key}}`);
  const locale = document.documentElement.lang || 'zh-Hans';
  const contentVersion = new URL(document.currentScript.src).searchParams.get('v');
  const page = document.body.dataset.page || 'share';
  const legacyRoutes = {thanks:'thanks.html', 'filter-thanks':'thanks.html', timeline:'timeline.html', milestones:'literacy.html#milestones'};
  const legacyAnchors = {accountability:'government', support:'awareness'};
  const filterOptions = [
    {id:'all',label:'全部'},
    {id:'government',label:'政府问责'},
    {id:'justice',label:'司法追责'},
    {id:'media',label:'媒体责任'},
    {id:'safety',label:'公共安全'},
    {id:'family',label:'家属支持'},
    {id:'reflection',label:'社会反思'},
    {id:'awareness',label:'扩大声量'}
  ];
  let setShareFilter,setCommunityFilter,setPetitionFilter,setThanksView;
  function orderPostIds(ids,getPost,mode) {
    if(mode==='recommended')return [...ids];
    const weights={demand:1.6,advocacy:1.2,update:1};
    const entries=ids.map((id,index)=>{
      const post=getPost(id);
      const match=String(post?.x_views_display||'').replace(/,/g,'').match(/^(\d+(?:\.\d+)?)([KM])?$/i);
      const views=Number.isFinite(post?.views_snapshot)?post.views_snapshot:match?Number(match[1])*({K:1000,M:1000000}[match[2]?.toUpperCase()]||1):null;
      // Prioritize concrete justice demands while keeping measured reach significant.
      const justiceDemand=post?.sharing_intent==='demand'&&(post.category_ids||[post.category_id]).includes('justice');
      const weight=mode==='default'?(weights[post?.sharing_intent]||1)*(justiceDemand?1.5:1):1;
      return {id,index,views,score:views===null?null:views*weight};
    });
    return entries.sort((a,b)=>{
      if(a.views===null||b.views===null)return a.views===b.views?a.index-b.index:a.views===null?1:-1;
      return b.score-a.score||b.views-a.views||a.index-b.index;
    }).map(entry=>entry.id);
  }
  function followHash({scroll=false}={}) {
    const hash=location.hash.slice(1);
    const route=page==='share'&&legacyRoutes[hash];
    if(typeof route==='string') {
      const destination=new URL(route,location.href);
      const selectedLanguage=new URL(location.href).searchParams.get('lang');
      if(selectedLanguage)destination.searchParams.set('lang',selectedLanguage);
      location.replace(destination.href);
      return true;
    }
    const alias=page==='share'&&legacyAnchors[hash];
    const id=typeof alias==='string'?alias:hash;
    if(page==='thanks') {
      const toolkitIds=['toolkit','rally-signs','sf-signs','nyc-signs','print-materials','slogans','media-reference'];
      const view=toolkitIds.includes(id)?'toolkit':(id.startsWith('community-')||['thanks-wording-title','support-records'].includes(id))?'community':'activities';
      setThanksView?.(view,{anchor:id,scroll});
      if(view==='toolkit')return false;
    }
    if(page==='thanks'&&['past-rallies','completed-rallies'].includes(id)) {
      const past=document.getElementById('past-rallies');
      if(past){past.open=true;past.scrollIntoView({behavior:'instant'});}
      return false;
    }
    if(page==='thanks'&&id.startsWith('community-')) {
      setCommunityFilter?.(['community-posts','community-asian'].includes(id)?'all':id.slice(10));
      if(scroll)document.getElementById(id==='community-posts'?'community-view-nav':'community-posts')?.scrollIntoView({behavior:'instant'});
      return false;
    }
    if(page==='petitions'&&id.startsWith('petition-')) {
      setPetitionFilter?.(id.slice(9));
      if(scroll)document.getElementById('petitions')?.scrollIntoView({behavior:'instant'});
      return false;
    }
    if(page==='share') {
      const filter=id.startsWith('filter-')?id.slice(7):id;
      if(filterOptions.some(option=>option.id===filter)) {
        setShareFilter?.(filter);
        document.getElementById('posts')?.scrollIntoView({behavior:'instant'});
        return false;
      }
      if(!id||id==='posts')setShareFilter?.('all');
    }
    if(page==='literacy'&&id&&document.getElementById(id)?.tagName==='DETAILS')document.getElementById(id).open=true;
    if(id&&(scroll||typeof alias==='string'))document.getElementById(page==='thanks'&&id==='local-actions'?'community-view-nav':id)?.scrollIntoView({behavior:'instant'});
    return false;
  }
  if(followHash())return;
  window.addEventListener('hashchange',()=>followHash({scroll:true}));
  const sharePosts = new Map();
  const petitionSources = new Set();
  const actionSources = new Set();
  const actionTemplates = new Map();
  const actionContacts = new Map();
  const activitySources = new Set();
  const dignitySources = new Set();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const et = (source, params = {}) => esc(tr(source, params));
  const observedTime = (value, fallback = '') => {
    if(locale==='zh-Hans')return fallback;
    const date=new Date(value);
    return Number.isNaN(date.getTime())?fallback:new Intl.DateTimeFormat(locale,{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'}).format(date);
  };
  const allowedSource = url => {
    try {
      const link=new URL(url);
      if(page==='literacy'&&['https:','mailto:','tel:'].includes(link.protocol)&&actionSources.has(link.href))return true;
      if(page==='thanks'&&['https:','mailto:','tel:'].includes(link.protocol)&&activitySources.has(link.href))return true;
      if(page==='petitions'&&link.href==='mailto:DAAction@brooklynda.org')return true;
      if(link.protocol!=='https:')return false;
      if(page==='dignity'&&dignitySources.has(link.href))return true;
      if(page==='media'||page==='timeline')return true;
      if(page==='petitions'&&petitionSources.has(link.href))return true;
      return ['gofundme.com','www.gofundme.com','gofund.me'].includes(link.hostname)||
        (['x.com','www.x.com','twitter.com','www.twitter.com'].includes(link.hostname)&&/^\/[^/]+\/status\/\d+(?:\/|$)/.test(link.pathname));
    } catch {return false;}
  };
  const sourceLink = (url, label, id='') => allowedSource(url)?`<a href="${esc(url)}" target="_blank" rel="noopener" data-track="source_click" data-item-id="${esc(id)}">${et(label)}</a>`:'';
  const track = (event, details={}) => window.civicTrack?.(event, {page_id:page,...details});
  const intro = (title, subtitle='') => `<div class="section-intro"><h2>${et(title)}</h2>${subtitle?`<p>${et(subtitle)}</p>`:''}</div>`;
  const sources = items => items?.some(x=>allowedSource(x.url)) ? `<div class="source-row">${items.map(x=>sourceLink(x.url,x.label)).join('')}</div>` : '';
  const extraSources = items => items?.some(x=>allowedSource(x.url)) ? `<div class="extra-sources">${items.map(x=>sourceLink(x.url,x.label)).join('')}</div>` : '';

  async function copyThanks(button) {
    const text=document.getElementById(button.dataset.copyThanks)?.textContent;
    if(!text)return;
    const status=button.closest('.thanks-wording').querySelector('.copy-status');
    button.disabled=true;
    status.textContent='';
    let copied=false;
    try {
      await navigator.clipboard.writeText(text);
      copied=true;
    } catch {
      const field=document.createElement('textarea');
      field.value=text;field.readOnly=true;field.className='sr-only';
      document.body.append(field);field.select();
      try {copied=document.execCommand('copy');} catch {}
      field.remove();
    }
    button.disabled=false;
    button.focus({preventScroll:true});
    status.textContent=copied?tr(button.dataset.language==='zh'?'已复制中文感谢文案。':'已复制英文感谢文案。'):tr('未能自动复制，请长按或选中文字复制。');
    if(copied)track('copy_thanks',{language:button.dataset.language});
  }

  async function copyAction(button) {
    const language=button.dataset.language, part=button.dataset.part||'body';
    const contact=button.dataset.copyContact&&actionContacts.get(button.dataset.copyContact);
    const text=contact?.value||actionTemplates.get(button.dataset.copyAction)?.templates[language]?.[part];
    if(!text)return;
    const status=button.closest('.action-block').querySelector('.copy-status');
    button.disabled=true;
    status.textContent='';
    let copied=false;
    try {await navigator.clipboard.writeText(text);copied=true;}
    catch {
      const field=document.createElement('textarea');
      field.value=text;field.readOnly=true;field.className='sr-only';
      document.body.append(field);field.select();
      try {copied=document.execCommand('copy');} catch {}
      field.remove();
    }
    button.disabled=false;button.focus({preventScroll:true});
    status.textContent=copied?(contact?tr('已复制联系方式。'):tr('已复制{language}{part}。',{language:tr(language==='zh'?'中文':'英文'),part:tr(part==='subject'?'主题':'正文')})):tr('未能自动复制，请展开模板，长按或选中文字复制。');
    if(copied)track(contact?'copy_contact':'copy_action',{item_id:button.dataset.copyContact||button.dataset.copyAction,language:language||'',part:contact?'contact':part});
  }

  async function copyCaseLink(button) {
    const container=button.closest('.dignity-share');
    const status=container.querySelector('.copy-status');
    const fallback=container.querySelector('.share-link-fallback');
    const url=new URL(document.querySelector('link[rel="canonical"]').href);
    url.search='';url.searchParams.set('lang',locale);url.hash=button.dataset.copyCaseLink;
    const text=url.href;
    const scrollPosition={left:window.scrollX,top:window.scrollY,behavior:'instant'};
    button.disabled=true;status.textContent='';fallback.hidden=true;
    let copied=false;
    const field=document.createElement('textarea');
    field.value=text;field.readOnly=true;field.className='sr-only';field.style.position='fixed';
    document.body.append(field);field.focus({preventScroll:true});field.select();field.setSelectionRange(0,text.length);
    try {copied=document.execCommand('copy');} catch {}
    field.remove();
    if(!copied)try {await navigator.clipboard.writeText(text);copied=true;} catch {}
    button.disabled=false;
    status.textContent=tr(copied?'链接已复制，可直接粘贴转发。':'未能自动复制，请复制下方链接。');
    if(copied){button.focus({preventScroll:true});window.scrollTo(scrollPosition);}
    else {fallback.value=text;fallback.hidden=false;fallback.focus({preventScroll:true});fallback.select();}
  }

  let widgetPromise;
  function getWidgets() {
    if (window.twttr?.widgets?.createTweet) return Promise.resolve(window.twttr.widgets);
    if (widgetPromise) return widgetPromise;
    widgetPromise = new Promise((resolve,reject) => {
      const script=document.createElement('script');
      let settled=false;
      const finish=(error)=>{
        if(settled)return;
        if(!error&&!window.twttr?.widgets?.createTweet)return;
        settled=true;clearTimeout(timer);
        if(error){script.remove();reject(error);}else resolve(window.twttr.widgets);
      };
      const timer=setTimeout(()=>finish(new Error('X script timeout')),12000);
      script.src='https://platform.x.com/widgets.js';script.async=true;
      script.onload=()=>{
        if(window.twttr?.widgets?.createTweet)finish();
        else if(window.twttr?.ready)window.twttr.ready(()=>finish());
      };
      script.onerror=()=>finish(new Error('X script unavailable'));
      document.head.append(script);
    }).catch(error=>{widgetPromise=undefined;throw error;});
    return widgetPromise;
  }

  async function showPreview(box) {
    if(['loading','loaded'].includes(box.dataset.state))return;
    box.dataset.state='loading';
    const status=box.querySelector('.preview-status'), slot=box.querySelector('.x-embed'), retry=box.querySelector('[data-retry-preview]');
    status.textContent=tr('正在载入 X 原帖…');retry.hidden=true;
    const mount=document.createElement('div');slot.replaceChildren(mount);
    let timer;
    try {
      const widgets=await getWidgets();
      const widget=await Promise.race([
        widgets.createTweet(box.dataset.postId,mount,{conversation:'none',dnt:true,lang:({'zh-Hans':'zh-cn','zh-Hant':'zh-tw',en:'en',ko:'ko',ja:'ja',vi:'vi'})[locale]||'en',theme:'light',align:'center'}),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Post timeout')),15000);})
      ]);
      if(!widget)throw new Error('Post unavailable');
      box.dataset.state='loaded';status.textContent='';
    } catch {
      mount.remove();box.dataset.state='error';
      status.textContent=tr('预览暂时未能加载，仍可点击「查看原帖」前往 X。');retry.hidden=false;
    } finally {clearTimeout(timer);}
  }

  document.addEventListener('toggle',event=>{
    const box=event.target;
    if(!box.open)return;
    if(box.matches('.post-preview')){track('post_preview',{post_id:box.dataset.postId});showPreview(box);}
  },true);
  document.addEventListener('click',event=>{
    const caseLinkButton=event.target.closest('[data-copy-case-link]');
    if(caseLinkButton){copyCaseLink(caseLinkButton);return;}
    const actionButton=event.target.closest('[data-copy-action],[data-copy-contact]');
    if(actionButton){copyAction(actionButton);return;}
    const copyButton=event.target.closest('[data-copy-thanks]');
    if(copyButton){copyThanks(copyButton);return;}
    const filterButton=event.target.closest('[data-post-filter]');
    if(filterButton){setShareFilter?.(filterButton.dataset.postFilter,{updateHash:true,trackEvent:true});return;}
    const petitionFilter=event.target.closest('[data-petition-filter]');
    if(petitionFilter){setPetitionFilter?.(petitionFilter.dataset.petitionFilter,{updateHash:true,trackEvent:true});return;}
    const retry=event.target.closest('[data-retry-preview]');
    if(retry){showPreview(retry.closest('.post-preview'));return;}
    const link=event.target.closest('a[data-track]');
    if(link)track(link.dataset.track,{item_id:link.dataset.itemId||'',post_id:link.dataset.postId||'',destination:link.dataset.destination||'',link_url:link.href.split('?')[0]});
  });

  function render(data) {
    const isChangeOrg = url => {
      try {const u=new URL(url);return u.protocol==='https:'&&['change.org','www.change.org'].includes(u.hostname);} catch {return false;}
    };
    const approvedPetitions=data.petitions.items.filter(item=>isChangeOrg(item.url));
    if(page==='dignity') {
      data.dignity.cases.flatMap(c=>c.evidence_urls).forEach(url=>dignitySources.add(new URL(url).href));
    }
    if(page==='thanks') {
      data.thanks.activities.items.flatMap(e=>[...e.links,...(e.participation?.links||[])]).forEach(l=>activitySources.add(new URL(l.url).href));
      if(data.thanks.activities.coordination_sheet?.url)activitySources.add(new URL(data.thanks.activities.coordination_sheet.url).href);
    }
    if(page==='petitions') {
      [...approvedPetitions.flatMap(p=>[p.url,p.progress?.url,...(p.additional_signing_urls||[]).map(s=>s.url)]).filter(isChangeOrg),...data.petitions.contacts.map(c=>c.url)].filter(Boolean).forEach(url=>petitionSources.add(url));
    }
    if(page==='literacy') {
      data.literacy.contacts.forEach(c=>{actionContacts.set(c.id,c);actionSources.add(new URL(c.url).href);});
      data.literacy.actions.forEach(a=>actionTemplates.set(a.id,a));
      data.literacy.state_action_guide?.cards.flatMap(c=>c.links||[]).forEach(link=>actionSources.add(new URL(link.url).href));
    }
    data.posts.forEach(p=>sharePosts.set(p.id,p));
    const supporters=new Map(data.thanks.supporters.map(s=>[s.id,s]));
    const communityPostIds=new Set(data.thanks.supporters.map(s=>s.post_id).filter(Boolean));
    const communityGroups=data.thanks.groups;
    const supporterGroups=id=>communityGroups.filter(g=>g.supporter_ids.includes(id));
    const communityPills=id=>`<div class="post-categories" aria-label="${et("支持社群")}">${supporterGroups(id).map(g=>`<span class="post-category">${et(g.title)}</span>`).join('')}</div>`;
    const recommendedSupporters=data.thanks.recommended_supporter_ids;
    const categories=new Map((data.post_categories||[]).map(c=>[c.id,c]));
    const categoryLabels=new Map(filterOptions.map(c=>[c.id,c.label]));
    const membership=new Map([...sharePosts.keys()].map(id=>[id,new Set()]));
    categories.forEach(category=>category.post_ids.forEach(id=>membership.get(id)?.add(category.id)));
    const categoryOrder=filterOptions.filter(c=>c.id!=='all').map(c=>c.id);
    const orderedPostIds=[...new Set([
      ...(data.recommended_post_ids||[]),
      ...categoryOrder.flatMap(id=>categories.get(id)?.post_ids||[]),
      ...sharePosts.keys()
    ])].filter(id=>sharePosts.has(id)&&!communityPostIds.has(id));
    let sortMode=page==='share'?'default':'views',activeFilter='all';
    const sortedIds=(ids,postId=id=>id)=>orderPostIds(ids,id=>sharePosts.get(postId(id)),sortMode);
    const reorderCards=(container,ids)=>{
      const cards=new Map([...container.children].map(card=>[card.dataset.postId||card.dataset.supporterId,card]));
      ids.forEach((id,index)=>{
        const card=cards.get(id),before=container.children[index]||null;
        if(!card||card===before)return;
        if(container.moveBefore)container.moveBefore(card,before);
        else container.insertBefore(card,before);
      });
    };
    const sortControl=`<label class="post-sort" for="post-sort">${et("排序")}<select id="post-sort" aria-label="${et("帖子排序")}">`+(page==='share'?`<option value="default">${et("默认排序")}</option><option value="views">${et("浏览量优先")}</option>`:`<option value="views">${et("浏览量优先")}</option><option value="recommended">${et("综合推荐")}</option>`)+'</select></label>';
    const postCategories=id=>{
      const ids=[...(membership.get(id)||[])];
      return ids.sort((a,b)=>categoryOrder.indexOf(a)-categoryOrder.indexOf(b));
    };
    const categoryPills=id=>{
      const ids=postCategories(id);
      return `<div class="post-categories" aria-label="${et("帖子诉求")}">${ids.length?ids.map(c=>`<span class="post-category">${et(categoryLabels.get(c)||categories.get(c)?.label||c)}</span>`).join(''):`<span class="post-category">${et("其他诉求")}</span>`}</div>`;
    };
    const card=(id,override={})=>{
      const p={...sharePosts.get(id),...override};
      const heading='h3';
      return `<article class="post-card" data-post-id="${p.id}" data-categories="${esc(postCategories(p.id).join(' '))}">
        ${page==='share'?categoryPills(p.id):page==='thanks'?communityPills(p.supporter_id):''}
        ${p.title?`<${heading} class="ask">${esc(p.title)}</${heading}>`:''}
        ${p.target&&page==='share'?`<p class="post-target"><span>${et("涉及")}</span>${esc(p.target)}</p>`:''}
        <p class="post-detail">${esc(p.detail)}</p>
        <div class="poster"><p class="poster-name">${esc(p.name)}</p><p class="poster-role">${esc(p.role)}</p></div>
        <div class="post-meta"><span class="views" title="${et('截至 {time}',{time:observedTime(p.metrics_checked_at,p.metrics_checked)})}">${et('约 {count} 浏览',{count:p.views})}</span><div class="card-actions"><a href="${esc(p.url)}" target="_blank" rel="noopener" data-track="post_click" data-post-id="${p.id}">${et("查看原帖 ↗")}</a></div></div>
        ${extraSources(p.additional_sources)}
        <div class="card-expanders"><details class="post-preview" data-post-id="${p.id}" data-state="idle"><summary>${et("预览原帖")}<span>X</span></summary><div class="preview-body"><p class="preview-status" role="status" aria-live="polite"></p><div class="x-embed"></div><button type="button" class="retry-preview" data-retry-preview hidden>${et("重新载入预览")}</button></div></details></div>
      </article>`;
    };

    function sharePage() {
      const filters=filterOptions.map(f=>`<button type="button" class="post-filter" data-post-filter="${f.id}" aria-pressed="${f.id==='all'}" aria-controls="post-list">${et(f.label)}</button>`).join('');
      const opening=`<div class="share-intro">${intro('请支持舆论导向',data.share_intro.lead)}<ul class="share-demands">${data.share_intro.demands.map(d=>`<li><strong>${et(d.title)}</strong><span>${et(d.detail)}</span></li>`).join('')}</ul></div>`;
      return `<section>${opening}<div id="posts"><div class="post-filters" role="group" aria-label="${et("按诉求筛选帖子")}">${filters}</div><div class="post-tools"><p class="post-count" id="post-count" role="status" aria-live="polite" aria-atomic="true">${et('显示全部 {count} 条帖子',{count:orderedPostIds.length})}</p>${sortControl}</div><div class="card-grid share-grid" id="post-list" aria-describedby="post-count">${orderedPostIds.map(id=>card(id)).join('')}</div></div></section>`;
    }

    function organizingDirectory() {
      const directory=data.thanks.activities.coordination_sheet;
      return `<p class="local-event-other" id="organizing-contacts">${et('参与本地筹备与志愿协助：')}${sourceLink(directory.url,'查看全国城市协调表 ↗','city-coordination-sheet')}</p>`;
    }

    function activitiesSection() {
      const a=data.thanks.activities;
      const cities=[...new Set(a.items.map(e=>e.city_id))];
      const cityLabel=id=>`<span lang="zh-Hans">${esc(a.city_labels[id].zh)}</span><span lang="en">${esc(a.city_labels[id].en)}</span>`;
      const elapsed=e=>e.status==='scheduled'&&(e.end_date||e.date)<new Intl.DateTimeFormat('en-CA',{timeZone:e.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
      const participation=e=>e.participation?.links?.length?`<section class="event-participation" aria-label="${et(e.status==='completed'?'后续行动与联系':'参与与联系')}"><h5>${et(e.status==='completed'?'后续行动与联系':'参与与联系')}</h5><p>${esc(e.participation.note)}</p><ul>${e.participation.links.filter(l=>allowedSource(l.url)).map(l=>`<li><a class="${l.kind==='registration'?'event-register':''}" href="${esc(l.url)}" ${l.url.startsWith('https:')?'target="_blank" rel="noopener"':''} data-track="source_click" data-item-id="${esc(e.id)}" data-destination="activity-${esc(l.kind)}">${et(l.label)}</a><small>${esc(l.scope)}</small></li>`).join('')}</ul></section>`:'';
      const eventDate=e=>e.status==='planning'?`${et('预计')} <time datetime="${esc(e.expected_date)}">${esc(e.expected_date.slice(5).replace('-','/'))}</time> · ${et('组织中')}`:`<time datetime="${esc(e.date)}">${esc(e.date.replaceAll('-','/'))}</time>${e.end_date&&e.end_date!==e.date?`–<time datetime="${esc(e.end_date)}">${esc(e.end_date.replaceAll('-','/'))}</time>`:''}`;
      const eventCard=e=>`<article class="local-event" data-event-id="${esc(e.id)}" data-event-city="${esc(e.city_id)}" data-event-status="${esc(e.status)}"><div class="event-city"><span class="event-city-name">${cityLabel(e.city_id)}</span>${e.city.includes(' · ')?`<span class="event-region" lang="en">${esc(e.city.split(' · ').slice(1).join(' · '))}</span>`:''}</div><h4>${esc(e.title)}</h4><div class="event-source-links" aria-label="${et("活动原始链接")}">${e.links.map(l=>sourceLink(l.url,l.label,e.id)).join('')}</div><dl><div><dt>${et("日期")}</dt><dd>${eventDate(e)}</dd></div><div><dt>${et("时间")}</dt><dd>${esc(e.time_label)}</dd></div><div><dt>${et("地点")}</dt><dd>${esc(e.location)}</dd></div><div><dt>${et("组织")}</dt><dd>${esc(e.organizer)}</dd></div></dl><p class="local-event-detail">${esc(e.detail)}</p>${participation(e)}</article>`;
      const upcoming=a.items.filter(e=>e.status==='scheduled'&&!elapsed(e)).sort((x,y)=>x.date.localeCompare(y.date)||x.city.localeCompare(y.city));
      const pending=a.items.filter(elapsed).sort((x,y)=>y.date.localeCompare(x.date));
      const planning=a.items.filter(e=>e.status==='planning').sort((x,y)=>x.expected_date.localeCompare(y.expected_date)||x.city.localeCompare(y.city));
      const planningDates=[...new Set(planning.map(e=>e.expected_date.slice(5).replace('-','/')))];
      const planningTitle=planningDates.length===1?tr('组织中 · 预计 {date}',{date:planningDates[0]}):tr('组织中');
      const past=a.items.filter(e=>e.status==='completed').sort((x,y)=>y.date.localeCompare(x.date));
      const cancelled=a.items.filter(e=>e.status==='cancelled').sort((x,y)=>y.date.localeCompare(x.date));
      const emptyCopy={'upcoming-rallies':'新活动公告','planning-rallies':'已收录的筹备信息','pending-rallies':'待确认的活动后续','cancelled-rallies':'已取消的活动记录','completed-rallies':'已收录的过往活动'};
      const group=(id,title,items)=>`<section class="local-event-group" id="${id}"><h3>${et(title)}</h3><div class="local-event-grid">${items.map(eventCard).join('')}</div><p class="event-empty" hidden>${et('这个城市暂无{type}。',{type:tr(emptyCopy[id])})}</p></section>`;
      return `<section class="local-actions" id="local-actions" data-thanks-panel="activities" aria-labelledby="local-actions-title"><header class="progress-heading"><h3 id="local-actions-title">${et(a.title)}</h3><p>${et(a.intro)}</p><time datetime="${esc(a.checked_at)}">${et(a.as_of)}</time></header><nav class="activity-status-links" aria-label="${et("活动进度")}"><a href="#upcoming-rallies">${et("即将举行 · 活动公告与报名 →")}</a>${planning.length?`<a href="#planning-rallies">${et("组织中 · 参与筹备 →")}</a>`:''}<a href="#past-rallies">${et("已举行 · 现场原帖与报道 →")}</a></nav><div class="post-filters" role="group" aria-label="${et("按城市筛选活动")}"><button class="post-filter" type="button" data-city-filter="all" aria-pressed="true">${et("全部城市")}</button>${cities.map(id=>`<button class="post-filter activity-city-filter" type="button" data-city-filter="${esc(id)}" aria-pressed="false">${cityLabel(id)}</button>`).join('')}</div><p class="post-count" id="activity-count" role="status" aria-live="polite"></p>${group('upcoming-rallies','即将举行',upcoming)}${pending.length?group('pending-rallies','公告日期已过 · 后续待确认',pending):''}${cancelled.length?group('cancelled-rallies','已取消',cancelled):''}${planning.length?group('planning-rallies',planningTitle,planning):''}<details class="context-details" id="past-rallies"><summary>${et('已举行活动 · {count} 场',{count:past.length})}</summary><div>${group('completed-rallies','过往活动',past)}</div></details>${organizingDirectory()}</section>`;
    }

    function thanksPage() {
      const thanks=data.thanks;
      const filters=[{id:'all',title:'全部支持'},...communityGroups].map(g=>`<button type="button" class="post-filter" data-community-filter="${esc(g.id)}" aria-pressed="${g.id==='all'}" aria-controls="supporter-list">${et(g.title)}</button>`).join('');
      const record=id=>{
        const s=supporters.get(id);
        return `<article class="post-card" data-supporter-id="${esc(s.id)}">${communityPills(id)}<h3 class="ask">${esc(s.name)}</h3><p class="poster-role">${esc(s.role)}</p><p class="post-detail">${esc(s.summary)}</p>${s.source_note?`<p class="source-note">${esc(s.source_note)}</p>`:''}</article>`;
      };
      const posts=recommendedSupporters.filter(id=>supporters.get(id).post_id);
      const records=recommendedSupporters.filter(id=>!supporters.get(id).post_id);
      const wording=`<section class="thanks-wording" aria-labelledby="thanks-wording-title"><h4 id="thanks-wording-title">${et("向支持者表达感谢")}</h4><div class="thanks-wording-grid">${[['zh','中文','zh-Hans'],['en','English','en']].map(([id,label,lang])=>`<div class="thanks-wording-card"><div class="thanks-wording-heading"><h5 lang="${lang}">${et(label)}</h5><button type="button" class="copy-thanks" data-copy-thanks="thanks-wording-${id}" data-language="${id}">${et(id==='zh'?'复制中文':'复制英文')}</button></div><p id="thanks-wording-${id}" lang="${lang}">${esc(thanks.thank_you_wording[id])}</p></div>`).join('')}</div><p class="copy-status" role="status" aria-live="polite" aria-atomic="true"></p></section>`;
      const viewNav=`<nav class="community-views" id="community-view-nav" aria-label="${et("社群与行动内容")}"><a href="#local-actions" data-thanks-view="activities" aria-current="true"><strong>${et("本地活动")}</strong><span>${et("时间地点 · 报名与志愿协助")}</span></a><a href="#toolkit" data-thanks-view="toolkit"><strong>${et("游行工具包")}</strong><span>${et("现场标语 · 照片与打印素材")}</span></a><a href="#community-posts" data-thanks-view="community"><strong>${et("跨社群声援")}</strong><span>${et("各界声援 · 可转发原帖")}</span></a></nav>`;
      const toolkit=`<section id="toolkit" class="community-toolkit" data-thanks-panel="toolkit" aria-labelledby="community-toolkit-title" hidden><header class="progress-heading"><h3 id="community-toolkit-title">${et("把诉求带到现场")}</h3><p>${et("浏览游行标语、SF 现场默认标语与纽约现场标语，下载图片与打印素材。")}</p></header><nav class="toolkit-jumps" aria-label="${et("工具包内容")}"><a href="#rally-signs">${et("游行标语")}</a><a href="#sf-signs">${et("SF 默认标语")}</a><a href="#nyc-signs">${et("纽约现场标语")}</a><a href="#print-materials">${et("打印素材与中英口号")}</a><a href="#media-reference">${et("各地游行报道")}</a></nav><div id="toolkit-content" class="embedded-toolkit"><p role="status">${et("正在载入工具包…")}</p></div></section>`;
      const community=`<section id="community-posts" data-thanks-panel="community" hidden><header class="progress-heading"><h3>${et("请转发跨社群支持")}</h3><p>${et("让公开声援被更多人看见，也向愿意站出来的支持者表达感谢。")}</p></header>${wording}<div class="post-filters" role="group" aria-label="${et("按社群筛选支持帖子")}">${filters}</div><div class="post-tools"><p class="post-count" id="thanks-order" role="status" aria-live="polite"></p>${sortControl}</div><div class="card-grid" id="supporter-list" aria-describedby="thanks-order">${posts.map(id=>{const s=supporters.get(id);return card(s.post_id,{supporter_id:id,name:s.name,role:s.role,detail:s.summary,additional_sources:s.additional_sources});}).join('')}</div><details class="context-details" id="support-records"><summary>${et("更多现场与组织声援")}</summary><div><div class="card-grid">${records.map(record).join('')}</div></div></details></section>`;
      return intro(thanks.title,thanks.subtitle)+viewNav+activitiesSection()+toolkit+community;
    }

    function timelinePage() {
      const t=data.timeline,f=t.follow_up;
      const actionLinks=items=>`<div class="progress-links">${(items||[]).map(x=>x.href?`<a href="${esc(x.href)}">${et(x.label)} →</a>`:sourceLink(x.url,x.label+' ↗')).join('')}</div>`;
      const todayNY=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
      const upcoming=`<section class="next-events" aria-labelledby="next-events-title"><header class="progress-heading"><h3 id="next-events-title">${et("下一次开庭")}</h3></header><div class="next-event-grid">${f.next_events.map(e=>`<article class="next-event" id="${esc(e.id)}"><p class="next-date">${locale==='zh-Hans'?esc(e.date_label):et('{date} · 目前公布庭期',{date:window.CivicI18n.formatDate(e.scheduled_date,{year:'numeric',month:'short',day:'numeric'})})}</p>${e.scheduled_date<todayNY?`<p class="date-elapsed">${et("日期已过，后续结果待确认")}</p>`:''}<h4>${esc(e.title)}</h4><p>${esc(e.detail)}</p><p class="watch-for"><strong>${et("重点看")}</strong>${esc(e.watch_for)}</p>${actionLinks(e.links)}</article>`).join('')}</div></section>`;
      const cases=`<section class="case-progress" aria-labelledby="case-progress-title"><header class="progress-heading"><h3 id="case-progress-title">${et("三名涉案者，分别跟进")}</h3><p>${esc(f.summary)}</p><time datetime="${esc(f.checked_at)}">${locale==='zh-Hans'?esc(f.as_of):et('截至 {time}',{time:observedTime(f.checked_at,f.as_of)})}</time></header><div class="case-track-list">${f.cases.map(c=>`<article class="case-track" id="${esc(c.id)}"><header><h4>${esc(c.title)}</h4><span class="progress-label">${et(c.status_label)}</span></header><div><p class="progress-caption">${et("目前进展")}</p><p>${esc(c.current)}</p></div><div><p class="progress-caption">${et("下一步盯什么")}</p><p>${esc(c.next_step)}</p>${actionLinks(c.links)}</div></article>`).join('')}</div><details class="context-details"><summary>${et("为什么开过庭，还不等于审结？")}</summary><div><p>${esc(f.process_note)}</p>${sources(f.process_sources)}</div></details></section>`;
      const demands=`<section class="demand-progress" id="demands-now" aria-labelledby="demand-progress-title"><header class="progress-heading"><h3 id="demand-progress-title">${et("联署与诉求，哪些要继续、哪些要调整？")}</h3><p>${et("联署仍开放，不代表原文每项要求都仍适用于当前阶段。先看案件进展，再选择行动。")}</p></header><div class="demand-progress-grid">${f.demands.map(d=>`<article class="demand-update"><span class="progress-label">${et(d.status_label)}</span><h4>${et(d.title)}</h4><p>${esc(d.detail)}</p>${actionLinks(d.links)}</article>`).join('')}</div></section>`;
      const events=t.groups.flatMap(g=>g.events.filter(event=>!event.planned_event).map(event=>({...event,category:g.title})));
      const days=[...new Map(events.map(e=>[e.sort_date+'|'+e.date_label,{date:e.date_label,sort:e.sort_date}])).values()].sort((a,b)=>b.sort.localeCompare(a.sort));
      const history=days.map(({date,sort})=>`<section class="timeline-day"><h3 class="timeline-date">${esc(date)}</h3><div class="timeline-entries">${events.filter(e=>e.date_label===date&&e.sort_date===sort).map(ev=>`<article class="timeline-event" id="${esc(ev.id)}"><p class="event-category">${et(ev.category)}</p><h4>${esc(ev.title)}</h4><p>${esc(ev.detail)}</p>${ev.follow_up_event_id?`<p class="event-follow-up"><a href="#${esc(ev.follow_up_event_id)}">${et("查看后续进展 →")}</a></p>`:''}<div class="source-row">${sourceLink(ev.source_url,ev.source_label||'来源 ↗',ev.id)}${(ev.additional_sources||[]).map(x=>sourceLink(x.url,x.label)).join('')}</div></article>`).join('')}</div></section>`).join('');
      return intro(t.title,t.context)+`<div class="case-timeline-layout"><div class="follow-up-column" aria-label="${et("案件后续跟进")}">${upcoming}${cases}${demands}<aside class="next-page"><h3>${et("把后续追问交给对应责任方")}</h3><a href="literacy.html" class="button button-green">${et("联系渠道与中英参考文案")}</a></aside></div><section class="past-progress" id="history" aria-labelledby="history-title"><header class="progress-heading"><h3 id="history-title">${et("过去时间线")}</h3><p>${et("最新在前，按日期查看事件与后续变化。")}</p></header><div class="timeline-list">${history}</div><details class="context-details evidence-details"><summary>${et("相关影像")}</summary><div class="evidence-strip"><figure><img loading="lazy" src="assets/jacky.jpg" width="640" height="360" alt="${et("梁杰才生前照")}"><figcaption>${et("生前照：Jimmy Wu / ABC")}</figcaption></figure><figure><img loading="lazy" src="assets/incident.jpg" width="640" height="640" alt="${et("地铁站袭击画面")}"><figcaption>${et("地铁站袭击画面")}</figcaption></figure></div></details></section></div>`;
    }

    function petitionsPage() {
      const p=data.petitions;
      const labels=new Map(p.categories.map(c=>[c.id,c.label]));
      const petitions=[...approvedPetitions].sort((a,b)=>(Number.isFinite(b.signature_count)?b.signature_count:-1)-(Number.isFinite(a.signature_count)?a.signature_count:-1));
      const filters=[{id:'all',label:'全部联署'},...p.categories].map(c=>`<button type="button" class="post-filter" data-petition-filter="${esc(c.id)}" aria-pressed="${c.id==='all'}" aria-controls="petition-list">${et(c.label)}</button>`).join('');
      const dateLabel=value=>{
        const match=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
        return match?new Intl.DateTimeFormat(locale,{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00Z`)):'';
      };
      const petitionCard=item=>{
        const hasCount=Number.isFinite(item.signature_count);
        const published=dateLabel(item.published_date);
        const time=hasCount&&item.signatures_checked_at?`<time datetime="${esc(item.signatures_checked_at)}">${et('截至 {time}',{time:observedTime(item.signatures_checked_at,item.signature_as_of||dateLabel(item.signatures_checked_at))})}</time>`:'';
        const cta=item.status==='open'?'查看并签署 ↗':'查看请愿 ↗';
        return `<article class="petition-card" id="${esc(item.id)}" data-petition-id="${esc(item.id)}" data-categories="${esc(item.category_ids.join(' '))}">
          <div class="post-categories" aria-label="${et("联署诉求")}">${item.category_ids.map(id=>`<span class="post-category">${et(labels.get(id)||id)}</span>`).join('')}</div>
          <h3>${esc(item.title)}</h3><p class="petition-summary">${esc(item.summary)}</p>
          <dl class="petition-parties"><div><dt>${et("发起者")}</dt><dd>${esc(item.organizer)}</dd></div><div><dt>${et("诉求对象")}</dt><dd>${esc(item.recipient)}</dd></div></dl>
          ${item.relevance?`<div class="petition-relevance"><strong>${et(item.relevance.label)}</strong><p>${esc(item.relevance.detail)}</p><a href="timeline.html#demands-now">${et("案件进展与诉求变化 →")}</a></div>`:''}
          ${item.progress?`<div class="petition-progress"><p>${esc(item.progress.text)}</p>${sourceLink(item.progress.url,'查看发起人更新 ↗',item.id)}</div>`:''}
          <div class="petition-support"><p>${hasCount?`<strong>${item.signature_count.toLocaleString(locale)}</strong> ${et('人签名')}`:et(item.signature_count_status==='not_publicly_displayed'?'未公开签名人数':'签名数见请愿页')}</p>${Number.isFinite(item.signature_goal)?`<p>${et('目标签名：{count}',{count:item.signature_goal.toLocaleString(locale)})}${hasCount&&item.signature_count>=item.signature_goal?` · ${et('已达签名目标')}`:''}</p>`:''}${time}</div>
          ${item.signing_note?`<p class="petition-signing-note">${esc(item.signing_note)}</p>`:''}
          ${item.additional_signing_urls?.length?`<div class="source-row">${item.additional_signing_urls.map(s=>sourceLink(s.url,s.label,item.id)).join('')}</div>`:''}
          <div class="petition-footer"><p class="petition-status">${esc(item.platform)} · ${et(item.status_label)}${published?`<span>${et('发起于 {date}',{date:published})}</span>`:''}</p>${allowedSource(item.url)?`<a class="button button-green" href="${esc(item.url)}" target="_blank" rel="noopener" data-track="petition_click" data-item-id="${esc(item.id)}">${et(cta)}</a>`:''}</div>
        </article>`;
      };
      const contacts=p.contacts?.length?`<section class="petition-contacts" aria-labelledby="petition-contact-title"><div class="section-intro"><h3 id="petition-contact-title">${et(p.contact_title)}</h3>${p.contact_subtitle?`<p>${et(p.contact_subtitle)}</p>`:''}</div><div class="contact-grid">${p.contacts.map(c=>`<article class="contact-card"><h4>${esc(c.name)}</h4><p>${esc(c.detail)}</p><div class="source-row">${sourceLink(c.url,c.label,c.id)}</div></article>`).join('')}</div></section>`:'';
      return intro(p.title,p.subtitle)+`<section id="petitions"><div class="post-filters" role="group" aria-label="${et("按诉求筛选联署")}">${filters}</div><div class="post-tools"><p class="post-count" id="petition-count" role="status" aria-live="polite" aria-atomic="true"></p></div><div class="card-grid petition-grid" id="petition-list" aria-describedby="petition-count">${petitions.map(petitionCard).join('')}</div></section>`+contacts+`<p class="contact-guide-link"><a href="literacy.html">${et("更多联系渠道与可复制的中英文参考文案 →")}</a></p>`;
    }

    function literacyPage() {
      const l=data.literacy,m=data.milestones_context,d=l.district_guide;
      const contactLine=id=>{
        const c=actionContacts.get(id);if(!c)return '';
        return `<li><div class="contact-entry">${sourceLink(c.url,c.label,c.id)}${c.value?`<button class="copy-contact" type="button" data-copy-contact="${esc(c.id)}" aria-label="${et('复制{label}',{label:tr(c.label)})}">${et(c.type==='postal'?'复制邮寄地址':c.type==='email'?'复制邮箱':'复制电话')}</button>`:''}</div>${c.type==='postal'?`<address class="postal-address" lang="en">${esc(c.value)}</address>`:''}<p>${esc(c.scope)}</p></li>`;
      };
      let actionNumber=0;
      const actionBlock=id=>{
        const a=actionTemplates.get(id);if(!a)return '';
        const key=esc(a.id)+'-'+(++actionNumber);
        return `<section class="action-block" id="action-${key}" aria-labelledby="action-title-${key}"><h5 id="action-title-${key}">${et(a.title)}</h5><ul class="action-contacts">${a.contact_ids.map(contactLine).join('')}</ul>${a.format_note?`<p class="action-hint">${et(a.format_note)}</p>`:''}<div class="action-copy-buttons">${[['zh','复制中文正文'],['en','Copy English']].map(([lang,label])=>`<button type="button" class="copy-action" data-copy-action="${esc(a.id)}" data-language="${lang}" aria-label="${et(a.title)}：${et(label)}">${et(label)}</button>`).join('')}</div><p class="copy-status" role="status" aria-live="polite" aria-atomic="true"></p><details class="template-preview"><summary>${et("查看中英文模板")}</summary>${[['zh','中文'],['en','English']].map(([lang,label])=>`<div class="template-language" lang="${lang==='zh'?'zh-Hans':'en'}"><h6>${et(label)}</h6><div class="template-subject"><p><span>${et("邮件主题")}</span>${esc(a.templates[lang].subject)}</p><button type="button" class="copy-subject" data-copy-action="${esc(a.id)}" data-language="${lang}" data-part="subject" aria-label="${et(a.title)}：${et(lang==='zh'?'复制中文主题':'复制英文主题')}">${et("复制主题")}</button></div><p class="template-body">${esc(a.templates[lang].body)}</p></div>`).join('')}</details></section>`;
      };
      const itemCard=i=>`<article class="literacy-card" id="${esc(i.id)}"><h4>${esc(i.name)}</h4><p class="people">${esc(i.people)}</p><dl><div><dt>${et(i.role_label||'负责什么')}</dt><dd>${esc(i.role)}</dd></div><div><dt>${et("可以要求")}</dt><dd>${esc(i.ask)}</dd></div></dl>${(i.action_ids||[]).map(actionBlock).join('')}${i.special_action_ids?.length?`<details class="context-details specialized-actions"${i.special_action_anchor?` id="${esc(i.special_action_anchor)}"`:""}><summary>${et(i.special_action_label||'具体服务问题与投诉')}</summary><div>${i.special_action_ids.map(actionBlock).join('')}</div></details>`:''}<details class="context-details"><summary>${et(i.limit_label||'职责边界')}</summary><div><p>${esc(i.limit)}</p>${i.policy_detail?`<p>${esc(i.policy_detail)}</p>`:''}${sources(i.sources)}</div></details></article>`;
      const groups=items=>items.map(g=>`<section class="literacy-group"><div class="group-title"><h3>${et(g.title)}</h3></div><div class="literacy-grid">${g.items.map(itemCard).join('')}</div></section>`).join('');
      const districts=d?.items?.length?`<details class="context-details district-details" id="station-representatives"><summary>${et(d.title)}：${et('联系对应代表')}</summary><div class="district-guide"><p class="district-note">${esc(d.intro)}</p><div class="district-grid">${d.items.map(i=>`<article class="district-card" id="${esc(i.id)}"><span class="district-level">${et(i.level)}</span><h4>${esc(Array.isArray(i.names)?i.names.join(' · '):i.names)}</h4><p class="district-relation">${esc(i.relation)}</p><p class="district-ask"><strong>${et("可以要求")}</strong>${esc(i.ask)}</p>${(i.action_ids||[]).map(actionBlock).join('')}</article>`).join('')}</div>${d.other_districts?`<p class="district-note"><strong>${et(d.other_districts.title)}</strong> ${esc(d.other_districts.detail)}</p>`:''}<p class="district-note">${esc(d.note)}</p><p class="district-as-of">${esc(d.as_of)}</p></div></details>`:'';
      const stateGuide=l.state_action_guide;
      const stateGuideMarkup=stateGuide?`<section class="state-action-guide" id="new-york-next-steps" aria-labelledby="state-action-title"><header><h3 id="state-action-title">${et(stateGuide.title)}</h3><p>${et(stateGuide.intro)}</p></header><div class="state-action-grid">${stateGuide.cards.map(card=>{
        const postal=actionContacts.get(card.postal_contact_id);
        return `<article class="state-guide-card${postal?' action-block':''}" id="${esc(card.id)}"><h4>${et(card.title)}</h4>${(card.paragraphs||[]).map(p=>`<p>${et(p)}</p>`).join('')}${card.bullets?.length?`<ul>${card.bullets.map(p=>`<li>${et(p)}</li>`).join('')}</ul>`:''}${postal?`<div class="guide-postal"><p class="guide-address-label">${et(postal.label)}</p><address class="postal-address" lang="en">${esc(postal.value)}</address><button type="button" class="copy-contact" data-copy-contact="${esc(postal.id)}">${et('复制邮寄地址')}</button><p class="copy-status" role="status" aria-live="polite" aria-atomic="true"></p></div>`:''}${card.note?`<p class="guide-note">${et(card.note)}</p>`:''}${sources(card.links)}${card.internal_links?.length?`<div class="source-row">${card.internal_links.map(link=>`<a href="${esc(link.href)}" data-track="section_click" data-item-id="${esc(card.id)}">${et(link.label)}</a>`).join('')}</div>`:''}</article>`;
      }).join('')}</div></section>`:'';
      const routes=[['政府回应与安全计划','市府 · NYPD · MTA','city-government'],['司法与家属保障','检方 · 法院 · 援助机构','brooklyn-da'],['立法与选区代表','州议会 · 国会议员','state-legislature'],['报道更正与持续追踪','媒体编辑部','media-responsibility']];
      const appendix=`<details class="context-details action-appendix" id="milestones"><summary>${et("附录：继续跟进的政府行动")}</summary><div><aside class="note-box official-note"><h3>${et("已公开提出的诉求")}</h3><p>${esc(m.public_demands)}</p><p class="boundary-note">${esc(m.boundary_note)}</p></aside><div class="milestone-list">${data.milestones.map(x=>`<article class="milestone"><header><h3>${esc(x.title)}</h3><p class="owner">${esc(x.owner)}</p></header><div><p class="label">${et("具体要求")}</p><p>${esc(x.ask)}</p></div><div><p class="label">${et("怎样知道有进展")}</p><p>${esc(x.proof)}</p><div class="source-row">${sourceLink(x.source_url,'依据',x.id)}${(x.additional_sources||[]).filter(s=>s.url!==x.source_url).map(s=>sourceLink(s.url,s.label)).join('')}</div></div></article>`).join('')}</div></div></details>`;
      return intro(l.title,l.subtitle)+`<nav class="action-parts" aria-label="${et("两类责任方")}"><a href="#public-responsibility" data-track="section_click" data-item-id="public-responsibility"><span>01</span><strong>${et("公共机构与民选官员")}</strong><small>${et("理解职责 · 提出要求 · 跟进落实")}</small></a><a href="#media-responsibility" data-track="section_click" data-item-id="media-responsibility"><span>02</span><strong>${et("媒体与其他相关机构")}</strong><small>${et("要求更正 · 持续报道 · 寻求协助")}</small></a></nav><p class="action-instructions">${et(l.action_instructions)}</p><nav class="literacy-directory" aria-label="${et("按诉求寻找责任方")}">${routes.map(([ask,who,id])=>`<a href="#${id}" data-track="section_click" data-item-id="${id}"><strong>${et(ask)}</strong><span>${et(who)}</span></a>`).join('')}</nav><section class="responsibility-part" id="public-responsibility"><header class="responsibility-heading"><span>01</span><div><h2>${et("公共机构与民选官员")}</h2><p>${et("了解他们应当做什么，通过对应渠道要求明确答复和落实进度。")}</p></div></header>${stateGuideMarkup}${groups(l.groups)}${districts}</section><section class="responsibility-part" id="media-responsibility"><header class="responsibility-heading"><span>02</span><div><h2>${et("媒体与其他相关机构")}</h2><p>${et("向具体编辑部追问报道，向相关服务机构寻求协助。")}</p></div></header>${groups(l.other_groups)}</section>`+appendix;
    }

    function dignityPage() {
      const d=data.dignity;
      const byViews=(a,b)=>(b.metrics_snapshot?.views??-1)-(a.metrics_snapshot?.views??-1);
      const publicationTime=c=>c.published_precision==='date'
        ? `<time datetime="${esc(c.published_date)}">${et(c.published_label||c.published_date)}</time>`
        : `<time datetime="${esc(c.published_at)}">${esc(observedTime(c.published_at,c.published_label))}</time>`;
      const rebuttals=c=>c.rebuttals?.length?`<section class="dignity-rebuttals" aria-labelledby="rebuttals-${esc(c.id)}"><h4 id="rebuttals-${esc(c.id)}">${et('精选反驳')}</h4>${[...c.rebuttals].sort(byViews).map(r=>`<article class="dignity-rebuttal"><header><h5>${et(r.author_label)}</h5><p>${et(r.role)}</p></header><blockquote lang="zh-Hans" cite="${esc(r.url)}">${esc(r.excerpt_zh)}</blockquote><p class="dignity-excerpt-original"><q lang="${esc(r.original_language)}">${esc(r.excerpt_original)}</q></p><div class="dignity-rebuttal-meta"><p>${et('发布于')} <time datetime="${esc(r.published_at)}">${esc(observedTime(r.published_at,r.published_label))}</time></p>${r.metrics_snapshot.views!==null?`<p>${et('约 {count} 浏览',{count:r.metrics_snapshot.views.toLocaleString()})} · ${et('截至 {time}',{time:observedTime(r.metrics_snapshot.checked_at,r.metrics_label)})}</p>`:''}</div>${sources([{label:'反驳原帖 ↗',url:r.url}])}</article>`).join('')}</section>`:'';
      const cards=[...d.cases].sort(byViews).map(c=>`<article class="post-card dignity-post" id="${esc(c.id)}" aria-labelledby="case-title-${esc(c.id)}">
        <div class="dignity-share"><button type="button" class="button button-green copy-case-link" data-copy-case-link="${esc(c.id)}" aria-label="${et('复制{author}这条内容的链接',{author:c.author})}">${et('复制链接转发')}</button><p class="copy-status" role="status" aria-live="polite" aria-atomic="true"></p><input class="share-link-fallback" type="text" readonly hidden aria-label="${et('分享链接')}"></div>
        <header class="dignity-author"><span class="dignity-avatar" style="--portrait-zoom:${c.portrait.zoom||1};--portrait-focus:${esc(c.portrait.focus||'50% 50%')}"><img src="${esc(c.portrait.src)}" alt="${esc(c.author)}" width="112" height="112" loading="lazy"></span><div><p class="poster-name">${esc(c.author)}</p><p class="poster-role">${et(c.role)}</p><p class="dignity-photo-credit">${et(c.portrait.caption)}<br><a href="${esc(c.portrait.source_url)}" target="_blank" rel="noopener noreferrer">${esc(c.portrait.credit)}</a></p></div></header>
        <div class="post-categories">${c.tags.map(tag=>`<span class="post-category">${et(tag)}</span>`).join('')}</div>
        <h3 class="ask" id="case-title-${esc(c.id)}">${et('反歧视反污蔑：{title}',{title:tr(c.card_title)})}</h3>
        <div class="dignity-translation"><p class="dignity-quote-attribution">${et(c.quote_label||'原帖中文翻译（截图节选）')}</p><blockquote class="dignity-original-quote" lang="zh-Hans" cite="${esc(c.url)}">${esc(c.quote_zh)}</blockquote></div>
        ${c.context_note?`<p>${et(c.context_note)}</p>`:''}
        ${c.context_sources?.length?sources(c.context_sources):''}
        <p class="dignity-published">${et('发布于')} ${publicationTime(c)}</p>
        <div class="post-meta"><span class="views">${c.metrics_snapshot.views!==null?et('约 {count} 浏览',{count:c.metrics_snapshot.views.toLocaleString()}):''}</span><div class="card-actions">${sourceLink(c.url,'争议原帖 ↗',c.id)}</div></div>
        ${c.metrics_snapshot.views!==null?`<p class="dignity-count-time">${et('浏览量截至')} <time datetime="${esc(c.metrics_snapshot.checked_at)}">${esc(observedTime(c.metrics_snapshot.checked_at,c.metrics_label))}</time></p>`:''}
        ${c.later_original_summary?`<div class="dignity-followup"><strong>${et('同一原帖中的其他指控')}</strong><p>${et(c.later_original_summary)}</p>${sources([{label:'争议原帖 ↗',url:c.url}])}</div>`:''}
        ${c.followup?`<div class="dignity-followup"><strong>${et('作者本人跟帖')}</strong><p>${et(c.followup_summary)}</p>${sources([{label:'作者本人跟帖 ↗',url:c.followup.url}])}</div>`:''}
        ${c.author_followups?.length?`<section class="dignity-followup"><h4>${et('作者后续原帖')}</h4>${[...c.author_followups].sort(byViews).map(f=>`<div class="dignity-rebuttal"><p>${et(f.summary)}</p><p>${et('发布于')} <time datetime="${esc(f.published_at)}">${esc(observedTime(f.published_at,f.published_label))}</time></p>${Number.isFinite(f.metrics_snapshot?.views)?`<p>${et('约 {count} 浏览',{count:f.metrics_snapshot.views.toLocaleString()})} · ${et('截至 {time}',{time:observedTime(f.metrics_snapshot.checked_at,f.metrics_label)})}</p>`:''}${sources([{label:'作者后续原帖 ↗',url:f.url}])}</div>`).join('')}</section>`:''}
        ${rebuttals(c)}
      </article>`).join('');
      return intro(d.title,d.subtitle)+`<div class="post-tools"><p class="post-count">${et('显示全部 {count} 条帖子',{count:d.cases.length})}</p><span class="post-count">${et('浏览量优先')}</span></div><div class="card-grid dignity-grid">${cards}</div>`;
    }

    function mediaPage() {
      const coverage=data.media_coverage,m=data.context_notes.media,c=m.procedure_correction;
      const correction=`<details class="context-details media-context"><summary>${et("CNN 程序表述：一项可核对的更正要求")}</summary><div><p>${esc(c.detail)}</p><p>${esc(c.ask)}</p>${sources(c.sources)}<p>${esc(m.evaluation)}</p></div></details>`;
      return intro(coverage.title,coverage.subtitle)+coverage.groups.map(g=>`<section class="coverage-group"><div class="group-title"><h3>${et(g.title)}</h3></div><div class="card-grid">${g.articles.map(a=>`<article class="coverage-card" id="${esc(a.id)}"><div class="coverage-meta"><strong>${esc(a.outlet)}</strong><span>${et(a.kind)}${a.date_label?' · '+esc(a.date_label):''}</span></div><h4>${et(a.title)}</h4><p>${esc(a.summary)}</p><div class="source-row">${sourceLink(a.url,a.kind==='评论'?'阅读评论':a.kind==='现场发言'?'观看现场录像':a.kind==='X 报道帖'?'查看报道原帖':'阅读报道',a.id)}</div></article>`).join('')}</div></section>`).join('')+correction+`<aside class="next-page"><h3>${et("对媒体的具体追问")}</h3><p>${et("围绕措辞、事实更正与编辑标准，选择值得转发的 X 帖子。")}</p><a class="button button-green" href="index.html#filter-media">${et("查看媒体问责帖子")}</a></aside>`;
    }
    const renderPage={share:sharePage,thanks:thanksPage,petitions:petitionsPage,media:mediaPage,timeline:timelinePage,literacy:literacyPage,dignity:dignityPage};
    document.getElementById('page-content').innerHTML=(renderPage[page]||sharePage)();
    if(page==='share') {
      const cards=[...document.querySelectorAll('#post-list > .post-card')];
      const buttons=[...document.querySelectorAll('[data-post-filter]')];
      const count=document.getElementById('post-count');
      setShareFilter=(filter,{updateHash=false,trackEvent=false}={})=>{
        const option=filterOptions.find(f=>f.id===filter);
        if(!option)return;
        activeFilter=filter;
        const ranked=(filter==='all'?orderedPostIds:categories.get(filter)?.post_ids||[]).filter(id=>!communityPostIds.has(id));
        const visibleIds=sortedIds(ranked);
        const visibleSet=new Set(visibleIds);
        reorderCards(document.getElementById('post-list'),[...visibleIds,...orderedPostIds.filter(id=>!visibleSet.has(id))]);
        let visible=0;
        cards.forEach(card=>{
          card.hidden=filter!=='all'&&!membership.get(card.dataset.postId)?.has(filter);
          if(!card.hidden)visible++;
        });
        buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.postFilter===filter)));
        const orderLabel=sortMode==='views'?'浏览量优先':'默认排序';
        count.textContent=(filter==='all'?tr('全部 {count} 条',{count:visible}):tr('{category} · {count} 条',{category:tr(option.label),count:visible}))+' · '+tr(orderLabel);
        if(updateHash)history.replaceState(null,'',filter==='all'?'#posts':'#filter-'+filter);
        if(trackEvent)track('filter_click',{filter_id:filter,visible_count:visible,total_count:cards.length});
      };
      setShareFilter('all');
    }
    if(page==='thanks') {
      setThanksView=async (view,{anchor='',scroll=false}={})=>{
        document.querySelectorAll('[data-thanks-panel]').forEach(panel=>{panel.hidden=panel.dataset.thanksPanel!==view;});
        document.querySelectorAll('[data-thanks-view]').forEach(link=>{
          if(link.dataset.thanksView===view)link.setAttribute('aria-current','true');else link.removeAttribute('aria-current');
        });
        if(view==='toolkit') {
          await window.mountCivicToolkit?.();
          if(scroll&&document.querySelector('[data-thanks-view="toolkit"]')?.hasAttribute('aria-current'))document.getElementById(!anchor||anchor==='toolkit'?'community-view-nav':anchor)?.scrollIntoView({behavior:'instant'});
        }
      };
      document.querySelectorAll('[data-thanks-view]').forEach(link=>link.addEventListener('click',()=>track('section_click',{section:'community-'+link.dataset.thanksView})));
      const selectCity=city=>{
        const counts={scheduled:0,planning:0,completed:0,cancelled:0};
        document.querySelectorAll('[data-event-id]').forEach(el=>{el.hidden=city!=='all'&&el.dataset.eventCity!==city;if(!el.hidden)counts[el.dataset.eventStatus]++;});
        document.querySelectorAll('[data-city-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.cityFilter===city)));
        document.querySelectorAll('.local-event-group').forEach(group=>{group.querySelector('.event-empty').hidden=!!group.querySelector('[data-event-id]:not([hidden])');});
        const pastCount=document.querySelectorAll('#past-rallies [data-event-id]:not([hidden])').length;
        document.querySelector('#past-rallies>summary').textContent=tr('已举行活动 · {count} 场',{count:pastCount});
        document.getElementById('activity-count').textContent=tr('{scheduled} 场已公告 · {planning} 项组织中 · {completed} 场已举行',{scheduled:counts.scheduled,planning:counts.planning,completed:counts.completed})+(counts.cancelled?' · '+tr('{count} 场已取消',{count:counts.cancelled}):'');
      };
      document.querySelectorAll('[data-city-filter]').forEach(button=>button.addEventListener('click',()=>{selectCity(button.dataset.cityFilter);track('filter_click',{filter_id:'activity-city-'+button.dataset.cityFilter});}));
      selectCity('all');
      setCommunityFilter=(filter,{updateHash=false,trackEvent=false}={})=>{
        const group=communityGroups.find(g=>g.id===filter);
        if(filter!=='all'&&!group)return;
        activeFilter=filter;
        const selected=new Set(filter==='all'?recommendedSupporters:group.supporter_ids);
        const ranked=sortedIds(recommendedSupporters.filter(id=>supporters.get(id).post_id),id=>supporters.get(id).post_id);
        reorderCards(document.getElementById('supporter-list'),ranked.map(id=>supporters.get(id).post_id));
        let visible=0,recordCount=0;
        recommendedSupporters.forEach(id=>{
          const s=supporters.get(id);
          const el=s.post_id?document.querySelector(`#supporter-list [data-post-id="${s.post_id}"]`):document.querySelector(`#support-records [data-supporter-id="${s.id}"]`);
          el.hidden=!selected.has(id);
          if(!el.hidden){if(s.post_id)visible++;else recordCount++;}
        });
        document.querySelectorAll('[data-community-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.communityFilter===filter)));
        document.getElementById('thanks-order').textContent=tr('{category} · {count} 条原帖 · {order}',{category:tr(filter==='all'?'全部':group.title),count:visible,order:tr(sortMode==='views'?'浏览量优先':'综合推荐')});
        document.getElementById('support-records').hidden=recordCount===0;
        if(updateHash)history.replaceState(null,'',filter==='all'?'#community-posts':'#community-'+filter);
        if(trackEvent)track('filter_click',{filter_id:'community-'+filter,visible_count:visible});
      };
      document.querySelectorAll('[data-community-filter]').forEach(button=>button.addEventListener('click',()=>setCommunityFilter(button.dataset.communityFilter,{updateHash:true,trackEvent:true})));
      setCommunityFilter('all');
    }
    if(page==='petitions') {
      const cards=[...document.querySelectorAll('[data-petition-id]')];
      setPetitionFilter=(filter,{updateHash=false,trackEvent=false}={})=>{
        const category=data.petitions.categories.find(c=>c.id===filter);
        if(filter!=='all'&&!category)return;
        let visible=0;
        cards.forEach(card=>{card.hidden=filter!=='all'&&!card.dataset.categories.split(' ').includes(filter);if(!card.hidden)visible++;});
        document.querySelectorAll('[data-petition-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.petitionFilter===filter)));
        document.getElementById('petition-count').textContent=tr('{category} · {count} 项 · 签名人数优先',{category:tr(filter==='all'?'全部联署':category.label),count:visible});
        if(updateHash)history.replaceState(null,'','#petition-'+filter);
        if(trackEvent)track('filter_click',{filter_id:'petition-'+filter,visible_count:visible});
      };
      setPetitionFilter('all');
    }
    document.getElementById('post-sort')?.addEventListener('change',event=>{
      sortMode=event.target.value==='views'?'views':page==='share'?'default':'recommended';
      if(page==='share')setShareFilter(activeFilter);
      if(page==='thanks')setCommunityFilter(activeFilter);
      track('sort_change',{sort_mode:sortMode,filter_id:activeFilter});
    });
  }

  fetch('site-data.json?check='+Math.floor(Date.now()/180000)+(contentVersion?'&v='+encodeURIComponent(contentVersion):''),{cache:'no-store'})
    .then(response=>{if(!response.ok)throw new Error('Content unavailable');return response.json();})
    .then(data=>{
      render(data);
      document.getElementById('loading').hidden=true;
      followHash({scroll:true});
    }).catch(()=>{
      document.getElementById('loading').innerHTML=`<div class="error-box">${et("内容暂时无法载入，请刷新页面重试。")}</div>`;
    });
})();
