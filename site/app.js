(()=>{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const E=x=>{x=clamp(x);return 1-Math.pow(1-x,3)};
const EIO=x=>{x=clamp(x);return x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2};
const seg=(t,a,b)=>clamp((t-a)/(b-a));
const fmt=n=>n.toLocaleString('en-US');

/* nav */
const nav=$('#nav');addEventListener('scroll',()=>nav.classList.toggle('solid',scrollY>30),{passive:true});
/* reveal */
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'});
$$('.reveal').forEach(el=>io.observe(el));

/* ========== shared data ========== */
const SATS_PER_SOL=2100000n,FEE_RATE=6n,VBYTES=320n,FEE_BPS=200n;
const LIST={
 inscription:[
  {id:'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90i0',title:'Inscription #71,204,118',sub:'Ember Glyphs · pixel art',price:240000n,hue:28},
  {id:'7f3ac09b51e2d84c6a0f9b13e57d2c48a96b0e1f3d5c7a9b2e4f6a8c0d1e3f5ai0',title:'Inscription #3,118,904',sub:'Block Nine Owls · sub-10k',price:1450000n,hue:200},
  {id:'c0ffee11b2a3948576d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3i0',title:'Inscription #77,500,021',sub:'Rare sat · uncommon',price:88000n,hue:280},
 ],
 rune:[
  {id:'DEMO•RUNE•COIN',title:'DEMO•RUNE•COIN',sub:'12 sats per unit',unit:12n,sym:'ᛞ',hue:32},
  {id:'LANTERN•OF•SATS',title:'LANTERN•OF•SATS',sub:'4 sats per unit',unit:4n,sym:'ᛚ',hue:170},
  {id:'EMBER•BLOCK•RUNE',title:'EMBER•BLOCK•RUNE',sub:'31 sats per unit',unit:31n,sym:'ᛖ',hue:12},
 ]};
function quote(listingSats){const ceil=(a,b)=>(a+b-1n)/b;const fee=ceil(listingSats*FEE_BPS,10000n),net=FEE_RATE*VBYTES,total=listingSats+fee+net;return{listingSats,fee,net,total,lamports:ceil(total*1000000000n,SATS_PER_SOL),listLamports:ceil(listingSats*1000000000n,SATS_PER_SOL)}}
const sol=l=>(Number(l)/1e9).toFixed(4).replace(/\.?0+$/,'');

/* item art as SVG data URI */
function art(item,kind){
 const h=item.hue;const glyph=kind==='rune'?item.sym:'₿';
 let cells='';const seed=[...item.id].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);
 let r=seed;for(let y=0;y<8;y++)for(let x=0;x<4;x++){r=(r*1103515245+12345)>>>0;if(r%3===0){const c=`hsl(${h+(r%40)},85%,${45+(r%25)}%)`;cells+=`<rect x="${60+x*60}" y="${60+y*60}" width="58" height="58" fill="${c}" opacity=".55"/><rect x="${480-x*60}" y="${60+y*60}" width="58" height="58" fill="${c}" opacity=".55"/>`}}
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><radialGradient id="g" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="hsl(${h},60%,22%)"/><stop offset="1" stop-color="#0b0806"/></radialGradient></defs><rect width="600" height="600" fill="url(#g)"/>${cells}<circle cx="300" cy="300" r="96" fill="hsl(${h},90%,55%)"/><text x="300" y="338" font-family="Arial Black,Arial" font-size="110" text-anchor="middle" fill="#120a03">${glyph}</text></svg>`;
 return 'data:image/svg+xml,'+encodeURIComponent(svg);
}

/* ========== bech32m taproot check (BIP-350) ========== */
const CH='qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function polymod(v){const G=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3];let c=1;for(const x of v){const b=c>>>25;c=((c&0x1ffffff)<<5)^x;for(let i=0;i<5;i++)if((b>>>i)&1)c^=G[i]}return c>>>0}
function checkTaproot(a){
 a=(a||'').trim();if(!a)return 'Enter your Bitcoin taproot address';
 if(a!==a.toLowerCase()&&a!==a.toUpperCase())return 'Address mixes upper and lower case';
 a=a.toLowerCase();if(!a.startsWith('bc1'))return 'Use a mainnet address that starts with bc1p';
 const d=[...a.slice(3)].map(c=>CH.indexOf(c));if(d.includes(-1)||d.length<8)return 'That address has characters Bitcoin addresses never use';
 const hrp=[...'bc'].map(c=>c.charCodeAt(0)>>5).concat(0,[...'bc'].map(c=>c.charCodeAt(0)&31));
 const pm=polymod(hrp.concat(d));
 if(d[0]===0)return pm===1?'That is a bc1q address. Use a taproot (bc1p) address so the item lands in an ordinals wallet':'Checksum does not match: check for a typo';
 if(d[0]!==1)return 'Unsupported address version';
 if(pm!==0x2bc830a3)return 'Checksum does not match: check for a typo';
 if(d.length!==59)return 'Taproot addresses are 62 characters long';
 return null;
}
const B58=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/* ========== HERO three.js ========== */
function postCanvas(i){
 const c=document.createElement('canvas');c.width=512;c.height=640;const g=c.getContext('2d');
 const hue=[28,200,280,32,170,12,45,320][i%8];
 rr(g,4,4,504,632,34);g.fillStyle='#120e0b';g.fill();g.lineWidth=3;g.strokeStyle='#3a3026';g.stroke();
 const gr=g.createLinearGradient(30,30,90,90);gr.addColorStop(0,'#f7931a');gr.addColorStop(1,'#7ad8c8');g.fillStyle=gr;g.beginPath();g.arc(62,62,28,0,7);g.fill();
 g.fillStyle='#f6f0e8';g.font='600 24px "IBM Plex Sans",sans-serif';g.fillText(['satoshi_fan','ordi.collector','rune.hunter','pixel.maxi','block.nine','sat.sleuth','glyph.club','ember.dao'][i%8],104,56);
 g.fillStyle='#7d746a';g.font='20px "IBM Plex Mono",monospace';g.fillText('2m',104,84);
 g.fillStyle='#d8cfc3';g.font='22px "IBM Plex Sans",sans-serif';
 g.fillText(['this one is going on my wall','buy it with SOL, right here','runes, straight from the feed','grail for 0.11 SOL?','sub-10k owl. tap buy.','uncommon sat, cheap','new mint, fair price','gm. one click.'][i%8],32,132);
 // blink card
 rr(g,32,158,448,450,22);g.fillStyle='#0b0907';g.fill();g.strokeStyle='#2f2820';g.lineWidth=2;g.stroke();
 g.save();rr(g,32,158,448,250,22);g.clip();const ig=g.createRadialGradient(256,280,10,256,280,260);ig.addColorStop(0,`hsl(${hue},70%,30%)`);ig.addColorStop(1,'#0b0806');g.fillStyle=ig;g.fillRect(32,158,448,250);
 for(let k=0;k<26;k++){g.fillStyle=`hsla(${hue+k*3},85%,55%,.35)`;g.fillRect(52+(k*53%400),170+(k*37%220),30,30)}
 g.fillStyle=`hsl(${hue},90%,55%)`;g.beginPath();g.arc(256,283,58,0,7);g.fill();g.fillStyle='#120a03';g.font='900 70px Arial';g.textAlign='center';g.fillText(i%2?'ᛞ':'₿',256,307);g.restore();
 g.textAlign='left';g.fillStyle='#f6f0e8';g.font='700 26px "IBM Plex Sans",sans-serif';g.fillText(i%2?'DEMO•RUNE•COIN':'Inscription #71,204,118',52,450);
 g.fillStyle='#8c8379';g.font='19px "IBM Plex Sans",sans-serif';g.fillText('Pay SOL · receive on Bitcoin',52,480);
 rr(g,52,498,408,40,10);g.fillStyle='#000';g.fill();g.strokeStyle='#2f2820';g.stroke();g.fillStyle='#5e564d';g.font='17px "IBM Plex Mono",monospace';g.fillText('bc1p…',66,524);
 rr(g,52,548,408,44,12);g.fillStyle='#f7931a';g.fill();g.fillStyle='#120a03';g.font='700 21px "IBM Plex Sans",sans-serif';g.textAlign='center';g.fillText(i%2?'Buy 1000 for 0.0067 SOL':'Buy for 0.1175 SOL',256,577);
 return c;
}
function rr(g,x,y,w,h,r){r=Math.max(0,Math.min(r,w/2,h/2));g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function glowTex(col){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'#fff');gr.addColorStop(.25,col);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)}

function hero(){
 const cv=$('#scene');if(!window.THREE)return;let R;
 try{R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true})}catch(e){return}
 R.setPixelRatio(Math.min(devicePixelRatio,2));
 const S=new THREE.Scene();S.fog=new THREE.Fog(0x0b0806,14,34);
 const C=new THREE.PerspectiveCamera(38,1,.1,100);C.position.set(0,0,17);
 S.add(new THREE.AmbientLight(0xffffff,.55));const pl=new THREE.PointLight(0xf7931a,2.2,30);pl.position.set(6,3,6);S.add(pl);const pl2=new THREE.PointLight(0x7ad8c8,1.2,30);pl2.position.set(-4,-3,8);S.add(pl2);
 const world=new THREE.Group();S.add(world);
 // feed
 const feed=new THREE.Group();world.add(feed);
 const N=8,GAP=4.7,cards=[];
 for(let i=0;i<N;i++){const t=new THREE.CanvasTexture(postCanvas(i));t.anisotropy=4;const m=new THREE.Mesh(new THREE.PlaneGeometry(3.3,4.125),new THREE.MeshBasicMaterial({map:t,transparent:true}));m.userData.y0=i*GAP;m.position.x=(i%2?.5:-.5)*.6;feed.add(m);cards.push(m)}
 feed.rotation.y=.38;
 // block chain
 const chain=new THREE.Group();world.add(chain);
 const blockMat=new THREE.MeshStandardMaterial({color:0x1a120a,emissive:0xf7931a,emissiveIntensity:.12,roughness:.4,metalness:.6});
 const edgeMat=new THREE.LineBasicMaterial({color:0xf7931a});
 const mkBlock=s=>{const g=new THREE.Group();const geo=new THREE.BoxGeometry(s,s,s);g.add(new THREE.Mesh(geo,blockMat));const e=new THREE.LineSegments(new THREE.EdgesGeometry(geo),edgeMat.clone());g.add(e);g.userData.edge=e;return g};
 const main=mkBlock(2.4);chain.add(main);
 const bc=document.createElement('canvas');bc.width=bc.height=256;const bg=bc.getContext('2d');bg.fillStyle='#f7931a';bg.beginPath();bg.arc(128,128,100,0,7);bg.fill();bg.fillStyle='#120a03';bg.font='900 140px Arial';bg.textAlign='center';bg.fillText('₿',128,176);
 const coin=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(bc),transparent:true,depthTest:false}));coin.scale.set(1.3,1.3,1);main.add(coin);
 const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex('rgba(247,147,26,.6)'),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));halo.scale.set(7,7,1);main.add(halo);
 const olds=[];for(let k=1;k<=4;k++){const b=mkBlock(1.5);b.position.set(k*2.6,-k*.5,-k*2.2);b.userData.edge.material.opacity=.7-k*.13;b.userData.edge.material.transparent=true;chain.add(b);olds.push(b)}
 const link=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,0),...olds.map(b=>b.position)]),new THREE.LineBasicMaterial({color:0xf7931a,transparent:true,opacity:.35}));chain.add(link);
 // stars
 const SN=700,sp=new Float32Array(SN*3);for(let i=0;i<SN;i++){sp[i*3]=(Math.random()-.5)*60;sp[i*3+1]=(Math.random()-.5)*36;sp[i*3+2]=-Math.random()*25-2}
 const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(sp,3));
 const stars=new THREE.Points(sg,new THREE.PointsMaterial({color:0xc9a27a,size:.06,transparent:true,opacity:.6}));S.add(stars);
 // orbs
 const tOr=glowTex('rgba(247,147,26,.9)'),tSol=glowTex('rgba(122,216,200,.9)');
 const orbs=[],rings=[];
 const ringGeo=new THREE.RingGeometry(1.25,1.4,64);
 let count=0;
 function layout(){
  const w=cv.clientWidth,h=cv.clientHeight;R.setSize(w,h,false);C.aspect=w/h;C.updateProjectionMatrix();
  const narrow=w<860;
  feed.position.set(narrow?-1.2:1.4,0,narrow?-3:0);chain.position.set(narrow?2.2:6.6,narrow?3.4:.6,narrow?-4:0);
  feed.scale.setScalar(narrow?.85:1);
 }
 layout();addEventListener('resize',layout);
 let mx=0,my=0;addEventListener('pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5},{passive:true});
 const v=new THREE.Vector3(),target=new THREE.Vector3();
 let last=performance.now(),acc=0,T=0,vis=true;
 new IntersectionObserver(es=>vis=es[0].isIntersecting).observe(cv);
 const toastEl=$('#toast'),tT=$('#toastT'),tS=$('#toastS');
 const deliveries=[['Inscription #71,204,118 delivered','bc1p0xlx…k5jj0 · 0.1175 SOL'],['25,000 DEMO•RUNE•COIN delivered','bc1p8k2q…3tw9a · 0.1435 SOL'],['Inscription #3,118,904 delivered','bc1pq7ve…m0d4r · 0.7082 SOL'],['80,000 LANTERN•OF•SATS delivered','bc1pz3lh…a8c2e · 0.1550 SOL']];
 let di=0;
 function fire(){
  const vis=cards.filter(c=>{c.getWorldPosition(v);return Math.abs(v.y)<3.2});if(!vis.length)return;
  const c=vis[Math.floor(Math.random()*vis.length)];
  const from=c.localToWorld(new THREE.Vector3(0,-1.6,0.05));
  main.getWorldPosition(target);
  const mid=from.clone().lerp(target,.5);mid.y+=2.2;mid.z+=2;
  const isSol=Math.random()<.5;
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:isSol?tSol:tOr,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));s.scale.set(.9,.9,1);S.add(s);
  const tr=[];for(let k=0;k<10;k++){const q=new THREE.Sprite(s.material.clone());q.material.opacity=.5*(1-k/10);q.scale.set(.5,.5,1);S.add(q);tr.push(q)}
  orbs.push({s,tr,curve:new THREE.QuadraticBezierCurve3(from,mid,target.clone()),t:0});
 }
 function arrive(){
  main.userData.pulse=1;count++;
  const r=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:0xf7931a,transparent:true,side:THREE.DoubleSide}));main.getWorldPosition(r.position);r.lookAt(C.position);S.add(r);rings.push({r,t:0});
  if(count%3===0){toastEl.classList.add('out');setTimeout(()=>{di=(di+1)%deliveries.length;tT.textContent=deliveries[di][0];tS.textContent=deliveries[di][1];toastEl.classList.remove('out')},400)}
 }
 function frame(now){
  const dt=Math.min(.05,(now-last)/1000);last=now;if(!vis&&!RM){requestAnimationFrame(frame);return}
  T+=dt;acc+=dt;
  const span=N*GAP;
  cards.forEach(c=>{c.position.y=((c.userData.y0+T*.55)%span)-span/2;const a=1-clamp((Math.abs(c.position.y)-4)/4);c.material.opacity=a});
  if(acc>.75){acc=0;fire()}
  for(let i=orbs.length-1;i>=0;i--){const o=orbs[i];o.t+=dt/1.25;const p=o.curve.getPoint(E(o.t));o.s.position.copy(p);o.tr.forEach((q,k)=>q.position.copy(o.curve.getPoint(E(Math.max(0,o.t-(k+1)*.025)))));if(o.t>=1){S.remove(o.s);o.tr.forEach(q=>S.remove(q));orbs.splice(i,1);arrive()}}
  for(let i=rings.length-1;i>=0;i--){const g=rings[i];g.t+=dt;g.r.scale.setScalar(1+g.t*2.4);g.r.material.opacity=1-g.t/1.1;if(g.t>1.1){S.remove(g.r);rings.splice(i,1)}}
  const pu=main.userData.pulse||0;main.userData.pulse=pu*.9;
  main.rotation.y+=dt*.35;main.rotation.x=Math.sin(T*.4)*.15;main.scale.setScalar(1+pu*.12);blockMat.emissiveIntensity=.12+pu*.5;
  olds.forEach((b,k)=>{b.rotation.y-=dt*(.2+k*.05);b.position.y=-(k+1)*.5+Math.sin(T+k)*.15});
  stars.rotation.y=T*.01;
  world.rotation.y+=((mx*.18)-world.rotation.y)*.05;world.rotation.x+=((my*.08)-world.rotation.x)*.05;
  R.render(S,C);
  if(!RM)requestAnimationFrame(frame);
 }
 if(RM){T=3;frame(performance.now());for(let k=0;k<3;k++)fire();orbs.forEach(o=>{o.t=.5});frame(performance.now())}else requestAnimationFrame(frame);
}

/* ========== TRAILER ========== */
const tv=$('#tv'),g=tv.getContext('2d');const W=1280,H=720;
function txt(s,x,y,font,col,al='left',a=1){g.globalAlpha=a;g.font=font;g.fillStyle=col;g.textAlign=al;g.fillText(s,x,y);g.globalAlpha=1;g.textAlign='left'}
function bgGrid(t,tint='#f7931a'){const gr=g.createRadialGradient(W*.6,H*.45,40,W*.6,H*.45,W*.8);gr.addColorStop(0,'#2a1a0a');gr.addColorStop(1,'#080604');g.fillStyle=gr;g.fillRect(0,0,W,H);
 g.strokeStyle='rgba(247,147,26,.07)';g.lineWidth=1;const off=(t*20)%60;for(let x=-60+off;x<W;x+=60){g.beginPath();g.moveTo(x,0);g.lineTo(x,H);g.stroke()}for(let y=0;y<H;y+=60){g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke()}}
function caption(k,title,sub,a){g.globalAlpha=a;g.fillStyle='rgba(8,6,4,.72)';rr(g,50,H-140,660,96,18);g.fill();g.globalAlpha=1;
 txt(k,74,H-108,'600 15px "IBM Plex Mono",monospace','#f7931a','left',a);txt(title,74,H-72,'700 30px Unbounded,sans-serif','#f6f0e8','left',a);if(sub)txt(sub,74,H-48,'16px "IBM Plex Sans",sans-serif','#b4aa9d','left',a)}
function drawPost(x,y,w,name,text,blinkH,opts={}){
 const h=96+blinkH;rr(g,x,y,w,h,20);g.fillStyle='#000';g.fill();g.strokeStyle='#2f3336';g.lineWidth=1.5;g.stroke();
 const gr=g.createLinearGradient(x+16,y+16,x+60,y+60);gr.addColorStop(0,'#f7931a');gr.addColorStop(1,'#7ad8c8');g.fillStyle=gr;g.beginPath();g.arc(x+38,y+38,22,0,7);g.fill();
 txt(name,x+72,y+34,'700 17px system-ui,sans-serif','#e7e9ea');txt('@'+name.toLowerCase().replace(/\s/g,'')+' · 1m',x+72+g.measureText(name).width+8,y+34,'16px system-ui,sans-serif','#71767b');
 txt(text,x+72,y+62,'17px system-ui,sans-serif','#e7e9ea');
 if(opts.link)txt(opts.link,x+72,y+84,'16px system-ui,sans-serif','#1d9bf0');
 if(blinkH>4){g.save();rr(g,x+72,y+96,w-92,blinkH-12,14);g.clip();drawBlinkBody(x+72,y+96,w-92,Math.max(blinkH-12,0),opts);g.restore();rr(g,x+72,y+96,w-92,blinkH-12,14);g.strokeStyle='#2f3336';g.stroke()}
 return h;
}
function drawBlinkBody(x,y,w,h,o={}){
 g.fillStyle='#101214';g.fillRect(x,y,w,h);
 const ih=Math.min(h*.52,w*.55);const ig=g.createRadialGradient(x+w/2,y+ih/2,5,x+w/2,y+ih/2,w*.6);ig.addColorStop(0,'#5a320c');ig.addColorStop(1,'#120b05');g.fillStyle=ig;g.fillRect(x,y,w,ih);
 for(let k=0;k<30;k++){g.fillStyle=`hsla(${20+k*4},85%,55%,.3)`;g.fillRect(x+20+(k*67%(w-60)),y+12+(k*41%Math.max(ih-40,1)),26,26)}
 g.fillStyle='#f7931a';g.beginPath();g.arc(x+w/2,y+ih/2,ih*.22,0,7);g.fill();txt('₿',x+w/2,y+ih/2+ih*.09,`900 ${ih*.26|0}px Arial`,'#120a03','center');
 let cy=y+ih+28;txt('satblink.xyz · verified Action',x+16,cy,'13px system-ui,sans-serif','#71767b');cy+=28;
 txt('Inscription #71,204,118',x+16,cy,'700 20px system-ui,sans-serif','#e7e9ea');cy+=24;
 txt('240,000 sats (~0.1143 SOL) + 2% fee + network fee',x+16,cy,'14px system-ui,sans-serif','#a3a9ae');cy+=18;
 rr(g,x+16,cy,w-32,40,10);g.fillStyle='#000';g.fill();g.strokeStyle=o.focus?'#f7931a':'#2f3336';g.stroke();
 const addr='bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0';const typed=o.typed??0;
 txt(typed?addr.slice(0,Math.min(typed,44))+(typed>44?'…':''):'Your Bitcoin taproot address (bc1p…)',x+28,cy+26,'15px "IBM Plex Mono",monospace',typed?'#e7e9ea':'#5d6166');cy+=50;
 const sc=o.press?0.96:1;g.save();g.translate(x+w/2,cy+22);g.scale(sc,sc);rr(g,-(w-32)/2,-22,w-32,44,10);g.fillStyle=o.done?'#4fd18b':'#f7931a';g.fill();txt(o.done?'Payment sent: buying on Bitcoin':'Buy for 0.1175 SOL',0,7,'700 17px system-ui,sans-serif','#111','center');g.restore();
}
function cursor(x,y,a=1){g.globalAlpha=a;g.fillStyle='#fff';g.strokeStyle='#000';g.lineWidth=1.5;g.beginPath();g.moveTo(x,y);g.lineTo(x,y+24);g.lineTo(x+7,y+18);g.lineTo(x+12,y+29);g.lineTo(x+16,y+27);g.lineTo(x+11,y+16);g.lineTo(x+19,y+16);g.closePath();g.fill();g.stroke();g.globalAlpha=1}
function solCoin(x,y,r){const gr=g.createLinearGradient(x-r,y-r,x+r,y+r);gr.addColorStop(0,'#b18cff');gr.addColorStop(1,'#7ad8c8');g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill();g.fillStyle='#0b0806';for(let k=-1;k<=1;k++){g.save();g.translate(x,y+k*r*.34);g.transform(1,0,-.35,1,0,0);g.fillRect(-r*.5,-r*.09,r,r*.18);g.restore()}}
function cube(x,y,s,a=1,glow=0,label){g.globalAlpha=a;const d=s*.28;
 g.fillStyle='#1a120a';g.strokeStyle='#f7931a';g.lineWidth=2;
 g.beginPath();g.moveTo(x,y);g.lineTo(x+s,y);g.lineTo(x+s,y+s);g.lineTo(x,y+s);g.closePath();g.fill();g.stroke();
 g.beginPath();g.moveTo(x,y);g.lineTo(x+d,y-d);g.lineTo(x+s+d,y-d);g.lineTo(x+s,y);g.closePath();g.fillStyle='#2a1a0a';g.fill();g.stroke();
 g.beginPath();g.moveTo(x+s,y);g.lineTo(x+s+d,y-d);g.lineTo(x+s+d,y+s-d);g.lineTo(x+s,y+s);g.closePath();g.fillStyle='#120b05';g.fill();g.stroke();
 if(glow){g.shadowColor='#f7931a';g.shadowBlur=40*glow;g.strokeRect(x,y,s,s);g.shadowBlur=0}
 if(label)txt(label,x+s/2,y+s/2+6,'600 15px "IBM Plex Mono",monospace','#b4aa9d','center');g.globalAlpha=1}

function sceneA(t){bgGrid(t);
 const sc=-E(seg(t,.2,2.2))*230;const x=W/2-290,w=580;
 let y=140+sc;
 y+=drawPost(x,y,w,'Ember Club','new drop from the glyph series is live',0)+16;
 const bh=E(seg(t,2.6,3.8))*452;
 const zoom=1+E(seg(t,4.6,6))*.0;
 drawPost(x,y,w,'Ordi Collector','this one is going on my wall. buy it with SOL',bh,{link:bh<20?'satblink.xyz/b/ember-412':''});
 const yy=y+110+bh;drawPost(x,yy+16,w,'Rune Hunter','runes straight from the feed. wild.',0);
 const k=seg(t,.4,1.2)-seg(t,5.4,6);caption('01 · THE POST','A link in a post…','…unfurls into a Buy button.',k);
}
function sceneB(t){bgGrid(t);
 const w=520,x=W/2-w/2-120,y=66,h=500;
 g.save();rr(g,x,y,w,h,18);g.clip();
 const typed=Math.floor(seg(t,6.9,8.6)*62),press=t>9.35&&t<9.6,done=t>11.2;
 drawBlinkBody(x,y,w,h,{typed,focus:t>6.8&&t<9,press,done});g.restore();rr(g,x,y,w,h,18);g.strokeStyle='#2f3336';g.lineWidth=1.5;g.stroke();
 // cursor: start low-right, move to the address field, then to the Buy button
 if(t<10){const p1=E(seg(t,6.2,6.8)),p2=E(seg(t,8.9,9.3));const ax=x+w*.75,ay=y+h-20,bx=x+150,by=y+404,cx2=x+w/2+30,cy2=y+456;
  cursor(ax+(bx-ax)*p1+(cx2-bx)*p2,ay+(by-ay)*p1+(cy2-by)*p2)}
 // wallet popup
 const wp=E(seg(t,9.6,10.2))*(1-seg(t,11.1,11.5));
 if(wp>0){const wx=W-420+(1-wp)*200,wy=150;g.globalAlpha=wp;rr(g,wx,wy,360,330,20);g.fillStyle='#1c1c22';g.fill();g.strokeStyle='#33333d';g.stroke();
  txt('Approve transaction',wx+24,wy+44,'700 21px system-ui,sans-serif','#fff');txt('satblink.xyz wants you to sign',wx+24,wy+70,'14px system-ui,sans-serif','#9a9aa8');
  [['Send','0.1175 SOL'],['To','Satblink escrow'],['Order','7f3a…c21e'],['Network fee','0.000005 SOL']].forEach(([a,b],k)=>{txt(a,wx+24,wy+112+k*32,'15px system-ui,sans-serif','#9a9aa8');txt(b,wx+336,wy+112+k*32,'15px "IBM Plex Mono",monospace','#fff','right')});
  const ok=t>10.8;rr(g,wx+186,wy+262,150,46,12);g.fillStyle=ok?'#d4bfff':'#b18cff';g.fill();txt(ok?'Approved':'Approve',wx+261,wy+291,'700 16px system-ui,sans-serif','#111','center');
  rr(g,wx+24,wy+262,150,46,12);g.strokeStyle='#44444f';g.stroke();txt('Reject',wx+99,wy+291,'600 16px system-ui,sans-serif','#ccc','center');
  if(t>10.1&&t<10.9)cursor(wx+250,wy+290-20*(1-seg(t,10.1,10.6)));g.globalAlpha=1}
 const k=seg(t,6.3,7)-seg(t,11.4,12);caption('02 · ONE SIGNATURE','Paste a bc1p address. Sign once.','The quote is locked for 180 seconds.',k);
}
function sceneC(t){bgGrid(t);
 const vx=470,vy=210,vw=300,vh=230;
 // vault
 rr(g,vx,vy,vw,vh,26);g.fillStyle='#14201e';g.fill();g.strokeStyle='#7ad8c8';g.lineWidth=2.5;g.stroke();
 txt('ESCROW',vx+vw/2,vy+40,'600 15px "IBM Plex Mono",monospace','#7ad8c8','center');
 const lockY=vy+110;g.strokeStyle='#7ad8c8';g.lineWidth=7;g.beginPath();g.arc(vx+vw/2,lockY-14,26,Math.PI,0);g.stroke();rr(g,vx+vw/2-40,lockY-12,80,62,12);g.fillStyle='#7ad8c8';g.fill();
 txt('order 7f3a…c21e',vx+vw/2,vy+vh-26,'14px "IBM Plex Mono",monospace','#b4aa9d','center');
 // timer ring
 const tp=seg(t,13.4,17.6);g.strokeStyle='#2c3a37';g.lineWidth=6;g.beginPath();g.arc(vx+vw/2,vy+vh/2,200,0,7);g.stroke();g.strokeStyle='#f7931a';g.beginPath();g.arc(vx+vw/2,vy+vh/2,200,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-tp*.4));g.stroke();
 txt(`quote ${Math.ceil(180-tp*72)}s`,vx+vw/2,vy-112,'600 16px "IBM Plex Mono",monospace','#ffb547','center');
 // coin
 const cp=E(seg(t,12.2,13.6));if(cp<1)solCoin(120+(vx+vw/2-120)*cp,360-Math.sin(cp*Math.PI)*120,46*(1-cp*.5));
 txt('0.1175 SOL',120,300,'700 22px Unbounded,sans-serif','#7ad8c8','center',1-seg(t,12.2,12.8));
 // market
 const mk=seg(t,14.2,14.8);const mx=880,my=150;g.globalAlpha=mk;rr(g,mx,my,340,360,20);g.fillStyle='#17130f';g.fill();g.strokeStyle='#382e24';g.lineWidth=1.5;g.stroke();
 txt('BITCOIN MARKET',mx+24,my+38,'600 14px "IBM Plex Mono",monospace','#f7931a');
 const rows=[['#71,204,118','240,000'],['#71,198,402','262,500'],['#71,301,777','275,000'],['#70,999,013','299,000'],['#71,410,560','310,000']];
 const hl=seg(t,15,16.4),bought=t>16.4;
 rows.forEach((r,k)=>{const ry=my+64+k*54;if(k===0&&hl>0){g.fillStyle=bought?'rgba(79,209,139,.18)':'rgba(247,147,26,'+(.25*Math.abs(Math.sin(t*6)))+')';rr(g,mx+12,ry,316,44,10);g.fill()}
  txt('Inscription '+r[0],mx+24,ry+28,'15px "IBM Plex Sans",sans-serif','#f6f0e8');txt(k===0&&bought?'BOUGHT':r[1]+' sats',mx+316,ry+28,'600 14px "IBM Plex Mono",monospace',k===0&&bought?'#4fd18b':'#b4aa9d','right')});
 g.globalAlpha=1;
 if(mk>0){g.strokeStyle='#f7931a';g.setLineDash([8,10]);g.lineDashOffset=-t*40;g.lineWidth=2;g.globalAlpha=mk;g.beginPath();g.moveTo(vx+vw,vy+vh/2);g.lineTo(mx,my+90);g.stroke();g.setLineDash([]);g.globalAlpha=1}
 const k=seg(t,12.3,13)-seg(t,17.4,18);caption('03 · ESCROW → MARKET','Escrow holds your SOL.','We buy the item on Bitcoin. If we can\'t, you get your SOL back.',k);
}
function sceneD(t){bgGrid(t);
 const shift=E(seg(t,18.2,19.4))*0;
 const base=180,bs=110;
 for(let k=0;k<4;k++)cube(60+k*170,base,bs,.5+k*.1,0,'#'+(927400+k));
 // new block forms
 const fp=E(seg(t,18.8,20.2));const nx=60+4*170;
 cube(nx,base+(1-fp)*-80,bs,fp,seg(t,20.6,21.4)*(1-seg(t,21.4,22.4)),fp>.9?'#927404':'');
 g.strokeStyle='rgba(247,147,26,.5)';g.lineWidth=2;for(let k=0;k<4;k++){g.beginPath();g.moveTo(60+k*170+bs+30,base+bs/2);g.lineTo(60+(k+1)*170,base+bs/2);g.stroke()}
 // inscription tile drops into block
 const ip=E(seg(t,19.6,20.6));if(ip<1){const ix=nx+bs/2-28,iy=40+(base+bs/2-28-40)*ip;g.save();g.globalAlpha=1-ip*.4;rr(g,ix,iy,56,56,10);g.fillStyle='#f7931a';g.fill();txt('₿',ix+28,iy+40,'900 32px Arial','#120a03','center');g.restore()}
 if(t>20.9){const a=seg(t,20.9,21.3);rr(g,nx-6,base+bs+20,140,34,17);g.fillStyle=`rgba(79,209,139,${.2*a})`;g.fill();txt('1 confirmation',nx+64,base+bs+42,'600 14px "IBM Plex Mono",monospace','#4fd18b','center',a)}
 // arrow to wallet
 const wp=E(seg(t,21.4,22.4));g.globalAlpha=wp;const wx=900,wy=330;rr(g,wx,wy,330,190,22);g.fillStyle='#12201a';g.fill();g.strokeStyle='#4fd18b';g.lineWidth=2;g.stroke();
 txt('YOUR TAPROOT WALLET',wx+24,wy+38,'600 14px "IBM Plex Mono",monospace','#4fd18b');txt('bc1p0xlx…k5jj0',wx+24,wy+66,'15px "IBM Plex Mono",monospace','#b4aa9d');
 rr(g,wx+24,wy+86,76,76,12);g.fillStyle='#f7931a';g.fill();txt('₿',wx+62,wy+137,'900 44px Arial','#120a03','center');
 txt('Inscription',wx+118,wy+114,'700 18px "IBM Plex Sans",sans-serif','#f6f0e8');txt('#71,204,118',wx+118,wy+140,'600 18px "IBM Plex Mono",monospace','#f6f0e8');
 if(t>22.6){const a=E(seg(t,22.6,23));g.fillStyle='#4fd18b';g.beginPath();g.arc(wx+300,wy+36,16*a,0,7);g.fill();g.strokeStyle='#0b0806';g.lineWidth=3;g.beginPath();g.moveTo(wx+292,wy+36);g.lineTo(wx+298,wy+42);g.lineTo(wx+308,wy+30);g.stroke()}
 g.globalAlpha=1;
 if(wp>0){g.strokeStyle='#4fd18b';g.setLineDash([8,10]);g.lineDashOffset=-t*40;g.lineWidth=2;g.globalAlpha=wp;g.beginPath();g.moveTo(nx+bs/2,base+bs+60);g.quadraticCurveTo(nx+bs/2,wy+95,wx,wy+95);g.stroke();g.setLineDash([]);g.globalAlpha=1}
 const k=seg(t,18.3,19)-seg(t,23.4,24);caption('04 · DELIVERED','Lands in your taproot wallet.','About one Bitcoin block. No bridge, no BTC needed up front.',k);
}
function sceneE(t){bgGrid(t);
 if(t<27.3){
  const cx=W/2,cy=300;const nodes=[[-330,-120],[330,-130],[-380,120],[360,110],[-150,210],[170,220],[-90,-200],[110,-210]];
  nodes.forEach(([dx,dy],k)=>{const a=E(seg(t,24.3+k*.28,24.8+k*.28));if(a<=0)return;
   g.strokeStyle='rgba(247,147,26,.45)';g.lineWidth=2;g.beginPath();g.moveTo(cx,cy);g.lineTo(cx+dx*a,cy+dy*a);g.stroke();
   g.globalAlpha=a;rr(g,cx+dx*a-70,cy+dy*a-26,140,52,14);g.fillStyle='#17130f';g.fill();g.strokeStyle='#382e24';g.stroke();g.fillStyle='#7ad8c8';g.beginPath();g.arc(cx+dx*a-46,cy+dy*a,12,0,7);g.fill();txt('reshare',cx+dx*a+6,cy+dy*a+6,'15px "IBM Plex Sans",sans-serif','#f6f0e8','center');
   const fl=seg(t,24.9+k*.28,26.2+k*.28);if(fl>0&&fl<1)txt('+0.5%',cx+dx*a,cy+dy*a-36-fl*40,'700 18px Unbounded,sans-serif','#f7931a','center',1-fl);g.globalAlpha=1});
  rr(g,cx-110,cy-40,220,80,18);g.fillStyle='#2a1a08';g.fill();g.strokeStyle='#f7931a';g.lineWidth=2;g.stroke();txt('your post',cx,cy+8,'700 20px Unbounded,sans-serif','#f6f0e8','center');
  const earn=(seg(t,24.6,27)*1.84).toFixed(2);txt('referral earnings',W-60,H-118,'600 14px "IBM Plex Mono",monospace','#b4aa9d','right');txt(earn+' SOL',W-60,H-76,'800 36px Unbounded,sans-serif','#7ad8c8','right');
  const k=seg(t,24.3,24.9)-seg(t,26.8,27.3);caption('05 · IT SPREADS','Every share is a storefront.','Whoever shares the link earns 0.5% of the sale.',k);
 }else{
  const a=E(seg(t,27.3,28.2));g.globalAlpha=a;
  const gr=g.createRadialGradient(W/2,H/2,10,W/2,H/2,520);gr.addColorStop(0,'rgba(247,147,26,.25)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,W,H);
  g.lineWidth=10;g.strokeStyle='#f7931a';rr(g,W/2-118,190,100,90,45);g.stroke();g.strokeStyle='#7ad8c8';rr(g,W/2-48,190,100,90,45);g.stroke();g.fillStyle='#fff';g.beginPath();g.arc(W/2-33,235,10,0,7);g.fill();
  txt('Satblink',W/2,380,'800 80px Unbounded,sans-serif','#f6f0e8','center',a);
  txt('Buy Bitcoin from the timeline.',W/2,440,'500 28px "IBM Plex Sans",sans-serif','#ffb547','center',a);
  txt('Pay SOL  ·  get ordinals & runes on Bitcoin  ·  share & earn',W/2,500,'18px "IBM Plex Mono",monospace','#b4aa9d','center',a*seg(t,28.2,28.8));g.globalAlpha=1}
}
const SC=[[0,6,sceneA],[6,12,sceneB],[12,18,sceneC],[18,24,sceneD],[24,30,sceneE]];
function trailerAt(t){g.clearRect(0,0,W,H);for(const [a,b,f] of SC)if(t>=a&&t<b){f(t);break}
 const f=Math.min(seg(t,0,.4),1-seg(t,29.4,30));for(const [a] of SC){if(a===0)continue;const d=Math.abs(t-a);if(d<.35)g.fillStyle=`rgba(8,6,4,${1-d/.35})`,g.fillRect(0,0,W,H)}
 if(f<1){g.fillStyle=`rgba(0,0,0,${1-f})`;g.fillRect(0,0,W,H)}
 g.fillStyle='#f7931a';g.fillRect(0,H-4,W*t/30,4)}
window.__trailer=t=>trailerAt(t);
function trailer(){
 const play=$('#tvPlay'),seek=$('#tvSeek'),tm=$('#tvTime');let t=0,playing=!RM,vis=false,last=0;
 const chap=$('#chapters');[['Post',0],['Sign',6],['Escrow',12],['Delivered',18],['Spreads',24]].forEach(([n,s])=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>{t=s+.6;draw()};b.dataset.s=s;chap.append(b)});
 const fm=x=>`${Math.floor(x/60)}:${String(Math.floor(x%60)).padStart(2,'0')}`;
 function draw(){trailerAt(t);seek.value=t;tm.textContent=`${fm(t)} / 0:30`;$$('#chapters button').forEach(b=>b.classList.toggle('on',t>=+b.dataset.s&&t<+b.dataset.s+6))}
 function loop(now){const dt=Math.min(.05,(now-last)/1000);last=now;if(playing&&vis){t=(t+dt)%30;draw()}requestAnimationFrame(loop)}
 const setP=p=>{playing=p;play.textContent=p?'Pause':'Play';play.setAttribute('aria-label',p?'Pause film':'Play film')};setP(playing);
 play.onclick=()=>setP(!playing);seek.oninput=()=>{t=+seek.value;draw()};
 new IntersectionObserver(es=>vis=es[0].isIntersecting,{threshold:.2}).observe(tv);
 t=RM?21.8:.9;draw();requestAnimationFrame(n=>{last=n;loop(n)});
}

/* ========== BUILDER ========== */
let kind='inscription',sel=0,orderCount=0;
const pT=$('#pText'),bImg=$('#bImg'),bTitle=$('#bTitle'),bDesc=$('#bDesc'),bBtc=$('#bBtc'),bBuy=$('#bBuy'),btcErr=$('#btcErr');
const amt=$('#amt');let runeAmt=25000n;
function cur(){return LIST[kind][sel]}
function listingSats(){const it=cur();return kind==='rune'?it.unit*runeAmt:it.price}
function renderListings(){const box=$('#listings');box.innerHTML='';LIST[kind].forEach((it,i)=>{const b=document.createElement('button');b.type='button';b.className='listing';b.setAttribute('aria-pressed',i===sel);
 b.innerHTML=`<img class="th" alt="" src="${art(it,kind)}"><span><b>${it.title}</b><small>${kind==='rune'?it.sub:it.sub+' · '+fmt(Number(it.price))+' sats'}</small></span>`;b.onclick=()=>{sel=i;renderListings();render()};box.append(b)})}
function shareUrl(){const it=cur();const ref=$('#refW').value.trim();const api=`https://satblink.xyz/api/actions/buy/${kind}/${encodeURIComponent(it.id)}${B58.test(ref)?'?ref='+ref:''}`;return 'https://dial.to/?action=solana-action:'+encodeURIComponent(api)}
function render(){
 const it=cur(),q=quote(listingSats());
 $('#amtField').hidden=kind!=='rune';$('#amtO').textContent=fmt(Number(runeAmt))+' '+it.sym;
 const ref=$('#refW').value.trim();$('#refErr').textContent=ref&&!B58.test(ref)?'That does not look like a Solana address. The link will have no referrer.':'';
 const short='satblink.xyz/b/'+(kind==='rune'?it.id.split('•')[0].toLowerCase():it.title.replace(/\D/g,'').slice(-4));
 pT.innerHTML='';pT.append(document.createTextNode(($('#postTxt').value||'').slice(0,280)+'\n'));const a=document.createElement('a');a.href='#try';a.textContent=short;pT.append(a);
 bImg.src=art(it,kind);bImg.alt=it.title+' artwork (sample)';bTitle.textContent=kind==='rune'?`${fmt(Number(runeAmt))} ${it.title}`:it.title;
 bDesc.textContent=kind==='rune'?`${it.unit} sats per ${it.sym}. Pay in SOL, receive on Bitcoin. If we can't buy it, you get your SOL back.`:`${fmt(Number(q.listingSats))} sats (~${sol(q.listLamports)} SOL) + 2% fee + network fee. Pay in SOL, receive on Bitcoin.`;
 bBuy.textContent=`Buy for ${sol(q.lamports)} SOL`;
 const rb=$('#bRuneBtns');rb.hidden=kind!=='rune';if(kind==='rune'){rb.innerHTML='';[10000n,100000n].forEach(n=>{const b=document.createElement('button');b.type='button';b.textContent='Set '+fmt(Number(n));b.onclick=()=>{runeAmt=n;amt.value=Number(n);render()};rb.append(b)})}
 $('#bd').innerHTML=`<tr><td>Listing${kind==='rune'?` (${fmt(Number(runeAmt))} × ${it.unit} sats)`:''}</td><td>${fmt(Number(q.listingSats))} sats</td></tr><tr><td>Satblink fee (2%)</td><td>${fmt(Number(q.fee))} sats</td></tr><tr><td>Bitcoin network fee</td><td>${fmt(Number(q.net))} sats</td></tr><tr><td>Buyer pays</td><td>${sol(q.lamports)} SOL</td></tr>`;
 $('#shareUrl').value=shareUrl();
 renderCode();
}
$$('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;sel=0;$$('[data-kind]').forEach(x=>x.setAttribute('aria-pressed',x===b));renderListings();render();resetTrack()});
amt.oninput=()=>{runeAmt=BigInt(amt.value);render()};
$('#postTxt').oninput=render;$('#refW').oninput=render;
$('#copy').onclick=async()=>{const i=$('#shareUrl');i.select();let ok=false;try{await navigator.clipboard.writeText(i.value);ok=true}catch(e){try{ok=document.execCommand('copy')}catch(_){}}$('#copyMsg').textContent=ok?'Copied. Paste it into any post.':'Selected: press Ctrl+C or ⌘C to copy.'};
$('#demoAddr').onclick=()=>{bBtc.value='bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0';btcErr.textContent='';bBtc.focus()};

/* code tabs */
let tab='get',lastPost=null;
const hl=s=>s.replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c])).replace(/("(?:[^"\\]|\\.)*")(\s*:)?/g,(m,a,b)=>b?`<span class="k">${a}</span>${b}`:`<span class="s">${a}</span>`).replace(/\b(\d+(?:\.\d+)?)\b(?![^<]*>)/g,'<span class="n">$1</span>');
function renderCode(){
 const it=cur(),q=quote(listingSats());const base=`https://satblink.xyz/api/actions/buy/${kind}/${encodeURIComponent(it.id)}`;const ref=$('#refW').value.trim();const rq=B58.test(ref)?'&ref='+ref:'';
 const btc={name:'btc',label:'Your Bitcoin taproot address (bc1p…)',required:true};
 const get={type:'action',icon:`https://satblink.xyz/icon/${kind}/${encodeURIComponent(it.id)}.svg`,title:it.title,description:bDesc.textContent,label:'Buy with SOL',links:{actions:kind==='rune'?[{type:'transaction',label:'Buy 1000',href:`${base}?amount=1000&btc={btc}${rq}`,parameters:[btc]},{type:'transaction',label:'Buy amount',href:`${base}?amount={amount}&btc={btc}${rq}`,parameters:[{name:'amount',type:'number',label:'Amount (1000–2000000)',required:true},btc]}]:[{type:'transaction',label:`Buy for ~${sol(q.lamports)} SOL`,href:`${base}?btc={btc}${rq}`,parameters:[btc]}]}};
 const post=lastPost||{type:'transaction',transaction:'AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAgS…(base64, unsigned)',message:`Order 7f3ac21e09b5d4e1: ${sol(q.lamports)} SOL for ${it.title}, delivered to bc1p0xlx…k5jj0. Quote valid 180s.`,links:{next:{type:'post',href:'https://satblink.xyz/api/actions/paid?order=7f3ac21e09b5d4e1'}}};
 const tests=`$ npm test

ok 1 - actions.json and CORS preflight
ok 2 - GET returns a valid action card for an inscription
ok 3 - GET for a rune offers fixed and custom amounts
ok 4 - POST returns an unsigned tx: buyer pays escrow the quoted
       lamports, tagged with reference + memo
ok 5 - POST rune order prices by amount and records referral
ok 6 - POST rejects bad input with a message
ok 7 - worker: pays -> buys on Bitcoin; underpaid or late -> refund
ok 8 - checkPayment rejects wrong payer and memo
ok 9 - BIP-350 valid mainnet vectors
ok 10 - BIP-350 invalid vectors are rejected
ok 11 - quote math is exact integer math
ok 12 - fee waiver and validation
ok 13 - signed quotes: valid, tampered, expired
ok 14 - icon route serves an SVG with the listing name escaped
# tests 14
# pass 14
# fail 0`;
 const box=$('#codeBox');box.innerHTML=tab==='tests'?tests.replace(/ok (\d+)/g,'<span class="k">ok</span> $1').replace(/# pass 14/,'<span class="k"># pass 14</span>'):hl(JSON.stringify(tab==='get'?get:post,null,2));
}
$$('[role=tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;$$('[role=tab]').forEach(x=>x.setAttribute('aria-selected',x===b));renderCode()});

/* buy flow */
const wallet=$('#wallet');let timerI=null,flowT=[];
function resetTrack(){flowT.forEach(clearTimeout);flowT=[];clearInterval(timerI);$('#bTrack').hidden=true;$('#bForm').hidden=false;lastPost=null;renderCode()}
bBuy.onclick=()=>{const e=checkTaproot(bBtc.value);btcErr.textContent=e||'';if(e){bBtc.focus();return}
 const it=cur(),q=quote(listingSats());const oid=Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>b.toString(16).padStart(2,'0')).join('');
 $('#wDl').innerHTML=`<dt>Send</dt><dd>${sol(q.lamports)} SOL</dd><dt>To</dt><dd>Satblink escrow</dd><dt>Order</dt><dd>${oid.slice(0,4)}…${oid.slice(-4)}</dd><dt>Network fee</dt><dd>0.000005 SOL</dd><dt>Receive on Bitcoin</dt><dd>${kind==='rune'?fmt(Number(runeAmt))+' '+it.sym:it.title}</dd>`;
 wallet.hidden=false;wallet.dataset.oid=oid;$('#wYes').focus();
 lastPost={type:'transaction',transaction:'(base64 transaction: 1 transfer + memo, signed by nobody yet)',message:`Order ${oid}: ${sol(q.lamports)} SOL for ${kind==='rune'?fmt(Number(runeAmt))+' '+it.title:it.title}, delivered to ${bBtc.value.trim().toLowerCase().slice(0,8)}…${bBtc.value.trim().slice(-6)}. Quote valid 180s.`,links:{next:{type:'post',href:`https://satblink.xyz/api/actions/paid?order=${oid}`}}};
 tab='post';$$('[role=tab]').forEach(x=>x.setAttribute('aria-selected',x.dataset.tab==='post'));renderCode();
};
const closeW=()=>{wallet.hidden=true;bBuy.focus()};
$('#wNo').onclick=()=>{closeW();btcErr.textContent='You rejected the transaction. Nothing was sent.'};
wallet.addEventListener('keydown',e=>{if(e.key==='Escape')$('#wNo').click();if(e.key==='Tab'){const f=[$('#wNo'),$('#wYes')];if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f[1].focus()}else if(!e.shiftKey&&document.activeElement===f[1]){e.preventDefault();f[0].focus()}}});
$('#wYes').onclick=()=>{wallet.hidden=true;runFlow(wallet.dataset.oid)};
function runFlow(oid){
 $('#bForm').hidden=true;$('#bTrack').hidden=false;$('#again').hidden=true;$('#trkTitle').textContent='Order '+oid;
 const it=cur();const what=kind==='rune'?fmt(Number(runeAmt))+' '+it.title:it.title;
 const steps=[['Payment confirmed on Solana',900],['SOL locked in escrow · quote checked',1300],[`Buying ${what} on a Bitcoin market`,2200],['Purchase broadcast to the mempool',1800],['1 Bitcoin confirmation',2600],['Delivered to your taproot wallet',700]];
 const ol=$('#stepper');ol.innerHTML=steps.map(s=>`<li><i></i>${s[0]}</li>`).join('');const lis=[...ol.children];
 let left=180;$('#timer').textContent='quote 180s';clearInterval(timerI);timerI=setInterval(()=>{left--;$('#timer').textContent=left>0?`quote ${left}s`:'';if(left<=0)clearInterval(timerI)},1000);
 let acc=0;const sp=RM?.15:1;
 steps.forEach((s,k)=>{flowT.push(setTimeout(()=>{lis[k].className='on';if(k)lis[k-1].className='done',lis[k-1].firstChild.textContent='✓'},acc*sp));acc+=s[1]});
 flowT.push(setTimeout(()=>{lis.at(-1).className='done';lis.at(-1).firstChild.textContent='✓';clearInterval(timerI);$('#timer').textContent='done';$('#again').hidden=false;orderCount++},acc*sp));
}
$('#again').onclick=()=>{resetTrack();bBtc.focus()};

