const {chromium,webkit}=require('/work/node_modules/playwright');const http=require('http'),fs=require('fs'),path=require('path');
const s=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(u==='/'){r.setHeader('content-type','text/html');return r.end('<body style="margin:0"></body>')}
 r.setHeader('content-type','text/javascript');r.end(fs.readFileSync('/work/dist/'+path.basename(u)))}).listen(4999);
(async()=>{for(const [en,eng] of [['chromium',chromium],['webkit',webkit]]){const b=await eng.launch();
for(const dpr of [1,1.1,1.25,1.5,2,2.625]){const p=await b.newPage({viewport:{width:384,height:90},deviceScaleFactor:dpr});await p.goto('http://127.0.0.1:4999/');
await p.evaluate(async()=>{await import('/sensor-bar-card-overlay.js');document.body.style.cssText='margin:0;padding:8.3px 12px;width:360px;background:#111;--ha-card-background:#1c1c2a;--secondary-background-color:#15151f';const c=document.createElement('sensor-bar-card-overlay');
c.setConfig({type:'x',easter_eggs:'never',layout:{label:{position:'off'}},entities:[{entity:'sensor.b',icon:false,bar:{animated:false,paint:{fill_style:'solid',color:'#ff9800'}},reserve:{amount:60},allocation:{amount:25}}]});c.hass={states:{'sensor.b':{state:'80',attributes:{}}}};document.body.append(c)});
await p.waitForTimeout(300);const png=await p.locator('sensor-bar-card-overlay .bar-track').screenshot();
if(en==='chromium'||dpr===2)fs.writeFileSync(`/out/hatch-${en}-${dpr}.png`,png);
const w=await p.evaluate(async({b64,dpr})=>{const i=new Image();i.src='data:image/png;base64,'+b64;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);
 const y=Math.round(12*dpr),n=Math.round(150*dpr),d=x.getImageData(Math.round(6*dpr),y,n,1).data;const cov=[...Array(n)].map((_,k)=>(255-d[k*4])/(255-0x61));
 const out=[];let sum=0;for(const v of cov){if(v>.02)sum+=v;else if(sum){out.push(sum/dpr);sum=0}}return out.slice(1,-1).map(v=>+v.toFixed(2))},{b64:png.toString('base64'),dpr});
console.log(en,dpr,'line widths px: min',Math.min(...w),'max',Math.max(...w),'n',w.length);await p.close()}await b.close()}s.close()})().catch(e=>{console.error(e);process.exit(1)});
