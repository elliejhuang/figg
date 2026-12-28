/* eslint-disable */
// Draws version 3 of the first meal plan video. See README.md for what goes in $SRC and how to run it.
import fs from 'node:fs'; import {spawn} from 'node:child_process'; import {createRequire} from 'node:module'; import path from 'node:path'; import {fileURLToPath} from 'node:url'
const HERE=path.dirname(fileURLToPath(import.meta.url)),SRC=process.env.SRC??'src',OUT=process.env.OUT??'out',MODS=process.env.NODE_MODS??process.cwd()+'/node_modules',FONTS=process.env.FONTS??'/usr/share/fonts/opentype/inter'
const {createCanvas,loadImage,GlobalFonts}=createRequire(MODS+'/')('@napi-rs/canvas')
for(const [f,n] of [['Regular','I4'],['Medium','I5'],['SemiBold','I6']])GlobalFonts.registerFromPath(`${FONTS}/Inter-${f}.otf`,n)
const W=1440,H=1800,FPS=60,SW=1206,SH=2622,TOTAL=17.8
const img=f=>loadImage(`${SRC}/${f}`), mk=(w,h)=>{const v=createCanvas(w,h),k=v.getContext('2d');k.imageSmoothingQuality='high';return[v,k]}
const cl=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), lerp=(a,b,k)=>a+(b-a)*k
const io=k=>{k=cl(k);return k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2}, out=k=>1-Math.pow(1-cl(k),4), at=(T,a,b)=>cl((T-a)/(b-a))
const back=(k,s=1.5)=>{k=cl(k);return 1+(s+1)*Math.pow(k-1,3)+s*Math.pow(k-1,2)} // lands with a small overshoot
const rr=(k,x,y,w,h,r)=>{k.beginPath();k.roundRect(x,y,w,h,r)}
const FIG='#5d3b66',LILAC='rgb(232,216,238)',INK='#1f1f1f',SOFT='#6e6e73',CREAM='#fdf6ee'
// ---- when things happen, in seconds
const t={plate:.95,page:1.12,copy:2.1,open:2.95,toClaude:3.05,copyReply:4.95,back:5.75,sheet:6.25,paste:7.35,week:7.5,add:9.35,fill:9.55,scroll:10.75,groc:13.3,end:16.05}
// ---- recordings
const cache=new Map(); const rec=async(d,r)=>{const n=d==='r1'?597:255,f=`${d}/${String(cl(Math.floor(r*60+1e-6)+1,1,n)).padStart(4,'0')}.png`;if(!cache.has(f)){if(cache.size>1)cache.delete(cache.keys().next().value);cache.set(f,await img(f))}return cache.get(f)}
const plan0=await img('r1/0184.png'),reply=await img('r1/0106.png'),status=await img('status.png')
const strip=(k,s)=>{k.save();k.globalCompositeOperation='multiply';for(const [x,w] of [[0,365],[822,SW-822]])k.drawImage(s,x,0,w,180,x,0,w,180);k.restore()} // skips the recording's red dot
const tabs=k=>{k.save();k.shadowColor='rgba(40,20,50,.28)';k.shadowBlur=50;k.shadowOffsetY=16;k.fillStyle='#52325a';rr(k,49,2254,1108,187,93);k.fill();k.restore();k.save();rr(k,49,2254,1108,187,93);k.clip();k.drawImage(plan0,0,2240,SW,215,0,2240,SW,215);k.restore()}
// ---- 1. Sunday: the app's own last-day Plan screen
const [sunday,sd]=mk(SW,SH),[ring,rg]=mk(300,300);{const b=await img('built.png'),q=SW/780,oy=118;sd.fillStyle='#fff';sd.fillRect(0,0,SW,SH);sd.drawImage(b,880,160,780,1300,0,oy,SW,1300*q)
 sd.fillStyle='#fff';sd.fillRect(40,oy+632*q,700,36*q);sd.fillStyle=SOFT;sd.font=`${26*q}px I5`;sd.fillText('Today · Sunday, Dec 27',48*q,oy+660*q)
 rr(sd,62,2140,SW-124,700,74);sd.fillStyle='rgb(251,218,221)';sd.fill();sd.save();rr(sd,62,2140,SW-124,700,74);sd.clip();sd.drawImage(b,50,1156,780,290,0,2140,SW,290*q);sd.restore()
 sd.save();sd.beginPath();sd.arc(1076,248,68,0,7);sd.clip();sd.drawImage(plan0,1008,186,136,132,1008,186,136,132);sd.restore()
 const [px,py,pr]=[390,216,88.5];rg.save();rg.beginPath();rg.arc(150,150,pr*q,0,7);rg.clip();rg.drawImage(b,880+px-97,160+py-97,194,194,0,0,300,300);rg.restore()
 sd.fillStyle='#fff';sd.fillRect(440,oy+120*q,330,88*q);sd.fillStyle=FIG;sd.fillRect(440,oy+208*q,330,100*q)
 strip(sd,status);tabs(sd)}
