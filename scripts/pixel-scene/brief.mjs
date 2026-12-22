// 대전 전경(한빛탑·엑스포다리·갑천·계룡산 능선) 장면 계획. 시간대별 색과 빛만 바꾼다.
import fs from 'fs';
const W=400,H=120; const f=(x,y)=>[+(x/W).toFixed(4),+(y/H).toFixed(4)];
const poly=(...p)=>p.map(([x,y])=>f(x,y)); const box=(x,y,w,h)=>[x/W,y/H,w/W,h/H];
const T={
 day:{sky:'#74c0ea',r1:'#86a9c4',r2:'#6da268',water:'#3f93bd',bank:'#7cb154',path:'#e2c890',tree:'#4f9a4a',tower:'#e8e4d8',deck:'#5f8fb0',glass:'#5f8fb0',red:'#d8553f',blue:'#3f7fc4',road:'#ece2cc',key:{azimuth:130,elevation:48,behind:false,color:'#fff2d0',intensity:1.25},fill:{near:.48,far:.58},haze:{color:'#a8d4ea',from:.08,to:.5},lamps:0,
  b:['#e4d2ac','#bccad2','#dcb48a','#cdd4d8','#94bad2','#e0caa2','#c2ccd2','#d8ac8a','#dccfb2','#a4c4d2','#dcbc9a']},
 sunset:{sky:'#f0a49c',r1:'#8c6c9c',r2:'#6c6474',water:'#8c6c9c',bank:'#8a8a48',path:'#dcae74',tree:'#6a7a40',tower:'#ecd0b4',deck:'#8a7494',glass:'#8a7494',red:'#d8553f',blue:'#5a6cae',road:'#ecc8a0',key:{azimuth:158,elevation:26,behind:false,color:'#ffdcb4',intensity:1.25},fill:{near:.44,far:.55},haze:{color:'#e8a0a4',from:.08,to:.42},lamps:0,
  b:['#d8ac88','#b49ca8','#cc9470','#bca8ac','#a08eac','#d4a884','#b4a0a8','#c48c74','#ccae90','#a898b0','#cc9c7c']},
 night:{sky:'#27305e',r1:'#3a4676',r2:'#34506a',water:'#2a4272',bank:'#3c6458',path:'#8c8470',tree:'#2f5e58',tower:'#aab0c8',deck:'#e8c878',glass:'#46689c',red:'#b85060',blue:'#4a74c0',road:'#98a0b8',key:{azimuth:60,elevation:50,behind:false,color:'#a8bcf4',intensity:.9},fill:{near:.42,far:.5},haze:{color:'#344078',from:.08,to:.42},lamps:1,
  b:['#505a80','#46587e','#5c567a','#4e6088','#40608a','#5a5c7e','#4a5a80','#605676','#545e82','#446088','#5a587a']}};
