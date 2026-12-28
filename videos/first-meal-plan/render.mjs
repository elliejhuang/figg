/* eslint-disable */
// Draws version 4 of the first meal plan video. See README.md for what goes in $SRC and how to run it.
import fs from 'node:fs'; import {spawn} from 'node:child_process'; import {createRequire} from 'node:module'; import path from 'node:path'; import {fileURLToPath} from 'node:url'
const HERE=path.dirname(fileURLToPath(import.meta.url)),SRC=process.env.SRC??'src',OUT=process.env.OUT??'out',MODS=process.env.NODE_MODS??process.cwd()+'/node_modules',FONTS=process.env.FONTS??'/usr/share/fonts/opentype/inter'
const {createCanvas,loadImage,GlobalFonts}=createRequire(MODS+'/')('@napi-rs/canvas')
for(const [f,n] of [['Regular','I4'],['Medium','I5'],['SemiBold','I6']])GlobalFonts.registerFromPath(`${FONTS}/Inter-${f}.otf`,n)
const W=1440,H=1800,FPS=60,SW=1206,SH=2622,TOTAL=29.4
const img=f=>loadImage(`${SRC}/${f}`), mk=(w,h)=>{const v=createCanvas(w,h),k=v.getContext('2d');k.imageSmoothingQuality='high';return[v,k]}
const cl=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), lerp=(a,b,k)=>a+(b-a)*k
const io=k=>{k=cl(k);return k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2}, out=k=>1-Math.pow(1-cl(k),4), at=(T,a,b)=>cl((T-a)/(b-a))
const back=(k,s=1.5)=>{k=cl(k);return 1+(s+1)*Math.pow(k-1,3)+s*Math.pow(k-1,2)} // lands with a small overshoot
const rr=(k,x,y,w,h,r)=>{k.beginPath();k.roundRect(x,y,w,h,r)}
const FIG='#5d3b66',LILAC='rgb(232,216,238)',INK='#1f1f1f',SOFT='#6e6e73',CREAM='#fdf6ee'
// ---- when things happen, in seconds
const t={plate:.95,page:1.12,fold:2.35,swipe:3.1,remove:3.95,box1:4.85,type1:5.2,done1:7.45,box2:8.1,type2:8.42,done2:9.2,copy:10.0,open:10.95,toClaude:11.05,copyReply:12.9,back:13.7,sheet:14.2,paste:15.3,week:15.45,add:17.3,fill:17.5,ring:17.62,deal:18.5,spread:19.95,scroll:20.75,groc:22.75,rows:24.05,recipes:25.75,spin:26.5}
// ---- recordings
const cache=new Map(); const rec=async(d,r)=>{const n=d==='r1'?597:255,f=`${d}/${String(cl(Math.floor(r*60+1e-6)+1,1,n)).padStart(4,'0')}.png`;if(!cache.has(f)){if(cache.size>1)cache.delete(cache.keys().next().value);cache.set(f,await img(f))}return cache.get(f)}
const plan0=await img('r1/0184.png'),reply=await img('r1/0106.png'),status=await img('status.png')
const strip=(k,s)=>{k.save();k.globalCompositeOperation='multiply';for(const [x,w] of [[0,365],[822,SW-822]])k.drawImage(s,x,0,w,180,x,0,w,180);k.restore()} // skips the recording's red dot
const tabs=k=>{k.save();k.shadowColor='rgba(40,20,50,.28)';k.shadowBlur=50;k.shadowOffsetY=16;k.fillStyle='#52325a';rr(k,49,2245,1108,201,100);k.fill();k.restore();k.save();rr(k,49,2245,1108,201,100);k.clip();k.drawImage(plan0,0,2240,SW,212,0,2240,SW,212);k.restore()}
// ---- 1. Sunday: the app's own last-day Plan screen
const [sunday,sd]=mk(SW,SH),[ring,rg]=mk(300,300);{const b=await img('built.png'),q=SW/780,oy=118;sd.fillStyle='#fff';sd.fillRect(0,0,SW,SH);sd.drawImage(b,880,160,780,1300,0,oy,SW,1300*q)
 sd.fillStyle='#fff';sd.fillRect(40,oy+632*q,700,36*q);sd.fillStyle=SOFT;sd.font=`${26*q}px I5`;sd.fillText('Today · Sunday, Dec 27',48*q,oy+660*q)
 rr(sd,62,2140,SW-124,700,74);sd.fillStyle='rgb(251,218,221)';sd.fill();sd.save();rr(sd,62,2140,SW-124,700,74);sd.clip();sd.drawImage(b,50,1156,780,290,0,2140,SW,290*q);sd.restore()
 sd.save();sd.beginPath();sd.arc(1076,248,68,0,7);sd.clip();sd.drawImage(plan0,1008,186,136,132,1008,186,136,132);sd.restore()
 const [px,py,pr]=[390,216,88.5];rg.save();rg.beginPath();rg.arc(150,150,pr*q,0,7);rg.clip();rg.drawImage(b,880+px-97,160+py-97,194,194,0,0,300,300);rg.restore()
 sd.fillStyle='#fff';sd.fillRect(440,oy+120*q,330,88*q);sd.fillStyle=FIG;sd.fillRect(440,oy+208*q,330,100*q)
 strip(sd,status);tabs(sd)}
const PLATE=[603,118+216*SW/780]
// ---- 2. Plan next week, put together from captures of its parts, so it can scroll, fold and be typed in
const Q=SW/780,Q2=SW/760,u=SW/390,P=await img('page.png'),SH2=await img('sheets.png'),WHITE='#fff'
const part=(w,h,f)=>{const [v,k]=mk(w,h);f(k);return v}
const icp=(k,x,y,s,col,w,ds)=>{k.save();k.translate(x,y);k.scale(s/24,s/24);k.strokeStyle=col;k.lineWidth=w*24/s;k.lineCap=k.lineJoin='round';k.beginPath();for(const d of ds)d.forEach(([a,b],i)=>i?k.lineTo(a,b):k.moveTo(a,b));k.stroke();k.restore()}
const top=part(SW,Math.round(170*u),k=>{k.fillStyle='#f2f2f7';k.beginPath();k.arc(42*u,80*u,22*u,0,7);k.fill();icp(k,32*u,70*u,20*u,INK,1.75*u,[[[15,18],[9,12],[15,6]]]);k.font=`${28*u}px I5`;k.letterSpacing=`${-.56*u}px`;k.fillStyle=INK;k.fillText('Plan next week',20*u,146*u)})
// About me, open on the goals: three goals already picked, each in its own colour, the rest unpicked
const ABOUT=700*u,g1=await img('goals.png'),g0=await img('goals-off.png'),G=SW/1170
const about=part(SW,Math.ceil(ABOUT),k=>{k.fillStyle=WHITE;rr(k,20*u,0,350*u,ABOUT+200,24*u);k.fill();const at3=(im,x,y,w,h)=>k.drawImage(im,x,y,w,h,(x-80)*G,(y-74)*G,w*G,h*G)
 at3(g0,195,100,960,320);for(let i=0;i<9;i++)at3([2,4,7].includes(i)?g1:g0,195,466+204*i,945,176)
 for(const [i,n] of [[1,'Build muscle'],[6,'Gut health']]){const y=466+204*i,X=(195-80)*G,Y=(y-74)*G;at3(g0,195,466,2,2);k.drawImage(g0,195,466,945,176,X,Y,945*G,176*G);k.fillStyle='#f5f5f7';k.fillRect((250-80)*G,Y+20,520*G,130*G)
  const [ic,ik]=mk(70,80);ik.drawImage(g1,255,y+45,70,80,0,0,70,80);const d=ik.getImageData(0,0,70,80),bg=[...d.data.slice(0,3)];for(let j=0;j<d.data.length;j+=4){const a=cl((bg[0]-d.data[j])/(bg[0]-34));d.data[j]=d.data[j+1]=d.data[j+2]=34;d.data[j+3]=a*255}ik.putImageData(d,0,0);k.drawImage(ic,(255-80)*G,(y+45-74)*G,70*G,80*G)
  k.font=`${16*u}px I4`;k.fillStyle=INK;k.fillText(n,(362-80)*G,(y+88+17-74)*G)}
 k.fillStyle=WHITE;k.fillRect((1060-80)*G,(160-74)*G,90*G,70*G)
 k.save();k.fillStyle=WHITE;k.beginPath();k.arc((326-80)*G,(247-74)*G,36,0,7);k.fill();k.beginPath();k.arc((272-80)*G,(194-74)*G,24*u,0,7);k.clip();k.drawImage(plan0,1010,186,132,128,(272-80)*G-24*u,(194-74)*G-24*u,48*u,48*u);k.restore()})