/* ========== REFERRALS ========== */
function refCalc(){const p=+$('#rPosts').value,v=+$('#rViews').value,c=+$('#rConv').value,s=+$('#rSize').value;
 $('#oPosts').textContent=p;$('#oViews').textContent=fmt(v);$('#oConv').textContent=c.toFixed(2)+'%';$('#oSize').textContent=s.toFixed(2)+' SOL';
 const vol=p*v*(c/100)*s;$('#oVol').textContent=vol>=100?fmt(Math.round(vol)):vol.toFixed(2);$('#oWeek').textContent=(vol*.005).toFixed(vol*.005>=10?1:3)}
['rPosts','rViews','rConv','rSize'].forEach(id=>$('#'+id).oninput=refCalc);refCalc();
const board=[['ordi.collector',4.212],['rune.hunter',3.877],['glyph.club',2.954],['block.nine',2.130],['sat.sleuth',1.468]];
function drawBoard(fl){const ol=$('#board');board.sort((a,b)=>b[1]-a[1]);ol.innerHTML=board.map((b,i)=>`<li${b[0]===fl?' class="flash"':''}><span class="mono small">${i+1}</span><span>@${b[0]}</span><b>${b[1].toFixed(3)} SOL</b></li>`).join('')}
drawBoard();
function netAnim(){const c=$('#net'),x=c.getContext('2d');const w=800,h=600;let T=0,vis=false,last=0;
 const nodes=[{x:400,y:300,p:-1,r:30,t:0}];let seed=3;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let i=1;i<34;i++){const p=i<7?0:1+Math.floor(rnd()*Math.min(i-1,12));const P=nodes[p];const a=rnd()*6.283,d=(p===0?150:85)+rnd()*40;nodes.push({x:clamp(P.x+Math.cos(a)*d,30,770),y:clamp(P.y+Math.sin(a)*d,30,570),p,r:p===0?14:9,t:i*.32})}
 const sales=[];
 function draw(){x.clearRect(0,0,w,h);const cyc=T%14;
  nodes.forEach((n,i)=>{if(i===0)return;const a=E((cyc-n.t)/.6);if(a<=0)return;const P=nodes[n.p];x.strokeStyle='rgba(247,147,26,.35)';x.lineWidth=1.5;x.beginPath();x.moveTo(P.x,P.y);x.lineTo(P.x+(n.x-P.x)*a,P.y+(n.y-P.y)*a);x.stroke()});
  nodes.forEach((n,i)=>{const a=i===0?1:E((cyc-n.t-.4)/.5);if(a<=0)return;x.globalAlpha=a;x.fillStyle=i===0?'#f7931a':n.p===0?'#7ad8c8':'#5c5146';x.beginPath();x.arc(n.x,n.y,n.r*a,0,7);x.fill();x.globalAlpha=1});
  x.fillStyle='#120a03';x.font='700 18px Unbounded,sans-serif';x.textAlign='center';x.fillText('₿',400,307);
  if(!RM&&Math.random()<.06){const k=1+Math.floor(Math.random()*nodes.length-1);const n=nodes[Math.max(1,k)];if(cyc>n.t+1)sales.push({n,t:0})}
  for(let i=sales.length-1;i>=0;i--){const s=sales[i];s.t+=.016;x.globalAlpha=1-s.t;x.font='700 15px Unbounded,sans-serif';x.fillStyle='#f7931a';x.fillText('+0.5%',s.n.x,s.n.y-14-s.t*30);x.globalAlpha=1;if(s.t>=1)sales.splice(i,1)}
  x.textAlign='left';x.font='600 15px "IBM Plex Mono",monospace';x.fillStyle='#b4aa9d';const shown=nodes.filter(n=>cyc>n.t+.4).length;x.fillText(`${shown} posts reached`,20,30)}
 function loop(n){const dt=Math.min(.05,(n-last)/1000);last=n;if(vis){T+=dt;draw()}requestAnimationFrame(loop)}
 new IntersectionObserver(es=>vis=es[0].isIntersecting).observe(c);
 T=RM?13:6;draw();if(!RM)requestAnimationFrame(n=>{last=n;loop(n)});
 if(!RM)setInterval(()=>{if(!vis)return;const b=board[Math.floor(Math.random()*board.length)];b[1]+=+(Math.random()*.05).toFixed(3);drawBoard(b[0])},2600);
}

/* ========== TOKEN ========== */
function tok(){const s=+$('#stake').value,m=+$('#mvol').value;$('#oStake').textContent=fmt(s);$('#oMvol').textContent=m+' SOL';
 const t=s>=100000?2:s>=10000?1:0;$$('#tiers div').forEach(d=>d.classList.toggle('on',+d.dataset.t===t));
 const fee=[.02,.01,0][t];$('#save').textContent=(m*(.02-fee)).toFixed(2)}
['stake','mvol'].forEach(id=>$('#'+id).oninput=tok);tok();

/* boot */
renderListings();render();
function go(){hero();trailer();netAnim()}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(go,go);else go();
})();
