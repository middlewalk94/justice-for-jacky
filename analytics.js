'use strict';

(() => {
  // Keep existing UI hooks inert: only page visits are measured.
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
  const page={page_title:document.title,page_location:location.origin+location.pathname,page_referrer:referrer};
  window.gtag('js',new Date());
  window.gtag('config',id,{...page,send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false});
  window.gtag('event','page_view',page);
  const script=document.createElement('script');
  script.async=true;script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);
  document.head.append(script);
  const note=document.getElementById('analytics-note');
  if(note){
    const message='本网站使用 Google Analytics 统计访问量，不记录按钮或导航点击。';
    note.setAttribute('data-i18n',message);
    note.textContent=window.CivicI18n?.t(message)||message;
    note.hidden=false;
  }
})();