const badge=part(80,80,k=>{k.beginPath();k.arc(40,40,31,0,7);k.clip();k.drawImage(g1,(326-31),(247-31),62,62,8,8,64,64)})
// Last week: the heading, its three meals, and the two boxes under it
const PX=(k,y,h)=>k.drawImage(P,0,y,780,h,0,0,SW,h*Q)
const heading=part(SW,Math.round(178*Q),k=>{k.save();k.translate(0,10*Q);PX(k,1800,168);k.restore()}), meal=(y,h)=>part(SW,Math.round(h*Q),k=>{k.save();rr(k,64*Q,0,652*Q,h*Q,20*u);k.clip();PX(k,y,h);k.restore()})
const M1=meal(1992,188),M2=meal(2196,176),M3=meal(2388,176),box1=part(SW,Math.round(224*Q),k=>PX(k,2636,224)),box2=part(SW,Math.round(224*Q),k=>PX(k,2884,224))
const MID=[[224,456],[560,1204]],HM=(456-224+1204-560)*Q // the row between is a private one, left out
const mid=part(SW,Math.round(HM),k=>{let y=0;for(const [a,b] of MID){k.drawImage(P,820,1728+a,780,b-a,0,y,SW,(b-a)*Q);y+=(b-a)*Q}const b=(576-104-224)*Q-2,q=48*Q;k.fillStyle=LILAC;for(const [x,cx] of [[40*Q,88*Q],[740*Q,692*Q]]){k.beginPath();k.moveTo(x,b-q);k.lineTo(x,b+2);k.lineTo(cx,b+2);k.arc(cx,b-q,q,Math.PI/2,x<cx?Math.PI:0,x>cx);k.fill()}})
const HC=200*Q,copyA=part(SW,Math.round(HC),k=>k.drawImage(P,820,1728+1341,780,200,0,0,SW,HC)),HD=(1246-565)*Q2,copyB=part(SW,Math.round(HD),k=>k.drawImage(SH2,104,144+565,760,1246-565,0,0,SW,HD))
const NOTE1='Didn’t have a lot of time. Got hungry late at night. Liked beef more than chicken.',NOTE2='Really busy on Wednesdays'
const wrap=(k,s,w)=>{const o=[];let l='';for(const x of s.split(' ')){const n=l?l+' '+x:x;if(k.measureText(n).width>w){o.push(l);l=x}else l=n}o.push(l);return o}
const typed=(T,s,a,b)=>s.slice(0,Math.floor(s.length*cl((T-a)/(b-a))+1e-6))
const fill1=T=>typed(T,NOTE1,t.type1,t.done1-.12),fill2=T=>typed(T,NOTE2,t.type2,t.done2-.12)
function field(k,y,full,txt,on,T){if(!txt&&!on)return;const x=40*u;if(txt){k.fillStyle=WHITE;k.fillRect(30*u,y+12*u,330*u,40*u)}k.font=`${15*u}px I4`;k.fillStyle=INK;let n=txt.length,cx=x,cy=y+16*u;for(const line of wrap(k,full,310*u)){const v=line.slice(0,Math.max(0,n));if(v){k.fillText(v,x,cy+12*u+15*u*.36);cx=x+k.measureText(v).width}n-=line.length+1;if(n>=0&&txt.length>0&&n>0)cy+=24*u}
 if(on){k.fillStyle=INK;k.fillRect(cx+1.5*u,cy+2*u,2*u,20*u);k.strokeStyle=INK;k.lineWidth=2*u;rr(k,19*u,y-1*u,352*u,224*Q+2*u,25*u);k.stroke()}}
