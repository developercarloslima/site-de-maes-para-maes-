const { isIP } = require('node:net');
const PIXEL = '1003548796152535';
const ORIGINS = new Set(['https://www.metodokl.com.br','https://metodokl.com.br']);
const EVENT_NAMES = ['PageView','ViewContent'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
module.exports = async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({ok:false});}
  const origin=req.headers.origin;
  if(!ORIGINS.has(origin) || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))return res.status(403).json({ok:false});
  if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({ok:false});
  if(Number(req.headers['content-length']||0)>4096)return res.status(413).json({ok:false});
  if(!/(?:^|;\s*)colo_marketing_consent=accepted(?:;|$)/.test(String(req.headers.cookie||'')))return res.status(403).json({ok:false});
  let body=req.body;
  try{if(typeof body==='string')body=JSON.parse(body);}catch{return res.status(400).json({ok:false});}
  if(!body||typeof body!=='object'||body.consent!=='accepted'||!UUID.test(body.pageId||''))return res.status(400).json({ok:false});
  const token=process.env.META_CAPI_ACCESS_TOKEN;
  if(!token)return res.status(503).json({ok:false,code:'not_configured'});
  const ua=String(req.headers['user-agent']||'').slice(0,512);
  const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'').split(',')[0].trim();
  if(!ua||!isIP(ip))return res.status(400).json({ok:false});
  const user_data={client_user_agent:ua,client_ip_address:ip};
  if(typeof body.fbp==='string'&&/^fb\.[0-9]+\.\d{13}\.[A-Za-z0-9._-]{1,200}$/.test(body.fbp))user_data.fbp=body.fbp;
  if(typeof body.fbc==='string'&&/^fb\.[0-9]+\.\d{13}\.[A-Za-z0-9_-]{10,500}$/.test(body.fbc))user_data.fbc=body.fbc;
  const time=Math.floor(Date.now()/1000);
  const data=EVENT_NAMES.map(event_name=>({event_name,event_time:time,event_id:body.pageId+'-'+event_name,action_source:'website',event_source_url:origin+'/',user_data,...(event_name==='ViewContent'?{custom_data:{content_name:'Colo de Mãe',content_type:'product',value:29.90,currency:'BRL'}}:{})}));
  try{
    const response=await fetch('https://graph.facebook.com/v25.0/'+PIXEL+'/events',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({data}),signal:AbortSignal.timeout(4500)});
    const result=await response.json();
    if(!response.ok||result.events_received!==2){console.warn('meta_capi_rejected',{status:response.status,code:result.error?.code});return res.status(502).json({ok:false,code:'upstream_rejected'});}
    return res.status(200).json({ok:true,events_received:2});
  }catch{console.warn('meta_capi_unavailable');return res.status(502).json({ok:false,code:'upstream_unavailable'});}
};
