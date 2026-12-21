const pt=(u,v)=>[320+u+v,388+(u-v)/2]
function slab(u,v,a,b,h,top,l,rgt){box(...pt(u+a,v),a,b,h,top,l,rgt)}
function stripe(u,v,a,b,color,w=2){line(...pt(u,v),...pt(a,b),color,w)}
function parcel(u,v,z=0,shelf=0){
 const [cx,cy]=pt(u+17,v)
 cargoHits.push({x:cx,y:cy-13-z-shelf-16,batch:cargoCells[painted-1]})
 c.save();c.translate(0,-z);slab(u,v,17,17,16,'#ffe0a2','#da9557','#bf703e')
 let [x,y]=pt(u+17,v);line(x-9,y-21,x+8,y-29,'#fff2c2',3);r(x-12,y-14,6,5,white);r(x-11,y-13,4,1,ink);c.restore()}
function rack(u,v){
 for(let h of [0,28,56]){
 c.save();c.translate(0,-h);slab(u,v,76,23,4,'#758ca4','#f69945','#a55236')
 if(h<56)for(let j of [3,21,39,57]){if(painted++<slots)parcel(u+j,v+3,4,h)}
 c.restore()}
 for(let j of [0,38,76]){let [x,y]=pt(u+j,v);r(x-2,y-61,5,63,ink);r(x-1,y-60,2,60,'#597ba0');r(x-2,y-9,5,8,'#ffb937')}}
function structure(){
 slab(190,0,205,288,11,'#4d586e','#333c52','#30374b')
 slab(0,0,190,288,13,'#b3c0c8','#6a7c92','#49576b')
 c.save();c.translate(0,-13)
 for(let i=0;i<190;i+=24)stripe(i,0,i,288,'#9aa9b9',1)
 for(let i=0;i<288;i+=24)stripe(0,i,190,i,'#9aa9b9',1)
 for(let v of [75,213]){for(let a of [-42,42]){stripe(108,v+a,188,v+a,'#ffe18a');stripe(196,v+a,388,v+a,'#e1e9ee')}
 for(let a=200;a<380;a+=22)stripe(a,v,a+11,v,'#ffcf51',3)}
 stripe(8,105,168,105,'#f8f6df');stripe(8,175,168,175,'#f8f6df')
 for(let j=0;j<9;j++)stripe(22+j*15,126,22+j*15,152,'#e1e8e7',5)
 let [x,y]=pt(0,288);wall(x,y-93,191,94,ink);wall(x+2,y-89,187,86,'#7891a9');for(let j=4;j<190;j+=9)wall(x+j,y-86+j/2,2,82,'#92aac1');wall(x,y-96,191,5,'#c4daea')
 c.save();c.translate(x+38,y-69);c.transform(1,.5,0,1,0,0);r(0,0,110,23,ink);c.fillStyle='#8cffe0';c.font='bold 14px monospace';c.fillText('ALMACÉN',24,16);c.restore()
 rack(10,255);rack(96,255)
 for(let u of [18,58,98,138]){slab(u,19,37,37,4,'#c08c5f','#896047','#795545');for(let j of [0,18])for(let k of [0,18]){if(painted++<slots)parcel(u+j,19+k,4)}}
 for(let v of [75,213]){
 for(let j=-38;j<=38;j+=8)stripe(184,v+j,190,v+j+4,j%16===-6?'#ffcd42':ink,5)
 for(let a of [-39,39]){let [x,y]=pt(189,v+a);r(x-3,y-59,7,60,ink);r(x-2,y-58,4,56,'#6885a1');for(let j of [8,17,26])r(x-3,y-j,7,4,'#ffc540')}
 let [x,y]=pt(189,v-42);c.save();c.translate(x,y-72);c.transform(1,-.5,0,1,0,0);r(0,0,85,18,ink);r(2,2,81,14,'#335671');c.fillStyle=white;c.font='bold 11px monospace';c.fillText(v===75?'MUELLE 01':'MUELLE 02',12,13);c.restore()}
 c.restore()
}
const demoRoutes=[];let slots=0,painted=0;
let routes=[],epoch=performance.now(),positions=[],truckHits=[],elapsed=[0,0],previous=epoch
function phase(i){if(!routes[i])return -1;if(routes!==demoRoutes){let s=routes[i].estado||'';return /entregado|finalizado|cancelado|completado/i.test(s)?-1:/en ruta|en curso|tránsito/i.test(s)?21:4}return (elapsed[i]/1000+i*12+2)%36}
function truck(i){
 let v=i?213:75,p=phase(i);if(p<0)return
 let delta=p<12?0:p<21?(p-12)/9:p<27?1:(36-p)/9
 let u=196+Math.round(delta*145),k=i?'#ffa650':'#42dfb5',shade=i?'#bc592e':'#167c78'
 c.save();c.globalAlpha=routes===demoRoutes?Math.min(1,(1-delta)*4):1
 if(routes!==demoRoutes&&delta===1)u=251
 slab(u,v-23,121,46,3,'#333c50',ink,ink)
 slab(u,v-21,118,42,12,dark,ink,ink)
 for(let j of [14,29,77,107]){let [x,y]=pt(u+j,v-22);for(let [d,col] of [[10,ink],[6,'#a4b7c8'],[3,dark]])for(let q=-d;q<=d;q++){let a=Math.round(Math.sqrt(d*d-q*q));r(x+q,y-5-a,1,2*a+1,col)}}
 c.translate(0,-13);slab(u,v-22,83,44,43,'#f6fcff','#d7e3ef','#95b3cb')
 let [x,y]=pt(u,v-22);c.save();c.translate(x,y-43);c.transform(1,.5,0,1,0,0);r(1,32,81,7,shade);r(1,31,56,3,'#1674ea');r(57,31,25,3,'#17a6a0');c.fillStyle='#203452';c.font='bold 13px monospace';c.fillText('SWIFTPORT',6,18);c.font='bold 9px monospace';c.fillText('LOGISTICS',17,28);c.restore()
 slab(u+86,v-22,32,44,34,k,shade,k)
 ;[x,y]=pt(u+118,v-22);c.save();c.translate(x,y);c.transform(1,-.5,0,1,0,0);r(3,-31,38,15,ink);r(5,-30,34,10,'#618ca8');r(7,-29,11,3,'#b5ebf5');r(9,-12,26,10,ink);for(let j of [4,7,10])r(11,-j,22,1,'#849bb0');for(let j of [2,36])r(j,-8,6,5,'#fff6b8');c.restore()
 wall(x-25,y-43,21,14,ink);wall(x-23,y-40,17,9,'#749db9');r(x-21,y-20,5,2,ink)
 if(false&&p>12&&p<36&&t%850<425)r(x+3,y-38,7,4,'#ffd34c')
 truckHits.push([x-25,y-24,i]);c.restore()
}
const walks=[
 [[207,199],[207,199],[253,222],[319,250],[340,306],[390,340],[463,370],[525,404],[551,411],[551,411],[463,370],[390,340],[340,306],[319,250],[253,222],[207,199]],
 [[425,211],[391,228],[362,249],[416,269],[469,289],[514,303],[571,329],[640,333],[671,333],[671,333],[571,329],[514,303],[469,289],[416,269],[362,249],[391,228],[425,211]]]