// where everything on the page is at time T
const ABOUT_SHUT=80*u,GAP=16*Q
function layout(T){const f=io(at(T,t.fold+.03,t.fold+.38)),gone=io(at(T,t.remove+.06,t.remove+.34)),o={f,gone};let y=170*u;o.about=y;o.ah=lerp(ABOUT+420*u,ABOUT_SHUT,f);y+=o.ah;o.head=y;y+=178*Q;o.list=y;o.m1=y+24*Q;o.m2=o.m1+188*Q+GAP;o.m3=o.m2+176*Q+GAP;o.lh=(24+188+16+176+24)*Q+(176+16)*Q*(1-gone);y+=o.lh+48*Q;o.b1=y;y+=224*Q+24*Q;o.b2=y;y+=224*Q;o.mid=y;y+=HM;o.notes=y-228*Q;y+=48*Q;o.copy=y;o.end=y+(T<t.copy+.03?122*Q+20*u:HD)+58*u;return o}
const settled=layout(t.box1),KB=300*u,SEE=300*u,stops=[[0,0],[t.fold+.1,0],[t.fold+.62,62*u],[t.remove+.36,62*u],[t.box1-.02,settled.b1-SEE],[t.done1,settled.b1-SEE],[t.box2-.02,settled.notes-SEE],[t.done2+.02,settled.notes-SEE],[t.done2+.5,layout(t.copy).end-SH],[t.copy+.08,layout(t.copy).end-SH],[t.copy+.6,layout(t.copy+.1).end-SH],[99,layout(t.copy+.1).end-SH]]
const scrollAt=T=>{let i=1;while(i<stops.length-1&&T>stops[i][0])i++;const [a,x]=stops[i-1],[b,y]=stops[i];return lerp(x,y,io((T-a)/(b-a)))}
function pageAt(k,T,stat){const o=layout(T),S=scrollAt(T);k.save();k.fillStyle=LILAC;k.fillRect(0,0,SW,SH);k.translate(0,-S);const D=(im,y)=>{if(y-S<SH&&y-S+im.height>0)k.drawImage(im,0,y)}
 D(top,0);k.save();rr(k,20*u,o.about,350*u,o.ah,24*u);k.clip();k.drawImage(about,0,o.about);const bx=(326-80)*G,by=o.about+(247-74)*G;k.globalAlpha=1-o.f;k.drawImage(badge,bx-40*G,by-40*G,80*G,80*G);k.globalAlpha=1;k.save();k.translate(332*u,o.about+40*u);k.rotate(Math.PI*(1-o.f));icp(k,-10*u,-10*u,20*u,SOFT,1.75*u,[[[6,9],[12,15],[18,9]]]);k.restore();k.restore()
 D(heading,o.head);k.fillStyle=WHITE;rr(k,20*u,o.list,350*u,o.lh,24*u);k.fill();D(M1,o.m1);D(M2,o.m2)
 if(o.gone<1){const [dx,red]=swipe(T);k.save();k.globalAlpha=1-o.gone;k.beginPath();k.rect(0,o.m3-20,SW,Math.max(0,o.lh-(o.m3-o.list)-24*Q+20));k.clip();if(red>0){k.fillStyle='#c9302c';rr(k,358*u-88*u,o.m3,88*u,176*Q,24*u);k.fill();k.fillStyle='#fff';k.font=`${15*u}px I5`;k.textAlign='center';k.fillText('Remove',358*u-44*u,o.m3+88*Q+15*u*.36);k.textAlign='left'}k.drawImage(M3,dx,o.m3);k.restore()}
 D(box1,o.b1);field(k,o.b1,NOTE1,fill1(T),T>t.box1+.02&&T<t.done1+.12,T);D(box2,o.b2);D(mid,o.mid);field(k,o.notes,NOTE2,fill2(T),T>t.box2+.02&&T<t.done2+.12,T)
 const c=at(T,t.copy+.03,t.copy+.1);D(copyA,o.copy);if(c>0){k.globalAlpha=c;k.fillStyle=LILAC;k.fillRect(0,o.copy,SW,HD);k.drawImage(copyB,0,o.copy);k.globalAlpha=1}
 press(k,T,t.copy,62,o.copy,1082,118*Q,50);press(k,T,t.open,62,o.copy+(752-565)*Q2,1082,94*Q2,50);k.restore();if(stat)strip(k,stat);keyboard(k,T)}
// the finger drags the meal left, past the red tile, and it settles
const REVEAL=96*u,swipe=T=>{const a=io(at(T,t.swipe,t.swipe+.34)),b=out(at(T,t.swipe+.34,t.swipe+.5));return[-lerp(REVEAL*1.12*a,REVEAL,b),a]}
// ---- a plain keyboard; the key being typed lights up
const ROWS=['qwertyuiop','asdfghjkl','zxcvbnm']
function keyboard(k,T){const up=Math.min(at(T,t.box1+.03,t.box1+.3),1-at(T,t.done1+.1,t.done1+.36))+Math.min(at(T,t.box2+.03,t.box2+.3),1-at(T,t.done2+.1,t.done2+.36));if(up<=0||(T>t.done1+.4&&T<t.box2)||T>t.done2+.4)return
 const kbu=Math.max(Math.min(at(T,t.box1+.03,t.box1+.3),1-at(T,t.done1+.1,t.done1+.36)),Math.min(at(T,t.box2+.03,t.box2+.3),1-at(T,t.done2+.1,t.done2+.36))),y0=SH-KB*out(kbu);const s=T<t.box2?fill1(T):fill2(T),busy=T<t.box2?T>t.type1&&T<t.done1-.1:T>t.type2&&T<t.done2-.1,on=busy&&s?s.at(-1).toLowerCase():''
 k.fillStyle='#d3d5dc';k.fillRect(0,y0,SW,KB+4);const kw=33.6*u,kg=5.4*u,kh=42*u,rg=11*u,key=(x,y,w,l,dark,lit)=>{k.fillStyle='rgba(0,0,0,.28)';rr(k,x,y+1.2*u,w,kh,5*u);k.fill();k.fillStyle=lit?'#a9adb9':dark?'#b1b5c0':'#fff';rr(k,x,y,w,kh,5*u);k.fill();if(l){k.fillStyle='#111';k.font=`${(l.length>1?15:22)*u}px I4`;k.textAlign='center';k.fillText(l,x+w/2,y+kh/2+(l.length>1?5.4:7.4)*u);k.textAlign='left'}}
 ROWS.forEach((r,i)=>{const w=r.length*kw+(r.length-1)*kg,x=(SW-w)/2,y=y0+9*u+i*(kh+rg);[...r].forEach((l,j)=>key(x+j*(kw+kg),y,kw,l,false,l===on));if(i===2)for(const [X,ds] of [[4*u,[[[5,12],[12,5],[19,12]],[[12,5],[12,19]]]],[SW-48*u,[[[9,5],[21,5],[21,19],[9,19],[3,12],[9,5]],[[11,9],[17,15]],[[17,9],[11,15]]]]]){key(X,y,44*u,'',true);icp(k,X+12*u,y+11*u,20*u,'#111',1.6*u,ds)}})
 const y=y0+9*u+3*(kh+rg);key(4*u,y,92*u,'123',true);key(101*u,y,190*u,'space',false,on===' ');key(296*u,y,90*u,'return',true)}
const [bare,br]=mk(SW,SH),[home,hm]=mk(SW,SH);{pageAt(br,13,null);hm.drawImage(bare,0,0);strip(hm,plan0)}
const [blurred,bl]=mk(SW,SH);{bl.filter='blur(26px)';bl.drawImage(bare,-60,-60,SW+120,SH+120);bl.filter='none';bl.fillStyle='rgba(255,255,255,.6)';bl.fillRect(0,0,SW,SH);strip(bl,plan0)}
// ---- 3. the purple sheet, and the week it turns into
const PY=1549,WY=472,[purple,pu]=mk(SW,SH-PY),[white,wh]=mk(SW,SH-WY),[foot,fo]=mk(SW,400);const sheets=SH2
{rr(pu,0,0,SW,1400,84);pu.fillStyle=FIG;pu.fill();pu.drawImage(sheets,928,826+60,760,502,0,60*Q2,SW,502*Q2)
 rr(wh,0,0,SW,2400,84);wh.fillStyle='#fff';wh.fill();wh.drawImage(sheets,1752+30,144+240,700,132,30*Q2,4*Q2,700*Q2,132*Q2)
 fo.fillStyle='#fff';fo.fillRect(0,0,SW,400);fo.drawImage(sheets,1752,144+1148,760,120,0,38,SW,120*Q2)}
