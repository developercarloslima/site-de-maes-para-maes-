/**
 * Colo de Mãe — Meta Pixel and Cakto attribution
 *
 * The landing page owns PageView, ViewContent and separate funnel-click custom events.
 * PageView and ViewContent on page load unless the visitor previously opted out.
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
  const consentState=getConsent();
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

  // PageView counts on page load unless the visitor previously declined.
  // There is no cookie banner; existing opt-outs remain respected.
  function startPixel(){
    if(started||consentState==='rejected')return;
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
    window.fbq('track','PageView');
  }

  // ViewContent follows PageView's page-load flow, once per load.
  // Respect any stored rejection of Meta tracking.
  function trackOfferOnce(){
    if(contentTracked||consentState==='rejected')return;
    startPixel();
    if(!window.fbq)return;
    contentTracked=true;
    window.fbq('track','ViewContent',{
      content_name:config.productName||'Colo de Mãe + 3 Bônus',
      content_type:'product',
      value:Number(config.price||29.90),
      currency:'BRL'
    });
  }

  // Funnel events: user intent on this page, not checkout/payment events.
  // Cakto remains the only source of InitiateCheckout and Purchase.
  function recordIntent(eventName, clarityEvent, placement){
    if(consentState!=='rejected' && typeof window.fbq==='function'){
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

  if(consentState!=='rejected'){
    startPixel();
    trackOfferOnce();
  }
})();
