/* eslint-disable */
import fs from 'node:fs'; import {spawn} from 'node:child_process'; import {createRequire} from 'node:module'
const {createCanvas,loadImage}=createRequire('/opt/node-tools/node_modules/')('/opt/node-tools/node_modules/@napi-rs/canvas')
const W=1440,H=1800,FPS=60,SW=1206,SH=2622,TOTAL=20.9
const cv=createCanvas(W,H),c=cv.getContext('2d'); c.imageSmoothingQuality='high'
const cl=(v,a,b)=>Math.min(b,Math.max(a,v)), ease=k=>{k=cl(k,0,1);return k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2}, span=(T,a,b)=>ease((T-a)/(b-a))
// ---- Figg's preview: two screenshots of one page, joined where they overlap; daily totals and scroll bars taken out
const A=await loadImage('s/A.png'),B=await loadImage('s/B.png'),D=2130
const page=createCanvas(SW,SH+D),p=page.getContext('2d'); p.fillStyle='#fff';p.fillRect(0,0,SW,SH+D)
p.drawImage(A,0,0);p.fillStyle='#fff';p.fillRect(0,2500,SW,SH+D-2500);p.drawImage(B,0,370,SW,SH-370,0,2500,SW,SH-370)
const K=SW/700; p.fillStyle='#fff'
for(const [y0,y1,o] of [[400,472,0],[708,780,0],[1016,1088,0],[1324,1396,0],[398,434,D],[663,735,D],[971,1043,D]])p.fillRect(285,y0*K+o,880,(y1-y0)*K)
p.fillRect(1172,190,34,SH+D)
const scr=createCanvas(SW,SH),s=scr.getContext('2d')
const cache=new Map(); const rec=async(d,r)=>{const n=d==='r1'?597:255,f=`${d}/${String(cl(Math.floor(r*60+1e-6)+1,1,n)).padStart(4,'0')}.png`;if(!cache.has(f)){if(cache.size>1)cache.delete(cache.keys().next().value);cache.set(f,await loadImage(f))}return cache.get(f)}
// recording time from finished-video time: [T0,T1,r0,r1] pieces
const at=(T,ps)=>{for(const [a,b,x,y] of ps)if(T<b||ps.at(-1)[1]===b)return x+(y-x)*cl((T-a)/(b-a),0,1)}
const scenes={
 claude:async(k,T)=>k.drawImage(await rec('r1',at(T,[[0,.35,.25,.25],[.35,1.15,.25,1.05],[1.15,3.3,1.05,1.75]])),0,0,SW,SH),
 preview:async(k,T)=>{const y=D*span(T,5.0,6.95);k.drawImage(A,0,0,SW,188,0,0,SW,188);k.fillStyle='#fff';k.fillRect(0,188,SW,SH);k.drawImage(page,0,188+y,SW,SH-188,0,188,SW,SH-188)},
 plan:async(k,T)=>k.drawImage(await rec('r1',at(T,[[8.5,9.65,3.05,3.05],[9.65,15.2,3.05,9.6]])),0,0,SW,SH),
 list:async(k,T)=>k.drawImage(await rec('r2',at(T,[[14.9,15.85,.3,.3],[15.85,18.9,.3,3.35],[18.9,20.9,3.35,4.1]])),0,0,SW,SH)}
const rr=(k,x,y,w,h,r)=>{k.beginPath();k.roundRect(x,y,w,h,r)}
async function screen(T){ s.globalAlpha=1; s.fillStyle='#000';s.fillRect(0,0,SW,SH)
 const slide=span(T,2.95,3.6)
 if(T<3.6){ if(slide<=0)return scenes.claude(s,T)
  const G=SW+60; for(const [n,x] of [['claude',slide*G],['preview',(slide-1)*G]]){s.save();s.translate(x,0);rr(s,0,0,SW,SH,186);s.clip();await scenes[n](s,T);if(n==='claude'){s.fillStyle='#fbfbfb';rr(s,372,34,442,124,62);s.fill()}s.restore()} return }
 const f1=cl((T-8.5)/.1,0,1),f2=cl((T-14.98)/.1,0,1)
 if(T<8.6){await scenes.preview(s,T);if(f1>0){s.globalAlpha=f1;await scenes.plan(s,T);s.globalAlpha=1}return}
 if(T<15.08){await scenes.plan(s,T);if(f2>0){s.globalAlpha=f2;await scenes.list(s,T);s.globalAlpha=1}return}
 return scenes.list(s,T)}