function locate(i){
 let path=walks[i],n=(elapsed[i]/1650+(i?3.2:1.55))%(path.length-1),j=Math.floor(n),f=n-j,a=path[j],b=path[j+1]
 return [Math.round(a[0]+(b[0]-a[0])*f),Math.round(a[1]+(b[1]-a[1])*f),busy(i)&&(a[0]!==b[0]||a[1]!==b[1]),b[0]<a[0]]}
function worker(i){let [x,y,moving,left]=positions[i];c.save();c.translate(x,y);if(left)c.scale(-1,1);diamond(0,0,17,6,'#191c383d')
 let step=moving?Math.sin(t/105):0
 c.save();c.beginPath();c.rect(-22,-67,44,56);c.clip();avatar(i,0,-Math.round(Math.abs(step)*2),moving);c.restore()
 for(let dir of [-1,1]){let h=Math.round(Math.max(0,dir*step*5)),x=dir*5-4+Math.round(dir*step*3);r(x,-14,8,14-h,ink);r(x+1,-13,6,8-h,dark);r(x,-4-h,9,3,white)}
 if(x>500){r(-12,-27,24,16,'#c98a4b');r(-12,-27,24,3,'#ffdb98');r(-2,-27,4,15,'#ffe0aa');r(4,-22,6,5,white)}
 c.restore()}
function adminWing(){
 slab(-288,-246,288,246,12,'#b3c8d6','#58728c','#526780')
 c.save();c.translate(0,-12)
 for(let i=0;i<288;i+=24)stripe(-288+i,-246,-288+i,0,'#9bb2c6',1)
 for(let i=0;i<246;i+=24)stripe(-288,-i,0,-i,'#9bb2c6',1)
 for(let [x,y] of [[-95,387],[41,342],[162,404],[31,457]]){diamond(x,y,67,33,'#475e80');diamond(x,y,63,31,'#587599')}
 c.save();c.translate(-214,367);c.transform(1,-.5,0,1,0,0)
 r(0,-68,246,69,ink);r(3,-65,240,62,'#6f8ba6');r(1,-69,245,4,'#dae9fa')
 for(let j=6;j<241;j+=12)r(j,-62,2,57,'#829fb8')
 r(53,-53,140,31,ink);r(56,-50,134,25,'#0b1f3a');c.font='bold 14px monospace';c.fillStyle='#72e9e1';c.fillText('ADMINISTRACIÓN',64,-32);c.restore()
 plant(-182,373,1.15);plant(245,395,.95);plant(76,491,.9)
 for(let a=0;a<3;a++){let x=-55+a*21,y=448+a*10;box(x,y,20,13,22,white,'#717e99','#4b5a73');wall(x-17,y-24,14,14,'#adc6ce');wall(x-14,y-19,7,2,ink)}
 c.restore()
 diamond(316,164,76,38,'#283750');diamond(316,164,70,35,'#c7a864');diamond(316,164,66,33,'#354a6b')
 plant(252,165,.65);plant(380,165,.65)
}
function depot(){
 c=bg.getContext('2d');structure();adminWing();c=ctx
}
function render(){
 t=performance.now();let dt=Math.min(120,t-previous);previous=t
 people.forEach((p,i)=>{if(i<2)elapsed[i]+=dt})
 positions=people.map((p,i)=>i<2?locate(i):[p[2],p[3]]);truckHits=[]
 ctx.clearRect(0,0,art.width,art.height);ctx.drawImage(bg,0,0);ctx.save();ctx.translate(242,0)
 people.forEach((p,i)=>desk(i,i===boss||busy(i)));truck(1);truck(0)
 positions.forEach(([x,y],i)=>{if(i<2)worker(i);tags[i].style.left=(x+242)*scale+'px';tags[i].style.top=(y-58)*scale+'px'});ctx.restore()
}
