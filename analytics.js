'use strict';

(() => {
  // Legacy hooks also cover copies, filters and previews. Keep them inert;
  // this module alone records the explicitly requested link interactions.
  window.civicTrack=()=>{};
  if(document.body.dataset.page==='share'&&['#thanks','#filter-thanks','#timeline','#milestones'].includes(location.hash))return;
  const id=window.CIVIC_ANALYTICS?.measurementId||'';
  const local=['','localhost','127.0.0.1','[::1]','::1'].includes(location.hostname)||location.hostname.endsWith('.localhost');
  const enabled=/^G-[A-Z0-9]+$/.test(id)&&!local;
  if(!enabled)return;
  window.dataLayer=window.dataLayer||[];
  window.gtag=function(){window.dataLayer.push(arguments);};
  let referrer='';
  try{referrer=document.referrer?new URL(document.referrer).origin:'';}catch{}
  const pageId=document.body.dataset.page||'share';
  const pagePath=location.pathname.replace(/\/index\.html$/,'/');
  const page={page_title:document.title,page_location:location.origin+pagePath,page_referrer:referrer};
  window.gtag('js',new Date());
  window.gtag('config',id,{...page,send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false});
  window.gtag('event','page_view',{...page,page_id:pageId});
  function recordLink(event){
    if(event.defaultPrevented||(event.type==='auxclick'?event.button!==1:event.button!==0))return;
    const link=event.target?.closest?.('a[href]');
    if(!link)return;
    let url;
    try{url=new URL(link.href,location.href);}catch{return;}
    if(!['http:','https:'].includes(url.protocol))return;
    const host=url.hostname.toLowerCase();
    const post=['x.com','www.x.com','twitter.com','www.twitter.com'].includes(host)&&url.pathname.match(/^\/[^/]+\/status\/(\d+)(?:\/|$)/);
    let name,details={};
    if(['gofund.me','gofundme.com','www.gofundme.com'].includes(host)){
      name='gofundme_click';
    }else if(post){
      // Prefix snowflake IDs so GA custom dimensions keep all digits as text.
      name='post_click';details.post_id='x_'+post[1];
      // Photo/video suffixes and query parameters do not identify another post.
      url=new URL('https://x.com/i/status/'+post[1]);
    }else if(link.dataset.track==='petition_click'&&link.dataset.itemId){
      name='petition_click';details.petition_id=link.dataset.itemId;
    }else if(url.origin===location.origin&&link.closest('.page-nav')&&['share','thanks','petitions','timeline','literacy','dignity','media'].includes(link.dataset.destination)){
      name='tab_click';details.tab_id=link.dataset.destination;details.link_position='main_tabs';
    }else if(url.origin===location.origin&&['activities','community','toolkit'].includes(link.dataset.thanksView)){
      name='tab_click';details.tab_id=link.dataset.thanksView;details.link_position='community_tabs';
    }else return;
    window.gtag('event',name,{
      ...page,page_id:pageId,...details,
      link_url:url.origin+url.pathname,
      link_position:details.link_position||(link.closest('.hero')?'header':link.closest('.post-card')?'post_card':link.closest('.petition-card')?'petition_card':'content'),
      send_to:id
    });
  }
  document.addEventListener('click',recordLink);
  document.addEventListener('auxclick',recordLink);
  const script=document.createElement('script');
  script.async=true;script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);
  document.head.append(script);
  const note=document.getElementById('analytics-note');
  if(note){
    const message='本网站使用 Google Analytics 统计页面访问及导航、联署、原帖和 GoFundMe 链接点击。';
    note.setAttribute('data-i18n',message);
    note.textContent=window.CivicI18n?.t(message)||message;
    note.hidden=false;
  }
})();