// ---- camera: [time, zoom, x, y on the screen]; eases between neighbours
const C=[SW/2,SH/2], cam=[[0,1,...C],[.75,1,...C],[1.55,1.7,603,1760],[2.45,1.7,603,1760],[3.1,1,...C],[3.6,1,...C],[4.35,1.45,603,760],[4.95,1.45,603,760],[5.75,1,...C],[6.65,1,...C],[7.45,1.6,603,2130],[8.65,1.6,603,2130],[9.5,1,...C],[9.8,1,...C],[10.6,1.3,603,1100],[13.9,1.3,603,1100],[14.7,1,...C],[15.05,1,...C],[15.75,1.45,603,2100],[16.25,1.45,603,2100],[17.1,1,...C],[TOTAL,1,...C]]
function camera(T){let i=1;while(i<cam.length-1&&T>cam[i][0])i++;const a=cam[i-1],b=cam[i],k=ease((T-a[0])/(b[0]-a[0]));const z=Math.exp(Math.log(a[1])+(Math.log(b[1])-Math.log(a[1]))*k)
 const m=Math.abs(b[1]-a[1])<1e-6?k:(z-a[1])/(b[1]-a[1]);return[z,a[2]+(b[2]-a[2])*m,a[3]+(b[3]-a[3])*m]}
const nz=createCanvas(W,H);{const k=nz.getContext('2d'),d=k.createImageData(W,H);let q=7;for(let i=0;i<d.data.length;i+=4){q=(q*1103515245+12345)&0x7fffffff;const v=(q>>16)&1;d.data[i]=d.data[i+1]=d.data[i+2]=v*255;d.data[i+3]=(q>>17)%5}k.putImageData(d,0,0)}
const BZ=26,RIM=9,E=BZ+RIM,R=186,S0=H*.9/(SH+2*E)
export async function draw(T){ await screen(T)
 const ang=160*Math.PI/180,L=Math.abs(W*Math.sin(ang))+Math.abs(H*Math.cos(ang)),dx=Math.sin(ang)*L/2,dy=-Math.cos(ang)*L/2
 c.setTransform(1,0,0,1,0,0);const g=c.createLinearGradient(W/2-dx,H/2-dy,W/2+dx,H/2+dy);g.addColorStop(0,'#f4ecf9');g.addColorStop(1,'#e2d1ee');c.fillStyle=g;c.fillRect(0,0,W,H)
 const [z,fx,fy]=camera(T),q=S0*z; c.setTransform(q,0,0,q,W/2-fx*q,H/2-fy*q)
 c.fillStyle='#3b3b40';for(const [x,y,h] of [[-E-6,470,90],[-E-6,650,165],[-E-6,850,165],[SW+E-6,700,260]]){rr(c,x,y,12,h,5);c.fill()}
 c.save();c.shadowColor='rgba(60,30,80,.30)';c.shadowBlur=150*q;c.shadowOffsetY=55*q;c.fillStyle='#55555c';rr(c,-E,-E,SW+2*E,SH+2*E,R+E);c.fill();c.restore()
 c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(nz,0,0);c.restore()
 const m=c.createLinearGradient(-E,0,SW+E,0);m.addColorStop(0,'#8b8b92');m.addColorStop(.03,'#4a4a50');m.addColorStop(.97,'#4a4a50');m.addColorStop(1,'#8b8b92');c.fillStyle=m;rr(c,-E,-E,SW+2*E,SH+2*E,R+E);c.fill()
 c.fillStyle='#050506';rr(c,-BZ,-BZ,SW+2*BZ,SH+2*BZ,R+BZ);c.fill()
 c.save();rr(c,0,0,SW,SH,R);c.clip();c.drawImage(scr,0,0);c.restore()
 c.fillStyle='#000';rr(c,378,40,430,112,56);c.fill() // the phone's own black camera pill; covers the red recording dot
 c.setTransform(1,0,0,1,0,0)}
const [,,mode,...a]=process.argv,N=TOTAL*FPS
if(mode==='still')for(const T of a){await draw(+T);fs.writeFileSync(`t/${(+T).toFixed(2).padStart(5,'0')}.png`,cv.toBuffer('image/png'))}
else{const k=+a[0],n=+a[1],F=Math.floor(N*k/n),Z=Math.floor(N*(k+1)/n)
 const ff=spawn('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',`${W}x${H}`,'-r','60','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp+bicubic,format=yuv420p','-c:v','libx264','-threads','1','-preset','veryfast','-crf','14','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',`part${k}.mp4`],{stdio:['pipe','inherit','inherit']})
 for(let i=F;i<Z;i++){await draw(i/FPS);if(!ff.stdin.write(Buffer.from(c.getImageData(0,0,W,H).data.buffer)))await new Promise(r=>ff.stdin.once('drain',r))}
 ff.stdin.end();await new Promise(r=>ff.on('close',r))}
