/**
 * Colo de Mãe — Meta Pixel and Cakto attribution
 *
 * The landing page owns PageView, ViewContent and separate funnel-click custom events.
 * PageView and ViewContent use matching browser/server event IDs after optional marketing consent.
 * Cakto owns InitiateCheckout (checkout opened) and Purchase (payment approved).
 * CheckoutClick/OfferIntent are NOT checkout starts or sales.\n * Do not emit Purchase or InitiateCheckout from this page: they would duplicate
 * the checkout's native events and harm the funnel data.
 *
 * UTM and sck are carried to Cakto without requiring marketing cookies.
 * Forward Meta identifiers only for browsers with a previously recorded opt-in.
 * Whether Cakto uses these optional query parameters is not yet verified.
 * No Meta access tokens or personal customer data are stored in this script.
 */
(()=>{
  'use strict';
  const config=window.COLO_CONFIG||{};
  const consentKey='colo-de-mae-marketing-consent-v1';
  const urlParams=new URLSearchParams(window.location.search);
  const clickObservedAt=Date.now();
  let started=false;
  let contentTracked=false;

  const getConsent=()=>{try{return localStorage.getItem(consentKey)}catch{return null}};
  let consentState=getConsent();
  let capiSent=false;
  const pageId=typeof window.crypto?.randomUUID==='function'?window.crypto.randomUUID():null;
  const eventId=name=>pageId?{eventID:pageId+'-'+name}:{};
  function syncConsentCookie(){
    document.cookie=consentState==='accepted'
      ?'colo_marketing_consent=accepted; Path=/; Max-Age=15552000; SameSite=Strict; Secure'
      :'colo_marketing_consent=; Path=/; Max-Age=0; SameSite=Strict; Secure';
  }
  syncConsentCookie();
  const getCookie=name=>{
    try{
      const entry=document.cookie.split('; ').find(item=>item.startsWith(name+'='));
      return entry?decodeURIComponent(entry.slice(name.length+1)):'';
    }catch{return '';}
  };

  let referrer=null;
  try{referrer=document.referrer?new URL(document.referrer):null;}catch{/* Invalid or unavailable referrer */}
  const refParams=new URLSearchParams(referrer?.search||'');
  // Cakto supports src, sck and UTM tags. Never forward arbitrary query keys.
  const keys=new Set(['src','utm_source','utm_medium','utm_campaign','utm_content','utm_term','utm_id']);
  for(const [key] of refParams){if(key.startsWith('utm_'))keys.add(key);}
  const params={};
  for(const key of keys){
    let value=urlParams.get(key)??(key.startsWith('utm_')?refParams.get(key):null);
    if(key==='utm_source'&&!value)value=referrer?.hostname||'direto';
    if(value&&value.length<=250)params[key]=value;
  }
  const inputSck=urlParams.get('sck')||'';
  const sckValues=(inputSck.length<=600&&/^[A-Za-z0-9_.~|:-]*$/.test(inputSck)?inputSck:'').split('|').filter(Boolean);
  for(const value of Object.values(params)){
    if(value&&value.length<=100&&!sckValues.includes(value))sckValues.push(value);
  }

  // Share pseudonymous Meta attribution identifiers ONLY after consent.
  // Never fake an _fbp ID; Meta's Pixel generates it if the browser permits.
  function metaIdentifiers(){
    if(consentState!=='accepted')return {};
    const ids={};
    const fbp=getCookie('_fbp');
    if(/^fb\.[0-9]+\.\d{13}\.[A-Za-z0-9._-]+$/.test(fbp))ids.fbp=fbp;

    const storedFbc=getCookie('_fbc');
    const validStored=/^fb\.[0-9]+\.\d{13}\.[A-Za-z0-9_-]{10,500}$/.test(storedFbc);
    // Prefer the actual current click; format fbc when the matching cookie is absent.
    const clickId=urlParams.get('fbclid')||'';
    if(/^[A-Za-z0-9_-]{10,500}$/.test(clickId)){
      ids.fbclid=clickId;
      ids.fbc=validStored&&storedFbc.slice(storedFbc.lastIndexOf('.')+1)===clickId
        ?storedFbc
        :'fb.1.'+clickObservedAt+'.'+clickId;
    }else if(validStored){
      ids.fbc=storedFbc;
    }
    return ids;
  }

  function checkoutUrl(){
    if(!config.checkoutUrl||!/^https:\/\//i.test(config.checkoutUrl))return null;
    try{
      const url=new URL(config.checkoutUrl);
      if(url.hostname!=='pay.cakto.com.br')return null;
      for(const [key,value] of Object.entries(params)){
        if(!url.searchParams.has(key))url.searchParams.set(key,value);
      }
      if(!url.searchParams.has('sck')&&sckValues.length){
        url.searchParams.set('sck',sckValues.join('|').slice(0,600));
      }
      for(const [key,value] of Object.entries(metaIdentifiers())){
        url.searchParams.set(key,value);
      }
      return url.toString();
    }catch{return null;}
  }

  function decorateCheckoutLinks(){
    const href=checkoutUrl();
    if(!href)return;
    document.querySelectorAll('a[data-checkout]').forEach(link=>{
      link.href=href;
      link.target='_blank';
      link.rel='noopener noreferrer';
    });
  }
  window.coloRefreshCheckoutLinks=decorateCheckoutLinks;
  decorateCheckoutLinks();

  // Marketing measurement requires explicit permission, never a purchase prerequisite.
  function startPixel(){
    if(started||consentState!=='accepted')return;
    started=true;
    !function(f,b,e,v,n,t,s)
    {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
    n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t,s)}(window,document,'script',
    'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init',config.pixelId||'1003548796152535');
    window.fbq('consent','grant');
    window.fbq('track','PageView',{},eventId('PageView'));
  }

  // ViewContent follows PageView's page-load flow, once per load.
  // Respect any stored rejection of Meta tracking.
  function trackOfferOnce(){
    if(contentTracked||consentState!=='accepted')return;
    startPixel();
    if(!window.fbq)return;
    contentTracked=true;
    window.fbq('track','ViewContent',{
      content_name:'Colo de Mãe',
      content_type:'product',
      value:Number(config.price||29.90),
      currency:'BRL'
    },eventId('ViewContent'));
    sendServerEvents();
  }

  function sendServerEvents(){
    if(capiSent||!pageId||consentState!=='accepted')return;
    capiSent=true;
    const ids=metaIdentifiers();
    // Only the two page events are sent; no personal form or health data.
    fetch('/api/meta-events',{
      method:'POST',credentials:'same-origin',keepalive:true,
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({pageId,consent:'accepted',fbp:ids.fbp,fbc:ids.fbc})
    }).catch(()=>{});
  }

  // Funnel events: user intent on this page, not checkout/payment events.
  // Cakto remains the only source of InitiateCheckout and Purchase.
  function recordIntent(eventName, clarityEvent, placement){
    if(consentState==='accepted' && typeof window.fbq==='function'){
      window.fbq('trackCustom',eventName,{placement});
    }
    if(typeof window.clarity==='function')window.clarity('event',clarityEvent);
  }

  // Checkout links retain existing attribution and report their actual placement.
  document.querySelectorAll('a[data-checkout]').forEach((link,index)=>{
    link.addEventListener('click',()=>{
      recordIntent('CheckoutClick','checkout_click',link.dataset.checkoutPlacement || (index===0?'offer':'final_cta'));
    });
  });

  // Other CTAs just navigate to the offer section; count separately.
  document.querySelectorAll('a[href="#oferta"]').forEach(link=>{
    link.addEventListener('click',()=>{
      recordIntent('OfferIntent','offer_intent','landing');
    });
  });

  function renderPreference(){
    const panel=document.getElementById('marketing-preferences');
    if(!panel)return;
    const status=panel.querySelector('[data-marketing-status]');
    if(status)status.textContent=consentState==='accepted'?'Medição publicitária permitida.':consentState==='rejected'?'Medição publicitária desativada.':'Medição publicitária desativada até sua autorização.';
    panel.querySelectorAll('[data-marketing-choice]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.marketingChoice===consentState)));
  }
  function changePreference(value){
    if(value!=='accepted'&&value!=='rejected')return;
    consentState=value;
    try{localStorage.setItem(consentKey,value)}catch{}
    syncConsentCookie();
    if(value==='accepted'){
      if(started&&typeof window.fbq==='function')window.fbq('consent','grant');
      startPixel();trackOfferOnce();
    }else{
      if(typeof window.fbq==='function')window.fbq('consent','revoke');
      for(const name of ['_fbp','_fbc']){
        document.cookie=name+'=; Path=/; Max-Age=0; Secure; SameSite=Lax';
        document.cookie=name+'=; Domain=.metodokl.com.br; Path=/; Max-Age=0; Secure; SameSite=Lax';
      }
    }
    decorateCheckoutLinks();renderPreference();
  }
  document.querySelectorAll('[data-marketing-choice]').forEach(button=>button.addEventListener('click',()=>changePreference(button.dataset.marketingChoice)));
  renderPreference();
  if(consentState==='accepted'){startPixel();trackOfferOnce();}
})();
