const {chromium}=require('/work/node_modules/playwright');const http=require('http'),fs=require('fs'),path=require('path');
const s=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(u==='/'){r.setHeader('content-type','text/html');return r.end('<body style="margin:12px;font-family:Roboto,Arial;background:#fff"></body>')}
 try{r.setHeader('content-type','text/javascript');r.end(fs.readFileSync('/work/dist/'+path.basename(u)))}catch{r.statusCode=404;r.end()}}).listen(4999);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:460,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://127.0.0.1:4999/');await p.evaluate(async()=>{await import('/sensor-bar-card-overlay.js');const e=await customElements.get('sensor-bar-card-overlay').getConfigElement();window.ed=e;
e.setConfig({type:'custom:sensor-bar-card-overlay',entities:[{entity:'sensor.total_battery_charge',reserve:{amount:{entity:'sensor.combined_battery_reserve'}},allocation:{amount:{entity:'sensor.tars_share'}},extra_value:{entity:'sensor.free',text:'free'}}]});e.hass={states:{}};document.body.append(e)});
await p.waitForTimeout(300);await p.evaluate(()=>{const r=window.ed.shadowRoot;r.querySelector('.override-toggle').click();for(const k of ['reserve','allocation','extra_value'])r.querySelector('#entity-0-group-overlay-'+k).click()});await p.waitForTimeout(300);
const h=await p.locator('[data-group="overlay-reserve"].override-group').first().elementHandle();
const box=await p.evaluate(()=>{const r=window.ed.shadowRoot;const q=k=>r.querySelector('#entity-0-group-overlay-'+k).closest('.override-group').getBoundingClientRect();return{y:q('reserve').top+scrollY,b:q('extra_value').bottom+scrollY}});
await p.screenshot({path:'/out/editor.png',fullPage:true,clip:{x:0,y:box.y-8,width:460,height:box.b-box.y+16}});console.log('errs',errs);await b.close();s.close()})().catch(e=>{console.error(e);process.exit(1)});