const PLATE=[603,118+216*SW/780]
// ---- 2. Plan next week: before the copy, and after it
const Q=SW/780,Q2=SW/760,[before,bf]=mk(SW,SH),[after,af]=mk(SW,SH),[bare,br]=mk(SW,SH),[home,hm]=mk(SW,SH);{const p=await img('page.png'),s=await img('sheets.png'),X=820,Y=1728
 bf.fillStyle=LILAC;bf.fillRect(0,0,SW,SH);bf.drawImage(p,X,Y+4,780,452,0,12+108*Q,SW,452*Q);bf.drawImage(p,X,Y+560,780,1128,0,12+560*Q,SW,1128*Q);{const L=40*Q,Rr=740*Q,b=12+572*Q,q=48*Q;bf.fillStyle=LILAC;for(const [x,cx] of [[L,L+q],[Rr,Rr-q]]){bf.beginPath();bf.moveTo(x,b-q);bf.lineTo(x,b+1);bf.lineTo(cx,b+1);bf.arc(cx,b-q,q,Math.PI/2,x<cx?Math.PI:0,x>cx);bf.fill()}}br.drawImage(before,0,0);strip(bf,status)
 af.drawImage(before,0,0);af.fillStyle=LILAC;af.fillRect(0,2060,SW,SH-2060);af.drawImage(s,104,144+440,760,340,0,2090-12*Q2,SW,340*Q2)
 br.drawImage(after,0,2060,SW,SH-2060,0,2060,SW,SH-2060);hm.drawImage(bare,0,0);strip(hm,plan0)}
const [blurred,bl]=mk(SW,SH);{bl.filter='blur(26px)';bl.drawImage(bare,-60,-60,SW+120,SH+120);bl.filter='none';bl.fillStyle='rgba(255,255,255,.6)';bl.fillRect(0,0,SW,SH);strip(bl,plan0)}
// ---- 3. the purple sheet, and the week it turns into
const PY=1679,WY=472,[purple,pu]=mk(SW,SH-PY),[white,wh]=mk(SW,SH-WY),[foot,fo]=mk(SW,400);const sheets=await img('sheets.png')
{rr(pu,0,0,SW,1400,84);pu.fillStyle=FIG;pu.fill();pu.drawImage(sheets,928,144+820,760,424,0,56*Q2,SW,424*Q2)
 rr(wh,0,0,SW,2400,84);wh.fillStyle='#fff';wh.fill();wh.drawImage(sheets,1752+30,144+240,700,132,30*Q2,4*Q2,700*Q2,132*Q2)
 fo.fillStyle='#fff';fo.fillRect(0,0,SW,400);fo.drawImage(sheets,1752,144+1148,760,120,0,38,SW,120*Q2)}