const t=T[process.argv[2]]; const sh=[];const add=(id,plane,s,tone,form,o={})=>sh.push({id,plane,...s,tone,form,role:'mass',pattern:'none',cast:'none',...o});
add('sky','sky',{box:[0,0,1,1]},t.sky,'flat');
add('ridge1','far',{outline:poly([0,66],[14,60],[26,62],[42,53],[52,55],[66,47],[74,50],[86,44],[98,51],[112,55],[128,60],[150,56],[168,60],[188,52],[204,56],[222,49],[240,58],[262,55],[284,48],[300,52],[318,45],[338,53],[360,50],[380,57],[400,54],[400,90],[0,90])},t.r1,{kind:'relief'});
add('ridge2','mid',{outline:poly([0,68],[20,62],[40,66],[64,59],[90,67],[120,70],[150,66],[180,62],[210,67],[236,60],[260,65],[290,60],[320,67],[350,61],[376,66],[400,62],[400,90],[0,90])},t.r2,'relief',{pattern:{kind:'clumps',cell:.03}});
const B=[[3,60,11],[16,53,9],[27,64,12],[172,60,10],[184,49,9],[195,62,13],[210,55,10],[222,64,11],[235,52,9],[246,60,10],[314,63,11],[384,58,12]];
B.forEach(([x,y,w],i)=>{const h=88-y;add('b'+i,'city',{box:box(x,y,w,h)},t.b[i%11],{kind:'plane',yaw:i%2?20:-20},{group:'city'});add('br'+i,'city',{box:box(x-0,y-2,w,2)},t.b[(i+3)%11],'flat',{group:'roof'});});
// 대전역 철도 쌍둥이 빌딩: 유리 외벽 두 동과 이어 주는 저층부
for(const [i,x] of [[0,272],[1,290]]){add('tt'+i,'city',{outline:poly([x,40],[x+13,36],[x+13,88],[x,88])},t.glass,{kind:'plane',yaw:i?20:-20},{group:'city',gloss:.4});add('ts'+i,'city',{box:box(x+6,40,1,48)},t.tower,'flat',{group:'roof'});}
add('tl','city',{box:box(268,80,40,8)},t.b[3],'flat',{group:'city'});
// 국립중앙과학관 천체관: 둥근 지붕과 넓은 기단
{const o=[];for(let k=0;k<=16;k++){const a=Math.PI*k/16;o.push([352-17*Math.cos(a),77-17*Math.sin(a)]);}
add('dome','city',{outline:poly(...o)},t.tower,{kind:'round',of:'sphere'},{group:'dome'});}
add('dbase','city',{box:box(330,77,44,11)},t.b[1],{kind:'plane',yaw:-10},{group:'city'});
for(let x=334;x<372;x+=6)add('dw'+x,'city',{box:box(x,80,3,6)},t.deck,'flat',{group:'roof'});
// 먼 강변 둑
add('farbank','city',{box:box(0,86,W,4)},t.r2,'flat',{pattern:{kind:'clumps',cell:.03}});
// 갑천
add('water','play',{box:box(0,89,W,19)},t.water,'flat',{reflect:.6,gloss:.2,pattern:{kind:'streaks',cell:.008}});
// 엑스포다리: 붉은·푸른 쌍아치
const arch=(x0,x1,base,rise,th)=>{const o=[],i=[],n=22;for(let k=0;k<=n;k++){const u=k/n,x=x0+(x1-x0)*u;o.push([x,base-rise*4*u*(1-u)]);const u2=k/n,xi=x0+th+(x1-x0-2*th)*u2;i.unshift([xi,base-(rise-th)*4*u2*(1-u2)]);}return poly(...o,...i)};
add('archB','play',{outline:arch(52,128,86,31,3)},t.blue,'flat',{group:'arch'});
add('archR','play',{outline:arch(38,114,86,31,3)},t.red,'flat',{group:'arch'});
for(let x=46;x<=122;x+=6)add('h'+x,'play',{box:box(x,74,1,12)},t.road,'flat',{group:'hanger'});
add('deck','play',{box:box(24,85,116,3)},t.road,'flat');add('deck2','play',{box:box(24,88,116,1)},t.blue,'flat');
for(const x of[38,82,126])add('p'+x,'play',{box:box(x-2,89,5,6)},t.road,{kind:'round',of:'cylinder'},{group:'pier'});
// 한빛탑: 아래가 넓은 콘크리트 몸통 + 전망대 + 첨탑
const X=152;
add('tw','play',{outline:poly([X-3,60],[X+4,60],[X+5,72],[X+10,90],[X-9,90],[X-4,72])},t.tower,{kind:'round',of:'cylinder'});
add('tws','play',{outline:poly([X,63],[X+1,63],[X+2,90],[X-1,90])},t.deck,'flat');
add('dk1','play',{outline:poly([X-9,57],[X+10,57],[X+7,61],[X-6,61])},t.tower,{kind:'round',of:'cylinder'});
add('dk2','play',{box:box(X-8,54,17,3)},t.deck,{kind:'round',of:'cylinder'},t.lamps?{emis:120,role:'light'}:{gloss:.5});
add('dk3','play',{outline:poly([X-7,54],[X-4,51],[X+5,51],[X+8,54])},t.tower,{kind:'round',of:'cylinder'});
add('neck','play',{box:box(X-1,46,3,5)},t.tower,'flat');
add('sp2','play',{box:box(X-1,43,3,3)},t.red,'flat');add('sp','play',{box:box(X,37,1,6)},t.tower,'flat');
// 앞 둑과 산책로
add('bank','play',{outline:poly([0,104],[30,103],[70,106],[120,104],[170,106],[215,103],[260,104],[310,106],[360,103],[400,104],[400,124],[0,124])},t.bank,{kind:'relief'},{pattern:{kind:'marks',cell:.013},edge:{kind:'chip',amp:.01,cell:.026}});
add('path','play',{outline:poly([0,113],[60,111],[130,113],[200,111],[260,113],[330,111],[400,113],[400,117],[330,115],[260,117],[200,115],[130,117],[60,115],[0,117])},t.path,'flat',{pattern:{kind:'marks',cell:.013}});
fs.writeFileSync(process.argv[2]+'.brief.json',JSON.stringify({size:[W,H],scene:[1,1],planes:['city','mid','far'],backdrop:true,shapes:sh,
 light:{key:t.key,fill:t.fill,haze:t.haze,lamps:t.lamps?[[60,1],[108,1],[X,0]].map(([x,b])=>({x:x/W,y:(b?84:55)/H,radius:b?.22:.4,color:'#ffcf86',plane:'play'})):[],mirrors:[]},motion:[],regions:[]}));