const week=JSON.parse(fs.readFileSync(`${HERE}/week.json`,'utf8')),[list,ls]=mk(SW,4200);let LH=0;{const u=SW/390,x=20*u,w=350*u;let y=12*u
 const text=(s,f,size,lead,col)=>{ls.font=`${size*u}px ${f}`;ls.fillStyle=col;let line='';const put=()=>{ls.fillText(line,x,y+lead*u*.5+size*u*.36);y+=lead*u;line=''};for(const word of s.split(' ')){const n=line?line+' '+word:word;if(ls.measureText(n).width>w){put();line=word}else line=n}put()}
 text(week.title,'I5',15,24,INK);y+=4*u;text(week.notes,'I4',15,24,SOFT);y+=12*u
 week.days.forEach(([d,m],i)=>{if(i){ls.fillStyle='#e6e6ea';ls.fillRect(x,y,w,3)}y+=12*u;text(d,'I5',15,24,INK);y+=4*u;text(m,'I4',13,20,SOFT);y+=12*u});y+=12*u;text(week.groceries,'I4',13,20,SOFT);LH=y}
const LTOP=688-WY,FTOP=2297-38-WY,LMAX=LH-(FTOP-LTOP)+10
// ---- 4. Monday's five meal cards, cut whole out of the recording: [frame, top, height, where it sits on the plan]
const deck=[];for(const [f,y,h,at0] of [[184,698,1039,698],[202,707,1039,1775],[244,572,979,2852],[274,446,976,3869],[304,452,976,4883]]){const im=await img(`r1/${String(f).padStart(4,'0')}.png`);deck.push({h,at:at0,v:part(1086,h,k=>{rr(k,0,0,1086,h,74);k.clip();k.drawImage(im,60,y,1086,h,0,0,1086,h)})})}
const PILE=k=>698+k*312
// ---- Figg's own plates, with the faded fig it shows until a meal has a photo
const colors={GLAZE:CREAM,YOLK:'#f4b860',LEAF:'#7f9a6a',LEAF_LIGHT:'#b9cc9f',FLESH:'#d8495c',ROSE:'#f3a9b8',PEAR:'#d9d27c',MAUVE:'#b99ac6',COCOA:'#8f5a4c',COCOA_LIGHT:'#b47a66',CRUST:'#e3ab72',BLUSH:'#fce4e6',LINE:FIG,SKIN:FIG}
const art=fs.readFileSync(`${HERE}/../../src/components/food-icons.tsx`,'utf8')
const icon=async n=>{const m=art.match(new RegExp(`\\n  ${n}: \\(\\n([\\s\\S]*?)\\n  \\),`))[1].replace(/<\/?>/g,'').replace(/\{\.\.\.ink\} strokeWidth="[\d.]+"/g,'{...ink}').replace(/\{\.\.\.ink\}/g,`stroke="${FIG}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"`).replace(/=\{(\w+)\}/g,(_,c)=>`="${colors[c]}"`).replace(/stroke(Width|Linecap|Linejoin)/g,(_,c)=>'stroke-'+c.toLowerCase())
 return loadImage(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 48 48" fill="none">${m}</svg>`))}
const wheelPic=await img('wheel.png'),disc=(im,x,y,r)=>part(600,600,k=>{k.beginPath();k.arc(300,300,297,0,7);k.clip();k.drawImage(im,x-r,y-r,2*r,2*r,0,0,600,600)})
const figPlates=[[1317,2069.5],[809,2556],[809.5,2069.5],[1826,2069.5],[302,2556]].map(([x,y])=>disc(wheelPic,x,y,187))
const allPlates=await img('plates.png'),empty=i=>{const v=disc(allPlates,2048*[.1815,.5,.8185][i%3],2048*[.1815,.5,.8185][i/3|0],276),k=v.getContext('2d');k.fillStyle=CREAM;k.beginPath();k.arc(300,300,150,0,7);k.fill();return v}
// ---- the meals, painted for this video: each layer is one grocery landing on the plate
const rnd=s=>()=>((s=(s*16807)%2147483647)/2147483647)
const blob=(k,x,y,r,col,rot=0,sq=1)=>{k.save();k.translate(x,y);k.rotate(rot);k.scale(1,sq);k.fillStyle=col;k.beginPath();k.arc(0,0,r,0,7);k.fill();k.restore()}
const leaves=(k,s,n,R,cx=300,cy=300)=>{const q=rnd(s);for(let i=0;i<n;i++){const a=q()*7,d=Math.sqrt(q())*R,x=cx+d*Math.cos(a),y=cy+d*Math.sin(a),l=30+q()*18,o=q()*7;k.save();k.translate(x,y);k.rotate(o);k.fillStyle=['#7f9a6a','#93ad7c','#6d8a59','#a9c08f'][i%4];k.beginPath();k.moveTo(-l,0);k.quadraticCurveTo(-l*.2,-l*.75,l,0);k.quadraticCurveTo(-l*.2,l*.75,-l,0);k.fill();k.strokeStyle='rgba(255,255,255,.35)';k.lineWidth=3;k.beginPath();k.moveTo(-l*.7,0);k.lineTo(l*.7,0);k.stroke();k.restore()}}
const cubes=(k,s,n,cx,cy,R,a,b)=>{const q=rnd(s);for(let i=0;i<n;i++){const g=i*2.4,d=R*Math.sqrt((i+.5)/n),z=44+q()*10;k.save();k.translate(cx+d*Math.cos(g),cy+d*Math.sin(g));k.rotate(q()*3);k.fillStyle=a;rr(k,-z/2,-z/2+5,z,z,11);k.fill();k.fillStyle=b;rr(k,-z/2,-z/2,z,z-4,11);k.fill();k.restore()}}
const mixed=(n,q)=>{const o=[...Array(n).keys()];for(let i=n-1;i>0;i--){const j=Math.floor(q()*(i+1));[o[i],o[j]]=[o[j],o[i]]}return o}
const beef=(k,s,n,cx,cy,R)=>{const q=rnd(s);for(const i of mixed(n,q)){const g=i*2.4,d=R*Math.sqrt((i+.5)/n);blob(k,cx+d*Math.cos(g),cy+d*Math.sin(g),15+q()*11,['#8a5443','#a0674f','#70412f','#b57a5e'][i%4],q()*3,.8)}}
const curds=(k,s,n,cx,cy,R)=>{const q=rnd(s);blob(k,cx,cy+4,R+14,'#e9dfd2');blob(k,cx,cy,R+12,'#fffaf3');for(const i of mixed(n,q)){const g=i*2.4,d=R*Math.sqrt((i+.5)/n),x=cx+d*Math.cos(g),y=cy+d*Math.sin(g),z=12+q()*7;blob(k,x+1,y+3,z,'#eadfce');blob(k,x,y,z,'#fffdf9')}}
const DISH={burger:[k=>leaves(k,7,60,165),k=>cubes(k,11,13,218,250,78,'#cf6f35','#ee9550'),k=>beef(k,5,46,372,262,84),k=>curds(k,9,20,298,392,52)],
 taco:[k=>leaves(k,17,55,165),k=>beef(k,15,46,235,285,88),k=>{const q=rnd(3);for(let i=0;i<34;i++)blob(k,372+70*Math.sqrt(q())*Math.cos(i*2.4),245+70*Math.sqrt(q())*Math.sin(i*2.4),13,['#f4c84e','#f8d873'][i%2],i,.8)},k=>{const q=rnd(8);for(let i=0;i<13;i++){k.save();k.translate(330+q()*110-40,385+q()*70-35);k.rotate(q()*3);k.strokeStyle=['#d8495c','#e8697a'][i%2];k.lineWidth=15;k.lineCap='round';k.beginPath();k.arc(0,30,42,-2.3,-.9);k.stroke();k.restore()}}],
 rice:[k=>{blob(k,300,304,168,'#e8dfd0');blob(k,300,300,166,'#fffaf1');const q=rnd(4);for(let i=0;i<150;i++)blob(k,300+155*Math.sqrt(q())*Math.cos(i*2.4),300+155*Math.sqrt(q())*Math.sin(i*2.4),9,['#fff','#f3eadc'][i%2],q()*3,.5)},k=>beef(k,25,52,255,270,92),k=>{for(let i=0;i<5;i++){const x=372+16*i-10,y=235+34*i;blob(k,x,y+3,36,'#6d8a59');blob(k,x,y,33,'#dfe9c9');blob(k,x,y,20,'#cfdcb2')}},k=>{const q=rnd(6);for(let i=0;i<24;i++){k.save();k.translate(255+q()*110-40,405+q()*50-25);k.rotate(q()*3);k.fillStyle=['#ee9550','#e27f3a'][i%2];rr(k,-30,-5,60,10,5);k.fill();k.restore()}}]}
const layers=Object.fromEntries(Object.entries(DISH).map(([n,l])=>[n,l.map(f=>part(600,600,k=>{k.save();k.beginPath();k.arc(300,300,206,0,7);k.clip();k.shadowColor='rgba(60,30,30,.18)';k.shadowBlur=8;k.shadowOffsetY=4;f(k);k.restore()}))]))
const DRIM={burger:empty(1),taco:empty(6),rice:empty(8)},plated=n=>part(600,600,k=>{k.drawImage(DRIM[n],0,0);for(const l of layers[n])k.drawImage(l,0,0)})
const full={burger:plated('burger'),taco:plated('taco'),rice:plated('rice')},slice=disc(wheelPic,Math.round(60+140*1),Math.round(60+614),124)
// ---- 5. the wheel on Figg's Recipes tab, with the sizes and spacing from the app's code
const [recipes,rk]=mk(SW,SH);{rk.fillStyle='#fff';rk.fillRect(0,0,SW,SH);rk.font=`${28*u}px I5`;rk.letterSpacing=`${-.56*u}px`;const a=rk.measureText('Recipes for').width,b=rk.measureText('dinner').width,pill=(10+26+4)*u+b+(4+20+8)*u,x0=(SW-a-8*u-pill)/2;rk.fillStyle=INK;rk.fillText('Recipes for',x0,86*u);const p=x0+a+8*u;rk.fillStyle='#fbdadd';rr(rk,p,56*u,pill,40*u,12*u);rk.fill();rk.drawImage(await icon('dinner'),p+10*u,63*u,26*u,26*u);rk.fillStyle=INK;rk.fillText('dinner',p+40*u,86*u);icp(rk,p+44*u+b,66*u,20*u,FIG,2.25*u,[[[6,9],[12,15],[18,9]]]);rk.letterSpacing='0px'
 rk.save();rk.shadowColor='rgba(40,20,50,.28)';rk.shadowBlur=50;rk.shadowOffsetY=16;rk.fillStyle='#5c3764';rr(rk,49,2245,1108,201,100);rk.fill();rk.restore();const l=await img('r2/0119.png'),z=SW/588;rk.save();rr(rk,49,2245,1108,201,100);rk.clip();rk.drawImage(l,24,1094,190,100,24*z,1094*z,190*z,100*z);rk.drawImage(plan0,760,2245,397,201,760,2245,397,201);rk.fillStyle='#fff';rr(rk,428,2262,350,168,84);rk.fill();rk.drawImage(await img('tabs.png'),2098,2176,106,84,603-79,2283,159,126);rk.restore();const late=mk(SW,180);late[1].drawImage(await img('r2/0020.png'),0,0,588,180/z,0,0,SW,180);strip(rk,late[0])}
const MEALS=[['+'],['Korean-style beef rice bowl','451 kcal'],['Sheet-pan chicken with broccoli, carrots and sweet potato',''],['Beef taco bowl with peppers and corn',''],['Burger bowl with sweet potato and cottage cheese','478 kcal'],['','']],TILE=[slice,full.rice,figPlates[3],full.taco,full.burger,figPlates[2]]
const LAND=4,turn=T=>{const k=at(T,t.spin+.04,t.spin+1.3);return 1+(LAND-1)*(1-Math.pow(1-k,3))}
const slot=(i,pos)=>{const d=i-pos,a=d*.26;return[SW/2+520*Math.sin(a)*u,(201+114+520*(1-Math.cos(a)))*u,212*Math.max(.34,1-.425*Math.abs(d))*u,Math.max(.35,1-.22*Math.abs(d))]}
function wheel(k,T){k.drawImage(recipes,0,0);const pos=turn(T),show=out(at(T,t.recipes+.02,t.recipes+.4)),drop=T>=t.spin+1.22
 for(const i of [0,1,2,3,4,5].sort((a,b)=>Math.abs(b-pos)-Math.abs(a-pos))){let [x,y,d,o]=slot(i,pos);if(x<-d||x>SW+d)continue;if(i===LAND&&!drop){k.save();k.globalAlpha=o;k.setLineDash([22,18]);k.lineWidth=2*u;k.strokeStyle='#d1d1d6';k.beginPath();k.arc(x,y,d/2-4,0,7);k.stroke();k.restore();continue}
  const z=(i===LAND?1:lerp(.7,1,show));k.save();k.globalAlpha=show;k.translate(x,y);k.scale(z,z);k.shadowColor='rgba(34,34,34,.14)';k.shadowBlur=24*u;k.shadowOffsetY=8*u;k.fillStyle='#fff';k.beginPath();k.arc(0,0,d/2+3*u,0,7);k.fill();k.shadowColor='transparent';k.globalAlpha=show*o;k.drawImage(TILE[i],-d/2,-d/2,d,d);k.restore()}
 const [name,kcal]=MEALS[Math.round(pos)];k.globalAlpha=show;k.textAlign='center';k.fillStyle=INK;k.font=`${22*u}px I5`;const L=wrap(k,name,300*u);L.forEach((l,i)=>k.fillText(l,SW/2,(484+28*i)*u));const y=(484+28*(L.length-1))*u;k.fillStyle=SOFT;k.font=`${13*u}px I4`;k.fillText(kcal,SW/2,y+24*u);k.textAlign='left'
 const sx=60+309,sy=60+1083,sw=210,sh=91,z=1.505,bx=SW/2-sw*z/2,by=(484+56+18)*u;k.drawImage(wheelPic,sx,sy,sw,sh,bx,by,sw*z,sh*z);const r=out(at(T,t.spin,t.spin+1.1))*Math.PI*4;k.save();k.translate(bx+58*z,by+46*z);k.rotate(-r);k.beginPath();k.arc(0,0,21*z,0,7);k.clip();k.drawImage(wheelPic,sx+36,sy+24,44,44,-22*z,-22*z,44*z,44*z);k.restore();press(k,T,t.spin,bx,by,sw*z,sh*z,60);k.globalAlpha=1}
// ---- the copied reply, as one small card
const [card,cd]=mk(1158,1560);{rr(cd,0,0,1158,1560,80);cd.fillStyle='#fff';cd.fill();cd.save();cd.clip();cd.drawImage(reply,14,345,1158,1560,0,0,1158,1560);cd.restore();cd.strokeStyle='rgba(93,59,102,.28)';cd.lineWidth=10;rr(cd,5,5,1148,1550,75);cd.stroke()}
// ---- what's on the phone's screen
const [scr,s]=mk(SW,SH)
const draw1={
 figg0(k,T){k.drawImage(sunday,0,0);const p=out(at(T,t.plate-.12,t.plate)),r=back(at(T,t.plate,t.plate+.5),1.2),sc=1+.02*Math.sin(T*5)*(1-p)-.1*p+.1*r;k.save();k.translate(...PLATE);k.rotate(Math.PI*r+.05*Math.sin(T*5)*(1-p));k.scale(sc,sc);k.drawImage(ring,-150,-150);k.restore()},
 page(k,T){pageAt(k,T,status)},
 async claude(k,T){k.drawImage(await rec('r1',cl(.25+T-t.toClaude-.3,.25,1.75)),0,0,SW,SH)},
 sheet(k,T){k.drawImage(home,0,0);const a=at(T,t.sheet,t.sheet+.2);if(a<=0)return;k.globalAlpha=a;k.drawImage(blurred,0,0);k.globalAlpha=1
  const w=at(T,t.week,t.week+.32),u=at(T,t.sheet,t.sheet+.36);if(w<1){k.globalAlpha=cl(u*2)*(1-w);const y=PY+(1-out(u))*420;k.drawImage(purple,0,y);k.globalAlpha=1;press(k,T,t.paste,62,PY+144*Q2,1082,356*Q2,74)}
  if(w>0){const y=WY+(1-out(w))*700;k.globalAlpha=cl(w*3);k.save();k.shadowColor='rgba(0,0,0,.08)';k.shadowBlur=96;k.shadowOffsetY=-24;k.drawImage(white,0,y);k.restore();k.save();k.beginPath();k.rect(0,y+LTOP,SW,FTOP-LTOP);k.clip();k.drawImage(list,0,y+LTOP-LMAX*io(at(T,t.week+.55,t.add-.45)));k.restore();k.drawImage(foot,0,y+FTOP);k.globalAlpha=1;press(k,T,t.add,63,2297,1082,175,70)}},
 async plan(k,T){if(T>=t.spread+.6)return k.drawImage(await rec('r1',T<t.scroll?3.05:lerp(3.08,9.55,ramp(at(T,t.scroll,t.groc-.3)))),0,0,SW,SH)
  k.fillStyle='#fff';k.fillRect(0,0,SW,SH);k.drawImage(plan0,0,0,SW,680,0,0,SW,680);const e=at(T,t.spread,t.spread+.5)
  deck.forEach((c,i)=>{if(T<landed(i))return;const a=T-landed(i),b=1+.035*Math.exp(-a*9)*Math.sin(a*26),y=lerp(PILE(i),c.at,io(e))+nudge(T,i);k.save();k.shadowColor=`rgba(60,20,50,${.2*(1-e)})`;k.shadowBlur=40;k.shadowOffsetY=-6;k.translate(603,y+c.h/2);k.scale(b,b);k.drawImage(c.v,-543,-c.h/2);k.restore()});tabs(k);const f=at(T,t.spread+.5,t.spread+.6);if(f>0){k.globalAlpha=f;k.drawImage(plan0,0,0,SW,SH);k.globalAlpha=1}},
 async list(k,T){const a=await rec('r2',Math.min(1.945,.62+(T-t.groc))),m=io(at(T,t.rows-.45,t.rows-.05))*154;k.drawImage(a,0,0,SW,SH);if(m>0){const l=await img('r2/0119.png'),z=588/SW,bit=(im,y0,y1,dy,c0,c1)=>{k.save();k.beginPath();k.rect(0,c0,SW,c1-c0);k.clip();k.drawImage(im,0,y0*z,588,(y1-y0)*z,0,y0+dy,SW,y1-y0);k.restore()}
   if(m>=154)bit(l,190,SH,0,190,SH);else{bit(a,190,2225,-m,190,2350);bit(l,360,2225,154-m,190,2350);bit(a,2470,SH,-m,2350,SH);bit(l,2470,SH,154-m,2350,SH)}
   k.save();rr(k,49,2245,1108,201,100);k.clip();k.drawImage(l,0,0,SW,SH);k.restore()}
  foods.forEach(([y],i)=>{const v=at(T,t.rows+.22*i,t.rows+.22*i+.2);if(v>0){k.fillStyle=`rgba(255,255,255,${.72*v})`;k.fillRect(80,y-56,1040,112)}})},
 wheel}
const landed=i=>t.deal+.17*i+.5,nudge=(T,i)=>{let n=0;for(let j=i+1;j<5;j++){const a=T-landed(j);if(a>0)n+=16*Math.exp(-a*10)*Math.sin(a*30)}return n}
// the four groceries that make the burger bowl: [row, right edge of its words]
const foods=[[332,660],[1126,745],[1918,935],[2182,860]]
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
 if(T<t.recipes+.02)return draw1.list(s,T)
 return draw1.wheel(s,T)}
// ---- camera: [time, zoom, x, y on the screen]
const C=[603,1311],A=1024,cam=[[0,1.5,603,760],[1.0,1.56,603,740],[1.7,1.1,603,1230],[2.4,1.1,603,1230],[3.05,1.42,603,1330],[4.0,1.42,603,1330],[4.7,1.3,603,1560],[7.4,1.3,603,1560],[7.95,1.16,603,1420],[8.3,1.3,603,1560],[9.25,1.3,603,1560],[9.8,1.42,603,1900],[10.65,1.42,603,1900],[11.35,1,...C],[11.95,1,...C],[12.55,1.62,603,1830],[13.05,1.62,603,1830],[13.7,1,...C],[14.25,1,...C],[14.9,1.42,603,1930],[15.4,1.42,603,1930],[15.85,1.2,603,1500],[16.4,1.2,603,1500],[16.95,1.36,603,2120],[17.37,1.36,603,2120],[17.95,1,...C],[t.groc-.3,1,...C],[t.groc,1.05,603,1360],[t.groc+.75,1.05,603,1360],[t.rows-.02,1,A,1311],[t.recipes-.05,1,A,1311],[t.recipes+.55,1,...C],[t.spin+.5,1,...C],[t.spin+1.5,1.12,603,1150],[TOTAL,1.12,603,1150]]
function camera(T){let i=1;while(i<cam.length-1&&T>cam[i][0])i++;const a=cam[i-1],b=cam[i],k=io((T-a[0])/(b[0]-a[0]));return[Math.exp(lerp(Math.log(a[1]),Math.log(b[1]),k)),lerp(a[2],b[2],k),lerp(a[3],b[3],k)]}
// ---- taps: [when, x, y on the screen]
const taps=[[t.plate,PLATE[0]+40,PLATE[1]+44],[t.fold,332*u-30,170*u+40*u+16],[t.remove,358*u-44*u,0],[t.box1,700,0],[t.box2,700,0],[t.copy,905,0],[t.open,880,0],[t.copyReply,78,1928],[t.paste,830,2170],[t.add,880,2400],[t.groc,966,2347],[t.recipes,603,2347],[t.spin,740,(484+56+18)*u+100]]
{const L=(T,k,d)=>layout(T)[k]-scrollAt(T)+d;taps[2][2]=L(t.remove,'m3',100*Q);taps[3][2]=L(t.box1,'b1',150*Q);taps[4][2]=L(t.box2,'notes',150*Q);taps[5][2]=L(t.copy,'copy',70*Q);taps[6][2]=L(t.open,'copy',(752-565+56)*Q2)}
function finger(T){const a=T-t.swipe;if(a<-.3||a>.55)return;const y=layout(T).m3-scrollAt(T)+96*Q,x=1010+swipe(T)[0]*1.02;c.globalAlpha=out(at(a,-.3,-.1))*(1-at(a,.36,.5));c.fillStyle='rgba(43,35,56,.42)';c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=7;c.beginPath();c.arc(x,y,56,0,7);c.fill();c.stroke();c.globalAlpha=1}
function dot(T){for(const [w,x,y] of taps){const a=T-w;if(a<-.42||a>.45)continue;const inn=out(at(a,-.42,-.2)),off=at(a,.12,.32),p=1-.22*out(at(a,-.1,0))+.22*out(at(a,.03,.2)),yy=y+(1-inn)*70
 if(a>0){c.globalAlpha=.35*(1-out(at(a,0,.45)));c.strokeStyle='#5d3b66';c.lineWidth=9;c.beginPath();c.arc(x,y,66+110*out(at(a,0,.45)),0,7);c.stroke()}
 c.globalAlpha=inn*(1-off);c.fillStyle='rgba(43,35,56,.42)';c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=7;c.beginPath();c.arc(x,yy,66*p,0,7);c.fill();c.stroke();c.globalAlpha=1}}
// ---- the room behind the phone
const tint=[[0,'f4ecf9','e0cdec'],[t.toClaude,'f4ecf9','e0cdec'],[t.toClaude+.45,'f7f6f9','e3e1ea'],[t.back,'f7f6f9','e3e1ea'],[t.back+.5,'f4ecf9','e0cdec'],[t.fill,'f4ecf9','e0cdec'],[t.fill+.45,'fdeef1','f6ccd4'],[t.groc,'fdeef1','f6ccd4'],[t.groc+.2,'f8f2f8','e6dcea'],[t.groc+.45,'eff6ea','cfe2c1'],[t.recipes,'eff6ea','cfe2c1'],[t.recipes+.25,'f8f2f8','e6dcea'],[t.recipes+.55,'f6edfa','dfc9ec'],[TOTAL,'f6edfa','dfc9ec']]
const hex=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)),room=(T,j)=>{let i=1;while(i<tint.length-1&&T>tint[i][0])i++;const k=at(T,tint[i-1][0],tint[i][0]),a=hex(tint[i-1][j]),b=hex(tint[i][j]);return`rgb(${a.map((v,n)=>lerp(v,b[n],k).toFixed(1)).join()})`}
const [nz,nk]=mk(W,H);{const d=nk.createImageData(W,H);let q=7;for(let i=0;i<d.data.length;i+=4){q=(q*1103515245+12345)&0x7fffffff;const v=(q>>16)&1;d.data[i]=d.data[i+1]=d.data[i+2]=v*255;d.data[i+3]=(q>>17)%5}nk.putImageData(d,0,0)}
const [cv,c]=mk(W,H),BZ=26,RIM=9,E=BZ+RIM,R=186,S0=H*.9/(SH+2*E)
export async function draw(T){await screen(T)
 const ang=160*Math.PI/180,L=Math.abs(W*Math.sin(ang))+Math.abs(H*Math.cos(ang)),dx=Math.sin(ang)*L/2,dy=-Math.cos(ang)*L/2
 c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;const g=c.createLinearGradient(W/2-dx,H/2-dy,W/2+dx,H/2+dy);g.addColorStop(0,room(T,1));g.addColorStop(1,room(T,2));c.fillStyle=g;c.fillRect(0,0,W,H)
 const [z,fx,fy]=camera(T),q=S0*z,ox=W/2-fx*q,oy=H/2-fy*q
 c.setTransform(q,0,0,q,ox,oy)
 c.fillStyle='#3b3b40';for(const [x,y,h] of [[-E-6,470,90],[-E-6,650,165],[-E-6,850,165],[SW+E-6,700,260]]){rr(c,x,y,12,h,5);c.fill()}
 c.save();c.shadowColor='rgba(60,30,80,.30)';c.shadowBlur=150*q;c.shadowOffsetY=55*q;c.fillStyle='#55555c';rr(c,-E,-E,SW+2*E,SH+2*E,R+E);c.fill();c.restore()
 c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(nz,0,0);c.restore()
 const m=c.createLinearGradient(-E,0,SW+E,0);m.addColorStop(0,'#8b8b92');m.addColorStop(.03,'#4a4a50');m.addColorStop(.97,'#4a4a50');m.addColorStop(1,'#8b8b92');c.fillStyle=m;rr(c,-E,-E,SW+2*E,SH+2*E,R+E);c.fill()
 c.fillStyle='#050506';rr(c,-BZ,-BZ,SW+2*BZ,SH+2*BZ,R+BZ);c.fill()
 c.save();rr(c,0,0,SW,SH,R);c.clip();c.drawImage(scr,0,0);c.restore()
 c.fillStyle='#000';rr(c,378,40,430,112,56);c.fill()
 finger(T);dot(T);c.setTransform(1,0,0,1,0,0);show(T,ox,oy,q)
 // the copied reply travels from Claude to Figg's paste box
 const l=at(T,t.copyReply+.08,t.copyReply+.75),n=at(T,t.paste-.42,t.paste+.06);if(l>0&&n<1){const k=io(l),j=io(n),A=[ox+593*q,oy+1125*q,1158*q],B=[1150,770+8*Math.sin(T*3),310],D=[ox+603*q,oy+1985*q,190];let x=lerp(A[0],B[0],k),y=lerp(A[1],B[1],k)-90*Math.sin(Math.PI*k),w=lerp(A[2],B[2],back(l,.6)),a=7*k
  if(n>0){x=lerp(x,D[0],j);y=lerp(y,D[1],j)-120*Math.sin(Math.PI*j);w=lerp(w,D[2],j);a=lerp(7,-4,j)}
  c.save();c.translate(x,y);c.rotate(a*Math.PI/180);c.globalAlpha=cl(l*8)*(1-at(n,.86,1));c.shadowColor='rgba(60,30,80,.32)';c.shadowBlur=46*k;c.shadowOffsetY=20*k;const h=w*1560/1158;c.drawImage(card,-w/2,-h/2,w,h);c.restore()}}
