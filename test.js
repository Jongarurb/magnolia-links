const L=require('./lib.js'),O=require('./osm.js'),assert=require('assert');
// geometría: 100 m al norte ≈ 0.0008993° de latitud
const a=[40,-3],b=[40+0.0008993,-3];assert(Math.abs(L.hav(a,b)-100)<0.5);
// green cuadrado de 20 m centrado a 150 m al norte; desde el sur: f≈140, c=150, b≈160
const dl=m=>m/111195,c=[40+dl(150),-3],h=dl(10),hl=h/Math.cos(40*Math.PI/180);
const green={c,poly:[[c[0]-h,c[1]-hl],[c[0]-h,c[1]+hl],[c[0]+h,c[1]+hl],[c[0]+h,c[1]-hl]]};
const g=L.greenDist(a,green);assert(Math.abs(g.c-150)<1&&Math.abs(g.f-140)<1.5&&Math.abs(g.b-160)<1.5,JSON.stringify(g));
// bunker a 80-95 m
const bk=[[40+dl(80),-3-hl],[40+dl(80),-3+hl],[40+dl(95),-3+hl],[40+dl(95),-3-hl]];
const nf=L.nearFar(a,bk);assert(Math.abs(nf[0]-80)<1.5&&nf[1]>=95,nf);
// WHS
assert.strictEqual(L.indexFrom([10,12]),null);
assert.strictEqual(L.indexFrom([10,12,14]),8);          // mejor(10) -2
assert.strictEqual(L.indexFrom(Array.from({length:20},(_,i)=>10+i)),13.5); // media de 10..17
// ronda de 18: par 72, CR 71.5 slope 130, hcp 18.4 -> ch=round(18.4*130/113-0.5)=21
const course={nHoles:18,tees:{yellow:{cr:71.5,slope:130}},holes:Array.from({length:18},(_,i)=>({par:i%9<3?3:(i%9<6?4:5)>0?4:4,si:i+1}))};
course.holes.forEach((h,i)=>h.par=[4,4,3,5,4,4,3,4,5][i%9]);
const r={range:[0,18],tee:'yellow',holes:course.holes.map(()=>({s:6,p:2,f:null,g:null}))};
const k=L.calcRound(r,course,18.4);assert.strictEqual(k.ch,21);assert.strictEqual(k.gross,108);
assert(k.complete&&k.diff!=null);console.log('ch',k.ch,'ags',k.ags,'diff',k.diff,'sf',k.sf);
// 9 hoyos
const r9={range:[0,9],tee:'yellow',holes:r.holes};course.tees.yellow.f={cr:35.6,slope:128};
const k9=L.calcRound(r9,course,18.4);console.log('9h ch',k9.ch,'diff18eq',k9.diff);assert(k9.diff!=null);
// OSM parse con fixture
const way=(id,tags,pts)=>({type:'way',id,tags,geometry:pts.map(p=>({lat:p[0],lon:p[1]}))});
const els=[way(1,{golf:'hole',ref:'1',par:'4',handicap:'7'},[[40,-3],[40+dl(300),-3]]),way(2,{golf:'hole',ref:'2',par:'3'},[[40.01,-3],[40.01+dl(150),-3]]),
 way(3,{golf:'green'},green.poly.concat([green.poly[0]]).map(p=>[p[0]+dl(150),p[1]])), way(4,{golf:'bunker'},bk)];
const p=O.parse(els);assert.strictEqual(p.groups.length,1);
const course2=O.build({id:'way/9',name:'Test',lat:40,lon:-3},p.groups[0],p.feats);
assert.strictEqual(course2.nHoles,9);assert.strictEqual(course2.holes[0].par,4);assert.strictEqual(course2.holes[0].hz.length,1);assert(course2.holes[0].green.poly,'green');
assert(course2.siMissing&&course2.parMissing===false||course2.parMissing===false);
const rEst={range:[0,18],tee:'white',holes:r.holes};const kE=L.calcRound(rEst,course,18.4);
assert(kE.est&&kE.ch===18&&kE.diff!=null,JSON.stringify([kE.est,kE.ch,kE.diff]));
// 9 hoyos jugados dos veces (Zarauz): rating 18 = 68.1/119, par 68 → índice 18.4: ch=round(18.4*119/113+0.1)=19
const z={nHoles:9,tees:{yellow:{cr:68.1,slope:119,f:{cr:34,slope:119}}},holes:[3,4,3,3,4,4,5,4,4].map((par,i)=>({par,si:[6,4,3,8,9,7,2,1,5][i]}))};
const rz={range:[0,18],tee:'yellow',holes:Array.from({length:18},()=>({s:6,p:2}))};
const kz=L.calcRound(rz,z,18.4);assert.strictEqual(kz.par,68);assert.strictEqual(kz.ch,19);assert(!kz.est&&kz.complete,JSON.stringify(kz));
const rz9={range:[0,9],tee:'yellow',holes:rz.holes};const kz9=L.calcRound(rz9,z,18.4);assert(!kz9.est&&kz9.par===34,'9h');
console.log('OK todo',course2.holes.map(h=>[h.n,h.par,h.si,h.len]));
{ const Lb=require('./lib.js'); const r=Lb.resolveRating({cr:69.4,slope:139},35,9); console.assert(r.fixed && Math.abs(r.rating.cr-34.7)<1e-9,'18->9');
  console.assert(Lb.courseHcp(9.3,r.rating,35,9)===5,'ch goiburu 9h'); console.assert(Lb.resolveRating({cr:120,slope:139},35,9).rating===null,'absurdo'); console.log('OK resolveRating'); }
{ const Lb=require('./lib.js');
  const course={id:'c',name:'T',nHoles:9,holes:Array.from({length:9},(_,i)=>({par:[4,3,5][i%3],si:i+1}))};
  const mk=(s,p,f,id)=>({r:{id,date:'2026-01-0'+id,tee:'white',range:[0,9],holes:s.map((x,i)=>({s:x,p:p[i],f:f[i],g:null,clubs:i==0?['d']:[]}))}});
  const rows=[1,2].map(id=>{const r=mk([5,3,6,5,4,5,4,3,5],[2,2,3,2,1,2,2,3,2],['left',null,'hit','hit',null,'right','hit',null,'hit'],id).r;return {r,c:course,k:Lb.calcRound(r,course,10)}});
  const a=Lb.analyze(rows);
  console.assert(a.nh===18 && a.rel.par>0 && a.byPar[3].n===6 && a.putts.n===18 && a.putts.p3===4 && a.fw.n===12 && a.fw.left===2 && a.clubs.d===2,'analyze '+JSON.stringify(a.rel));
  console.assert(a.rounds.length===2 && a.avgVs18!=null && a.courses.c.rounds===2 && a.courses.c.holes[0].n===2,'analyze2');
  console.assert(Lb.analyze(rows,{last:1}).n===1,'last'); console.log('OK analyze', a.avgVs18, a.avgSf18, a.avgPutts18, JSON.stringify(a.scr)); }
