const {chromium}=require('/work/node_modules/playwright');const http=require('http'),fs=require('fs'),path=require('path');
const icon='M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z';
const s=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(u==='/'){r.setHeader('content-type','text/html');return r.end('<body style="margin:0"></body>')}
 try{r.setHeader('content-type','text/javascript');r.end(fs.readFileSync('/work/dist/'+path.basename(u)))}catch{r.statusCode=404;r.end()}}).listen(4999);
const bands=[{from:0,to:30,color:'#f44336'},{from:30,to:70,color:'#ff9800'},{from:70,to:100,color:'#4caf50'}];
const row=(o={})=>({entity:'sensor.b',name:'Combined Charge',icon:'mdi:home-battery',scale:{min:{fixed:0},max:{fixed:100}},bar:{animated:false,paint:{fill_style:'bands',solid_fill:true,segments:bands}},
 reserve:{amount:{entity:'sensor.r'}},allocation:{amount:{entity:'sensor.a'}},extra_value:{entity:'sensor.f',text:'free',precision:1},...o});
const S=[
 ['Live now: 44%, car needs 12%, reserve 19%',44,12,19,{}],['Earlier: 35.8%, car needs 23.9%',35.8,23.9,19,{}],
 ['Same, name moved above the bar',35.8,23.9,19,{},'above'],
 ['82.4%, car fits in the usable part',82.4,23.9,19,{}],
 ['82.4%, solid red style',82.4,23.9,19,{reserve:{amount:{entity:'sensor.r'},style:'solid'}}],
 ['82.4%, bigger need (45%), pill label on',82.4,45,19,{allocation:{amount:{entity:'sensor.a'},label:{show:true,text:'TARS',entity:'sensor.k',precision:1}}},'above'],
 ['Below the reserve: 12%',12,23.9,19,{}],
 ['Car needs nothing: 60%',60,0,19,{}],
 ['Car needs 0.5%: 60%',60,0.5,19,{}],
 ['Reversed bar',60,23.9,19,{scale:{min:{fixed:0},max:{fixed:100},direction:'reverse'},bar:{animated:false,direction:'reverse',paint:{fill_style:'solid',color:'#4caf50'}}}],
];
(async()=>{const b=await chromium.launch();const errs=[];
for(const [file,w,dark] of [['dark',360,1],['light',520,0],['narrow',230,1]]){
const p=await b.newPage({viewport:{width:w+24,height:900},deviceScaleFactor:2});p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>['error','warning'].includes(m.type())&&errs.push(m.text()));
await p.goto('http://127.0.0.1:4999/');
await p.evaluate(async({S,w,dark,icon,rowsrc})=>{const row=eval(rowsrc);
 customElements.define('ha-icon',class extends HTMLElement{connectedCallback(){this.style.cssText='display:inline-flex;width:24px;height:24px';this.innerHTML=`<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="${icon}"/></svg>`}});
 await import('/sensor-bar-card-overlay.js');
 const css=dark?'--primary-text-color:#e1e1e1;--secondary-text-color:#9b9b9b;--card-background-color:#1c1c2a;--ha-card-background:#1c1c2a;--secondary-background-color:#15151f;color:#e1e1e1;background:#111':'--primary-text-color:#212121;--card-background-color:#fff;--secondary-background-color:#e5e5e5;color:#222;background:#eee';
 document.body.style.cssText='margin:0;padding:12px;font-family:Roboto,Arial,sans-serif;width:'+w+'px;'+css;
 const st=(v,u)=>({state:String(v),attributes:{unit_of_measurement:u},last_changed:'',last_updated:''});
 for(const [t,v,a,r,o,pos] of S){const h=document.createElement('div');h.textContent=t;h.style.cssText='font-size:11px;margin:8px 0 2px;opacity:.7';document.body.append(h);
  const c=document.createElement('sensor-bar-card-overlay');c.setConfig({type:'custom:sensor-bar-card-overlay',easter_eggs:'never',layout:{label:{position:pos||'inside'}},formatting:{decimal:1},entities:[row(pos?{...o,extra_value:undefined}:o)]});
  c.hass={states:{'sensor.b':st(v,'%'),'sensor.a':st(a,'%'),'sensor.r':st(r,'%'),'sensor.f':st(32.2,'kWh'),'sensor.k':st(12,'kWh')},locale:{language:'en',number_format:'language'},language:'en',entities:{},devices:{}};document.body.append(c)}
},{S,w,dark,icon,rowsrc:'const bands='+JSON.stringify(bands)+';('+row.toString()+')'});
await p.waitForTimeout(900);await p.screenshot({path:'/out/'+file+'.png',fullPage:true});await p.close()}
console.log('errors',JSON.stringify([...new Set(errs)]));await b.close();s.close()})().catch(e=>{console.error(e);process.exit(1)});
