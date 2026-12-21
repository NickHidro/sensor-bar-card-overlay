const {chromium}=require('/work/node_modules/playwright');const http=require('http'),fs=require('fs'),path=require('path');
const s=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(u==='/'){r.setHeader('content-type','text/html');return r.end('<body></body>')}
 r.setHeader('content-type','text/javascript');r.end(fs.readFileSync('/work/dist/'+path.basename(u)))}).listen(4999);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1000,height:700},deviceScaleFactor:1});await p.goto('http://127.0.0.1:4999/');
await p.evaluate(async()=>{await import('/sensor-bar-card-overlay.js');document.body.style.cssText='margin:0;padding:10px;background:#1c1c2a;color:#ddd;font:12px sans-serif;--ha-card-background:#1c1c2a;--secondary-background-color:#15151f;display:grid;grid-template-columns:repeat(3,1fr);gap:2px 14px';
for(const [col,op] of [['#616161',45],['#616161',60],['#616161',75],['#424242',45],['#424242',60],['#757575',60],['#757575',75],['#9e9e9e',60]])for(const [c,v,n] of [['#ff9800',44,12],['#ff9800',35.8,23.9],['#4caf50',82,24]]){
const d=document.createElement('div');d.textContent=col+' at '+op+'%';const e=document.createElement('sensor-bar-card-overlay');
e.setConfig({type:'x',easter_eggs:'never',layout:{label:{position:'inside'}},entities:[{entity:'sensor.b',icon:false,name:'Combined Charge',bar:{animated:false,paint:{fill_style:'solid',color:c}},reserve:{amount:19,color:col,opacity:op},allocation:{amount:n}}]});e.hass={states:{'sensor.b':{state:String(v),attributes:{unit_of_measurement:'%'}}}};d.append(e);document.body.append(d)}});
await p.waitForTimeout(500);await p.screenshot({path:'/out/shade.png',fullPage:true});await b.close();s.close()})().catch(e=>{console.error(e);process.exit(1)});
