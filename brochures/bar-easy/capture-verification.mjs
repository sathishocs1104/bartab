// Isolated brochure fixtures: actual built UI, no database or production API.
import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import WebSocket from 'ws';
import path from 'node:path';
const out=path.resolve('brochures/bar-easy/assets');
const app=express(), server=http.createServer(app); new Server(server);
const at=new Date(Date.now()-22*60000).toISOString();
const items=[['EGO CLASH · 30 ml',49900,2],['Citrus Highball',39900,1],['Chilli Paneer',29900,1]].map(([name,price,qty],i)=>({id:'i'+i,name,price,qty,roundId:'r1',status:'PENDING',waiter:'Ravi',createdAt:at}));
const total=169600;
const lines=items.map(i=>({name:i.name,price:i.price,qty:i.qty,amount:i.price*i.qty}));
const tab={session:{id:'s1',status:'OPEN',table:'T3',seats:[1,2,3,4],layout:[{table:'T3',seats:[1,2,3,4]}],partySize:4,sponsorPays:false},me:{id:'m1',name:'Arun',isOwner:true,approved:true},booking:{name:'Arun'},members:[{id:'m1',name:'Arun',isOwner:true},{id:'m2',name:'Priya'}],pendingMembers:[],activity:[],rounds:[{id:'r1',n:1,claimedAt:at,ackedAt:null,ackCode:null}],items,totals:{confirmedTotal:0,confirmedCount:0,pendingTotal:total,pendingCount:3}};
const tables=Array.from({length:6},(_,i)=>({id:'t'+(i+1),name:'T'+(i+1),seats:4,bookings:i<3?[{id:'b'+i,seats:i===1?[1,2]:[1,2,3,4],customerName:['Arun','Priya','Karthik'][i],createdAt:at,draft:0,awaitingScan:0,session:{status:i===2?'BILLING':'OPEN',counts:{CONFIRMED:4,PENDING:i===0?2:0}}}]:[]}));
let mode='tab'; let qrSvg='';
const verifiedTab={...tab,items:items.map(i=>({...i,status:'CONFIRMED'})),rounds:[{...tab.rounds[0],ackCode:'482731'}],totals:{confirmedTotal:total,confirmedCount:4,pendingTotal:0,pendingCount:0}};
app.get('/demo-qr.svg',(_,res)=>res.type('image/svg+xml').send(qrSvg));
app.get('/api/session/current',(_,res)=>res.json({tab:mode==='bill'?{...tab,session:{...tab.session,status:'BILLING'},items:items.map(i=>({...i,status:'CONFIRMED'})),totals:{confirmedTotal:total,confirmedCount:4,pendingTotal:0,pendingCount:0}}:mode==='customer-code'?verifiedTab:tab}));
app.get('/api/session/bill',(_,res)=>res.json({lines,total,itemCount:4,memberCount:4,perMember:42400,sponsorPays:false,rounds:[{id:'r1',n:1,confirmedAt:at,lines,total}]}));
app.get('/api/staff/tables',(_,res)=>res.json({tables}));
app.get('/api/admin/tables',(_,res)=>res.json({tables}));
app.get('/api/admin/waiters',(_,res)=>res.json({waiters:[{id:'w1',name:'Ravi',active:true},{id:'w2',name:'Priya',active:true}]}));
app.get('/api/menu',(_,res)=>res.json({menu:['EGO CLASH','AMBER RESERVE','CITRUS HIGHBALL','OLD FASHIONED'].flatMap((name,i)=>['30 ml','60 ml'].map((size,j)=>({id:`p${i}${j}`,name,size,price:49900+i*1000+j*40000,category:'Signature pours',type:'BAR',origin:i%2?'IMPORTED':'LOCAL',active:true,description:''})))}));
app.get('/api/staff/bookings/:id',(_,res)=>res.json({table:{id:'t3',name:'T3'},booking:{id:'b1',seats:[1,2,3,4],layout:[{table:'T3',seats:[1,2,3,4]}],partySize:4,customerName:'Arun',createdAt:at},draft:{id:'draft',items:[{id:'di',menuItemId:'p00',name:'EGO CLASH · 30 ml',price:49900,qty:2}]},sent:[],tab:mode==='waiter-scan'?{...verifiedTab,me:null,rounds:verifiedTab.rounds.map(r=>({...r,ackCode:null}))}:null}));
app.get('/api/admin/dashboard',(_,res)=>res.json({range:{from:'2026-12-03',to:'2026-12-03'},summary:{sales:8640000,bills:36,average:240000,customers:112,missingHeadcounts:0,unpaid:0,openAmount:1248000,openTabs:8,occupiedTables:6,previousSales:7200000,changePercent:20},chart:Array.from({length:12},(_,i)=>({label:String(i+12)+':00',amount:[180,260,180,380,540,700,980,1240,1100,1450,970,660][i]*1000,bills:3})),payments:[{method:'UPI',count:20,amount:4800000},{method:'CARD',count:10,amount:2400000},{method:'CASH',count:6,amount:1440000}],stock:{count:0,items:[]},actions:[],waiters:[{id:'w1',name:'Ravi',active:true,sessions:20,bills:20,amount:4800000,average:240000},{id:'w2',name:'Priya',active:true,sessions:16,bills:16,amount:3840000,average:240000}],otherCollections:0}));
app.use(express.static(path.resolve('client/dist')));
app.get('*',(_,res)=>res.sendFile(path.resolve('client/dist/index.html')));
await new Promise(r=>server.listen(4178,'127.0.0.1',r));
const chrome=spawn('/usr/bin/google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9225','--user-data-dir=/tmp/bar-brochure-chrome','about:blank'],{stdio:'ignore'});
let tabs;
for(let n=0;n<50;n++){try{tabs=await(await fetch('http://127.0.0.1:9225/json')).json();break}catch{await new Promise(r=>setTimeout(r,200))}}
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.once('open',r));let id=0;const pending=new Map();
ws.on('message',raw=>{const x=JSON.parse(raw);if(x.id){const p=pending.get(x.id);pending.delete(x.id);x.error?p.reject(x.error):p.resolve(x.result)}});
const cdp=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}))});
await cdp('Page.enable');await cdp('Runtime.enable');
await cdp('Page.navigate',{url:'http://127.0.0.1:4178/'});await new Promise(r=>setTimeout(r,700));
async function capture(name,url,w,h,role){mode=name;await cdp('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:2,mobile:false});await cdp('Runtime.evaluate',{expression:`localStorage.setItem('bt_staff',JSON.stringify({token:'brochure-demo',staff:{name:'${role==='MANAGER'?'Manager':'Ravi'}',role:'${role||'WAITER'}'}}));localStorage.setItem('bt_customer_theme','light');localStorage.setItem('bt_waiter_theme','light');localStorage.setItem('bt_manager_theme','light');`});await cdp('Page.navigate',{url:'http://127.0.0.1:4178'+url});await new Promise(r=>setTimeout(r,2200));if(name==='customer-code') { const svg=await cdp('Runtime.evaluate',{expression:`new XMLSerializer().serializeToString(document.querySelector('.qr-frame svg'))`});qrSvg=svg.result.value;}
if(name==='waiter-scan') {
  // Demo camera input only: the scanner component and overlay are the real UI.
  await cdp('Runtime.evaluate',{expression:`window.BarcodeDetector=class {async detect(){return []}};navigator.mediaDevices.getUserMedia=async()=>{const canvas=document.createElement('canvas');canvas.width=640;canvas.height=640;const ctx=canvas.getContext('2d');const img=new Image();img.src='/demo-qr.svg';await img.decode();const paint=()=>{ctx.fillStyle='#263733';ctx.fillRect(0,0,640,640);ctx.fillStyle='#f7f7ff';ctx.fillRect(145,110,350,420);ctx.drawImage(img,155,130,330,330);ctx.fillStyle='#312E81';ctx.font='bold 23px sans-serif';ctx.textAlign='center';ctx.fillText('Round 1',320,301);ctx.fillText('482731',320,502)};paint();setInterval(paint,100);return canvas.captureStream(10)};document.querySelector('[aria-label="Verify Customer Round 1"]').click();`});await new Promise(r=>setTimeout(r,1800));
}
const check=await cdp('Runtime.evaluate',{expression:'document.body.innerText'});console.log(name,check.result.value?.slice(0,160));const s=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(`${out}/${name}.png`,Buffer.from(s.data,'base64'));}
try{await capture('customer-code','/tab',390,844);await capture('waiter-scan','/staff/booking/b1',390,844,'WAITER');}finally{ws.close();chrome.kill();server.close();process.exit(0)}