const week=JSON.parse(fs.readFileSync(`${HERE}/week.json`,'utf8')),[list,ls]=mk(SW,4200);let LH=0;{const u=SW/390,x=20*u,w=350*u;let y=12*u
 const text=(s,f,size,lead,col)=>{ls.font=`${size*u}px ${f}`;ls.fillStyle=col;let line='';const put=()=>{ls.fillText(line,x,y+lead*u*.5+size*u*.36);y+=lead*u;line=''};for(const word of s.split(' ')){const n=line?line+' '+word:word;if(ls.measureText(n).width>w){put();line=word}else line=n}put()}
 text(week.title,'I5',15,24,INK);y+=4*u;text(week.notes,'I4',15,24,SOFT);y+=12*u
 week.days.forEach(([d,m],i)=>{if(i){ls.fillStyle='#e6e6ea';ls.fillRect(x,y,w,3)}y+=12*u;text(d,'I5',15,24,INK);y+=4*u;text(m,'I4',13,20,SOFT);y+=12*u});y+=12*u;text(week.groceries,'I4',13,20,SOFT);LH=y}
const LTOP=688-WY,FTOP=2297-38-WY,LMAX=LH-(FTOP-LTOP)+10
// ---- 4. the plan filling up: the recording's first frame, taken apart into cards
const [c1,k1]=mk(SW,1030),[c2,k2]=mk(SW,1000);{k1.save();rr(k1,60,696-690,1086,1004,74);k1.clip();k1.drawImage(plan0,0,690,SW,1030,0,0,SW,1030);k1.restore()
 k2.save();rr(k2,60,1738-1730,1086,1000,74);k2.clip();k2.fillStyle='rgb(248,212,214)';k2.fillRect(0,0,SW,1000);k2.drawImage(plan0,0,1730,SW,505,0,0,SW,505);k2.drawImage(plan0,0,2475,SW,100,0,745,SW,100);k2.restore()}