// ---- in front of the phone: the plates that become the plan, and the groceries that become a meal
const put=(im,x,y,d,rot,a=1,sh=1)=>{c.save();c.globalAlpha=a;c.translate(x,y);c.rotate(rot);c.shadowColor=`rgba(60,20,50,${.26*sh})`;c.shadowBlur=36;c.shadowOffsetY=16;if(sh){c.fillStyle='#fdf6ee';c.beginPath();c.arc(0,0,d/2-2,0,7);c.fill();c.shadowColor='transparent'}c.drawImage(im,-d/2,-d/2,d,d);c.restore()}
function show(T,ox,oy,q){
 // five plates spin round like a wheel, then each is dealt into the phone and turns into one of Monday's meals
 if(T>t.ring&&T<landed(4))deck.forEach((m,i)=>{const go=t.deal+.17*i,a=T-t.ring,b=back(at(T,t.ring+.05*i,t.ring+.05*i+.42),1.4);if(b<=0||T>=landed(i))return;const w=2.2*a+3.1*a*a*.55,th=-Math.PI/2+i*Math.PI*.4+w,X=720+410*b*Math.cos(th),Y=900+410*b*Math.sin(th),d=292*b,self=w*1.4
  if(T<go)return put(figPlates[i],X,Y,d,self)
  const k=io(at(T,go,go+.5)),h=Math.min(m.h,SH-70-PILE(i)),W1=1086*q,H1=h*q,X1=ox+603*q,Y1=oy+(PILE(i)+h/2)*q,x=lerp(X,X1,k),y=lerp(Y,Y1,k)-110*Math.sin(Math.PI*k),sz=cl((k-.25)/.75),ww=lerp(d,W1,sz),hh=lerp(d,H1,sz),rad=lerp(d/2,74*q,sz),rot=lerp(self%(Math.PI*2),Math.PI*2*Math.round((self%(Math.PI*2))/(Math.PI*2)),io(cl(k*1.5))),mix=at(k,.35,.7)
  c.save();c.translate(x,y);c.rotate(rot);c.shadowColor='rgba(60,20,50,.24)';c.shadowBlur=36;c.shadowOffsetY=14;c.fillStyle=['#fbeac2','#fbdadd','#dde8d0','#e8d8ee','#dde8d0'][i];rr(c,-ww/2,-hh/2,ww,hh,rad);c.fill();c.shadowColor='transparent';c.clip();if(mix>0){c.globalAlpha=mix;c.drawImage(m.v,0,0,1086,h,-ww/2,-hh/2,ww,hh)}if(mix<1){c.globalAlpha=1-mix;const e=Math.max(ww,hh);c.drawImage(figPlates[i],-e/2,-e/2,e,e)}c.restore()
  if(k>.6){c.setTransform(q,0,0,q,ox,oy);tabs(c);c.setTransform(1,0,0,1,0,0)}})
 // four rows leave the list, land on a plate as food, and the plate goes onto the wheel
 const a0=t.rows-.25;if(T>a0&&T<t.spin+1.22){const n=back(at(T,a0,a0+.45),1.5),hop=T-(t.rows+.22*3+.55),full=hop>0?out(at(hop,0,.6)):0,k=io(at(T,t.recipes+.02,t.recipes+.6)),e=io(at(T,t.spin+.5,t.spin+1.22));const S=slot(LAND,turn(T));let x=lerp(1120,1205,k),y=lerp(900,560,k)+7*Math.sin(T*3)*(1-e),d=lerp(540,330,k)*n
  x=lerp(x,ox+S[0]*q,e);y=lerp(y,oy+S[1]*q,e)-150*Math.sin(Math.PI*e);d=lerp(d,S[2]*q,e);const r=(1-n)*-2+Math.PI*2*full+Math.PI*2*e
  put(DRIM.burger,x,y,d,r);foods.forEach((_,i)=>{const p=back(at(T,t.rows+.22*i+.42,t.rows+.22*i+.7),2.2);if(p>0)put(layers.burger[i],x,y,d*(.55+.45*p),r,cl(p*2),0)})}
 foods.forEach(([y,x1],i)=>{const s0=t.rows+.22*i,v=at(T,s0,s0+.52);if(v<=0||v>=1)return;const k=io(v),w=(x1-70)*q,h=104*q,X=lerp(ox+(70+x1)/2*q,1120,k),Y=lerp(oy+y*q,900,k)-170*Math.sin(Math.PI*k),z=lerp(1.06,.42,cl((k-.4)/.6));c.save();c.translate(X,Y);c.rotate(.12*Math.sin(Math.PI*k));c.scale(z,z);c.globalAlpha=1-at(v,.84,1);c.shadowColor='rgba(40,60,30,.25)';c.shadowBlur=30;c.shadowOffsetY=12;c.fillStyle='#fff';rr(c,-w/2,-h/2,w,h,h/2);c.fill();c.shadowColor='transparent';c.clip();const f=SW/588;c.drawImage(rowsPic,70/f,(y-50)/f,(x1-70)/f,100/f,-w/2,-h/2,w,h);c.restore()})}
const rowsPic=await img('r2/0119.png')
const [,,mode,...a]=process.argv,N=TOTAL*FPS;fs.mkdirSync(OUT,{recursive:true})
if(mode==='still')for(const T of a){await draw(+T);fs.writeFileSync(`${OUT}/${(+T).toFixed(3).padStart(6,'0')}.png`,cv.toBuffer('image/png'))}
else{const k=+a[0],n=+a[1],F=Math.floor(N*k/n),Z=Math.floor(N*(k+1)/n)
 const ff=spawn('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',`${W}x${H}`,'-r','60','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp+bicubic,format=yuv420p','-c:v','libx264','-threads','1','-preset','veryfast','-crf','14','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',`${OUT}/part${k}.mp4`],{stdio:['pipe','inherit','inherit']})
 for(let i=F;i<Z;i++){await draw(i/FPS);if(!ff.stdin.write(Buffer.from(c.getImageData(0,0,W,H).data.buffer)))await new Promise(r=>ff.stdin.once('drain',r))}
 ff.stdin.end();await new Promise(r=>ff.on('close',r));console.log(k,Z-F)}