// ---- Figg's plates, each with one of its own meal icons
const colors={GLAZE:CREAM,YOLK:'#f4b860',LEAF:'#7f9a6a',LEAF_LIGHT:'#b9cc9f',FLESH:'#d8495c',ROSE:'#f3a9b8',PEAR:'#d9d27c',MAUVE:'#b99ac6',COCOA:'#8f5a4c',COCOA_LIGHT:'#b47a66',CRUST:'#e3ab72',BLUSH:'#fce4e6',LINE:FIG,SKIN:FIG}
const art=fs.readFileSync(`${HERE}/../../src/components/food-icons.tsx`,'utf8')
const icon=async n=>{const m=art.match(new RegExp(`\\n  ${n}: \\(\\n([\\s\\S]*?)\\n  \\),`))[1].replace(/<\/?>/g,'').replace(/\{\.\.\.ink\} strokeWidth="[\d.]+"/g,'{...ink}').replace(/\{\.\.\.ink\}/g,`stroke="${FIG}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"`).replace(/=\{(\w+)\}/g,(_,c)=>`="${colors[c]}"`).replace(/stroke(Width|Linecap|Linejoin)/g,(_,c)=>'stroke-'+c.toLowerCase())
 return loadImage(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 48 48" fill="none">${m}</svg>`))}
const plates=[];{const p=await img('plates.png');for(const [i,n] of [[3,'breakfast'],[1,'lunch'],[8,'snack'],[2,'dinner'],[6,'dessert'],[0,'groceries']]){const [v,k]=mk(600,600),x=2048*[.1815,.5,.8185][i%3],y=2048*[.1815,.5,.8185][i/3|0];k.save();k.beginPath();k.arc(300,300,293,0,7);k.clip();k.drawImage(p,x-278,y-278,556,556,0,0,600,600);k.restore();k.fillStyle=CREAM;k.beginPath();k.arc(300,300,150,0,7);k.fill();k.drawImage(await icon(n),180,180,240,240);plates.push(v)}}
// [x, y, size, when, turn] around the phone, on the 1440x1800 picture
const spots=[[168,560,250,0,-14],[1285,430,236,.07,12],[1262,1010,262,.14,-10],[186,1060,230,.21,10],[215,1510,240,.28,-8],[1236,1530,232,.35,14]]
// ---- the copied reply, as one small card
const [card,cd]=mk(1158,1560);{rr(cd,0,0,1158,1560,80);cd.fillStyle='#fff';cd.fill();cd.save();cd.clip();cd.drawImage(reply,14,345,1158,1560,0,0,1158,1560);cd.restore();cd.strokeStyle='rgba(93,59,102,.28)';cd.lineWidth=10;rr(cd,5,5,1148,1550,75);cd.stroke()}
// ---- what's on the phone's screen
const [scr,s]=mk(SW,SH)
const draw1={
 figg0(k,T){k.drawImage(sunday,0,0);const p=out(at(T,t.plate-.12,t.plate)),r=back(at(T,t.plate,t.plate+.5),1.2),sc=1+.02*Math.sin(T*5)*(1-p)-.1*p+.1*r;k.save();k.translate(...PLATE);k.rotate(Math.PI*r+.05*Math.sin(T*5)*(1-p));k.scale(sc,sc);k.drawImage(ring,-150,-150);k.restore()},
 page(k,T){k.drawImage(before,0,0);const a=at(T,t.copy+.03,t.copy+.11);if(a>0){k.globalAlpha=a;k.drawImage(after,0,0);k.globalAlpha=1}press(k,T,t.copy,62,2090,1082,174,70);press(k,T,t.open,54,2388,1098,148,60)},
 async claude(k,T){k.drawImage(await rec('r1',cl(.25+T-t.toClaude-.3,.25,1.75)),0,0,SW,SH)},
 sheet(k,T){k.drawImage(home,0,0);const a=at(T,t.sheet,t.sheet+.2);if(a<=0)return;k.globalAlpha=a;k.drawImage(blurred,0,0);k.globalAlpha=1
  const w=at(T,t.week,t.week+.32),u=at(T,t.sheet,t.sheet+.36);if(w<1){k.globalAlpha=cl(u*2)*(1-w);const y=PY+(1-out(u))*420;k.drawImage(purple,0,y);k.globalAlpha=1;press(k,T,t.paste,52,1908,1102,437,74)}
  if(w>0){const y=WY+(1-out(w))*700;k.globalAlpha=cl(w*3);k.save();k.shadowColor='rgba(0,0,0,.08)';k.shadowBlur=96;k.shadowOffsetY=-24;k.drawImage(white,0,y);k.restore();k.save();k.beginPath();k.rect(0,y+LTOP,SW,FTOP-LTOP);k.clip();k.drawImage(list,0,y+LTOP-LMAX*io(at(T,t.week+.55,t.add-.45)));k.restore();k.drawImage(foot,0,y+FTOP);k.globalAlpha=1;press(k,T,t.add,63,2297,1082,175,70)}},
 async plan(k,T){const r=T-t.fill;if(r>.95){return k.drawImage(await rec('r1',T<t.scroll?3.05:lerp(3.08,9.55,ramp(at(T,t.scroll,t.groc-.35)))),0,0,SW,SH)}
  k.fillStyle='#fff';k.fillRect(0,0,SW,SH);k.drawImage(plan0,0,0,SW,680,0,0,SW,680)
  for(const [c,y,d] of [[c1,690,.1],[c2,1730,.2]]){const a=at(r,d,d+.55);if(a<=0)continue;const z=.9+.1*back(a,1.8);k.save();k.globalAlpha=cl(a*4);k.translate(603,y+(1-back(a,1.3))*500+400);k.scale(z,z);k.drawImage(c,-603,-400);k.restore()}
  tabs(k);const f=at(r,.8,.92);if(f>0){k.globalAlpha=f;k.drawImage(plan0,0,0,SW,SH);k.globalAlpha=1}},
 async list(k,T){k.drawImage(await rec('r2',T<t.groc+1.5?.62+(T-t.groc):lerp(2.12,4.1,at(T,t.groc+1.5,t.groc+3.48))),0,0,SW,SH)}}
// eases into the scroll and out of it, and holds one speed between
const ramp=k=>{const a=.18,v=1/(1-a);return k<a?v*k*k/(2*a):k>1-a?1-v*(1-k)*(1-k)/(2*a):v*(k-a/2)}
function press(k,T,when,x,y,w,h,r){const a=Math.min(at(T,when-.06,when),1-at(T,when+.06,when+.22));if(a>0){k.globalAlpha=a*.14;k.fillStyle='#000';rr(k,x,y,w,h,r);k.fill();k.globalAlpha=1}}
const side=async(T,k,a,b,dir)=>{const G=SW+60;s.fillStyle='#17141a';s.fillRect(0,0,SW,SH);for(const [f,x] of [[a,-dir*k*G],[b,dir*(1-k)*G]]){s.save();s.translate(x,0);rr(s,0,0,SW,SH,186);s.clip();await f(s,T);if(f===draw1.claude){s.fillStyle='#fbfbfb';rr(s,372,34,442,124,62);s.fill()}s.restore()}}
async function screen(T){s.globalAlpha=1
 if(T<t.page)return draw1.figg0(s,T)
 if(T<t.page+.42){const k=out(at(T,t.page,t.page+.42));draw1.figg0(s,T);s.fillStyle=`rgba(40,20,50,${.18*k})`;s.fillRect(0,0,SW,SH);s.save();s.translate((1-k)*SW,0);await draw1.page(s,T);s.restore();return}
 if(T<t.toClaude)return draw1.page(s,T)
 if(T<t.toClaude+.5)return side(T,io(at(T,t.toClaude,t.toClaude+.5)),draw1.page,draw1.claude,1)
 if(T<t.back)return draw1.claude(s,T)
 if(T<t.back+.5)return side(T,io(at(T,t.back,t.back+.5)),draw1.claude,draw1.sheet,-1)
 if(T<t.fill)return draw1.sheet(s,T)
 if(T<t.groc)return (async()=>{await draw1.plan(s,T);const k=at(T,t.fill,t.fill+.26);if(k<1){s.save();s.globalAlpha=1-k;s.drawImage(blurred,0,0);s.globalAlpha=1;const y=WY+k*k*(SH-WY+80);s.drawImage(white,0,y);s.beginPath();s.rect(0,y+LTOP,SW,FTOP-LTOP);s.save();s.clip();s.drawImage(list,0,y+LTOP-LMAX);s.restore();s.drawImage(foot,0,y+FTOP);s.restore()}})()
 return draw1.list(s,T)}
// ---- camera: [time, zoom, x, y on the screen]
const C=[603,1311],cam=[[0,1.5,603,760],[1.0,1.56,603,740],[1.75,1.42,603,1900],[2.75,1.42,603,1900],[3.35,1,...C],[4.0,1,...C],[4.6,1.62,603,1830],[5.1,1.62,603,1830],[5.75,1,...C],[6.3,1,...C],[6.95,1.42,603,1990],[7.45,1.42,603,1990],[7.9,1.2,603,1500],[8.45,1.2,603,1500],[9.0,1.36,603,2120],[9.42,1.36,603,2120],[10.05,1,...C],[13.0,1,...C],[13.35,1.05,603,1360],[14.2,1,...C],[TOTAL,1,...C]]
function camera(T){let i=1;while(i<cam.length-1&&T>cam[i][0])i++;const a=cam[i-1],b=cam[i],k=io((T-a[0])/(b[0]-a[0]));return[Math.exp(lerp(Math.log(a[1]),Math.log(b[1]),k)),lerp(a[2],b[2],k),lerp(a[3],b[3],k)]}
// ---- taps: [when, x, y on the screen]
const taps=[[t.plate,PLATE[0]+40,PLATE[1]+44],[t.copy,905,2192],[t.open,880,2476],[t.copyReply,78,1928],[t.paste,830,2170],[t.add,880,2400],[t.groc,966,2347]]
function dot(T){for(const [w,x,y] of taps){const a=T-w;if(a<-.42||a>.45)continue;const inn=out(at(a,-.42,-.2)),off=at(a,.12,.32),p=1-.22*out(at(a,-.1,0))+.22*out(at(a,.03,.2)),yy=y+(1-inn)*70
 if(a>0){c.globalAlpha=.35*(1-out(at(a,0,.45)));c.strokeStyle='#5d3b66';c.lineWidth=9;c.beginPath();c.arc(x,y,66+110*out(at(a,0,.45)),0,7);c.stroke()}
 c.globalAlpha=inn*(1-off);c.fillStyle='rgba(43,35,56,.42)';c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=7;c.beginPath();c.arc(x,yy,66*p,0,7);c.fill();c.stroke();c.globalAlpha=1}}
// ---- the room behind the phone
const tint=[[0,'f4ecf9','e0cdec'],[3.0,'f4ecf9','e0cdec'],[3.5,'f7f6f9','e3e1ea'],[5.7,'f7f6f9','e3e1ea'],[6.2,'f4ecf9','e0cdec'],[9.45,'f4ecf9','e0cdec'],[9.9,'fdeef1','f6ccd4'],[13.25,'fdeef1','f6ccd4'],[13.48,'f8f2f8','e6dcea'],[13.75,'eff6ea','cfe2c1'],[TOTAL,'eff6ea','cfe2c1']]
const hex=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)),room=(T,j)=>{let i=1;while(i<tint.length-1&&T>tint[i][0])i++;const k=at(T,tint[i-1][0],tint[i][0]),a=hex(tint[i-1][j]),b=hex(tint[i][j]);return`rgb(${a.map((v,n)=>lerp(v,b[n],k).toFixed(1)).join()})`}
const [nz,nk]=mk(W,H);{const d=nk.createImageData(W,H);let q=7;for(let i=0;i<d.data.length;i+=4){q=(q*1103515245+12345)&0x7fffffff;const v=(q>>16)&1;d.data[i]=d.data[i+1]=d.data[i+2]=v*255;d.data[i+3]=(q>>17)%5}nk.putImageData(d,0,0)}
const [cv,c]=mk(W,H),BZ=26,RIM=9,E=BZ+RIM,R=186,S0=H*.9/(SH+2*E)
export async function draw(T){await screen(T)
 const ang=160*Math.PI/180,L=Math.abs(W*Math.sin(ang))+Math.abs(H*Math.cos(ang)),dx=Math.sin(ang)*L/2,dy=-Math.cos(ang)*L/2
 c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;const g=c.createLinearGradient(W/2-dx,H/2-dy,W/2+dx,H/2+dy);g.addColorStop(0,room(T,1));g.addColorStop(1,room(T,2));c.fillStyle=g;c.fillRect(0,0,W,H)
 const [z,fx,fy]=camera(T),q=S0*z,ox=W/2-fx*q,oy=H/2-fy*q
 // plates come out from behind the phone as the plan fills, turn as the week scrolls, and go back for the groceries
 if(T>t.fill)spots.forEach(([x,y,d,w,turn],i)=>{const again=T>t.end,a=again?at(T,t.end+w,t.end+.6+w):at(T,t.fill+.22+w,t.fill+.82+w),b=again?0:at(T,t.groc+.03*i,t.groc+.36+.03*i);if(a<=0||b>=1)return;const k=back(a,1.6)*(1-b*b),roll=ramp(at(T,t.scroll,t.groc-.35))*(x<720?-1:1)*360;c.save();c.translate(lerp(720,x,k),lerp(900,y,k)+8*Math.sin(T*2.2+i*1.7));c.rotate((turn+roll-(1-k)*90)*Math.PI/180);const v=d*(.4+.6*k);c.shadowColor='rgba(80,30,60,.22)';c.shadowBlur=34;c.shadowOffsetY=14;c.drawImage(plates[i],-v/2,-v/2,v,v);c.restore()})
 c.setTransform(q,0,0,q,ox,oy)
 c.fillStyle='#3b3b40';for(const [x,y,h] of [[-E-6,470,90],[-E-6,650,165],[-E-6,850,165],[SW+E-6,700,260]]){rr(c,x,y,12,h,5);c.fill()}
 c.save();c.shadowColor='rgba(60,30,80,.30)';c.shadowBlur=150*q;c.shadowOffsetY=55*q;c.fillStyle='#55555c';rr(c,-E,-E,SW+2*E,SH+2*E,R+E);c.fill();c.restore()
 c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(nz,0,0);c.restore()
 const m=c.createLinearGradient(-E,0,SW+E,0);m.addColorStop(0,'#8b8b92');m.addColorStop(.03,'#4a4a50');m.addColorStop(.97,'#4a4a50');m.addColorStop(1,'#8b8b92');c.fillStyle=m;rr(c,-E,-E,SW+2*E,SH+2*E,R+E);c.fill()
 c.fillStyle='#050506';rr(c,-BZ,-BZ,SW+2*BZ,SH+2*BZ,R+BZ);c.fill()
 c.save();rr(c,0,0,SW,SH,R);c.clip();c.drawImage(scr,0,0);c.restore()
 c.fillStyle='#000';rr(c,378,40,430,112,56);c.fill()
 dot(T);c.setTransform(1,0,0,1,0,0)
 // the copied reply travels from Claude to Figg's paste box
 const l=at(T,t.copyReply+.08,t.copyReply+.75),n=at(T,t.paste-.42,t.paste+.06);if(l>0&&n<1){const k=io(l),j=io(n),A=[ox+593*q,oy+1125*q,1158*q],B=[1150,770+8*Math.sin(T*3),310],D=[ox+603*q,oy+2100*q,110];let x=lerp(A[0],B[0],k),y=lerp(A[1],B[1],k)-90*Math.sin(Math.PI*k),w=lerp(A[2],B[2],back(l,.6)),a=7*k
  if(n>0){x=lerp(x,D[0],j);y=lerp(y,D[1],j)-120*Math.sin(Math.PI*j);w=lerp(w,D[2],j);a=lerp(7,-4,j)}
  c.save();c.translate(x,y);c.rotate(a*Math.PI/180);c.globalAlpha=cl(l*8)*(1-at(n,.86,1));c.shadowColor='rgba(60,30,80,.32)';c.shadowBlur=46*k;c.shadowOffsetY=20*k;const h=w*1560/1158;c.drawImage(card,-w/2,-h/2,w,h);c.restore()}}
const [,,mode,...a]=process.argv,N=TOTAL*FPS;fs.mkdirSync(OUT,{recursive:true})
if(mode==='still')for(const T of a){await draw(+T);fs.writeFileSync(`${OUT}/${(+T).toFixed(3).padStart(6,'0')}.png`,cv.toBuffer('image/png'))}
else{const k=+a[0],n=+a[1],F=Math.floor(N*k/n),Z=Math.floor(N*(k+1)/n)
 const ff=spawn('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',`${W}x${H}`,'-r','60','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp+bicubic,format=yuv420p','-c:v','libx264','-threads','1','-preset','veryfast','-crf','14','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',`${OUT}/part${k}.mp4`],{stdio:['pipe','inherit','inherit']})
 for(let i=F;i<Z;i++){await draw(i/FPS);if(!ff.stdin.write(Buffer.from(c.getImageData(0,0,W,H).data.buffer)))await new Promise(r=>ff.stdin.once('drain',r))}
 ff.stdin.end();await new Promise(r=>ff.on('close',r));console.log(k,Z-F)}
