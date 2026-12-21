const $=id=>document.getElementById(id),art=$('art'),ctx=art.getContext('2d')
let c=ctx,t=0
const ink='#27283f',white='#fff7e6',wood='#f2b770',dark='#43445d'
function r(x,y,w,h,k){c.fillStyle=k;c.fillRect(Math.round(x),Math.round(y),w,h)}
function line(x,y,X,Y,k,w=1){let n=Math.max(Math.abs(X-x),Math.abs(Y-y),1);for(let i=0;i<=n;i++)r(x+(X-x)*i/n,y+(Y-y)*i/n,w,w,k)}
function diamond(x,y,a,b,k){for(let j=-a;j<a;j++)r(x+j,y-Math.round((a-Math.abs(j))*b/a),1,Math.max(1,2*Math.round((a-Math.abs(j))*b/a)),k)}
function box(x,y,a,b,h,top,lft,rgt){
for(let j=-a;j<=b;j++){let v=j<0?j/2:-j/2;r(x+j,y+v-h,1,h+1,j<0?lft:rgt);r(x+j,y+v,1,1,ink);let d=Math.min(j+a,b-j,a,b);r(x+j,y+v-h-d,1,d+1,top);r(x+j,y+v-h-d,1,1,ink)}
line(x-a,y-a/2-h,x,y-h,ink);line(x,y-h,x+b,y-b/2-h,ink);for(let j of [-a,0,b])r(x+j,y-Math.abs(j)/2-h,1,h,ink)}
function wall(x,y,w,h,k){for(let j=0;j<w;j++)r(x+j,y+j/2,1,h,k)}
function plant(x,y,s=1){c.save();c.translate(x,y);c.scale(s,s);diamond(0,0,13,5,'#35253b44');r(-7,-14,14,14,ink);r(-6,-12,12,11,'#dd9b74');r(-5,-11,6,9,'#ffdbab');r(-9,-16,18,5,ink);r(-8,-15,16,3,white)
for(let [u,v,k] of [[-12,-34,'#1f795e'],[9,-38,'#268c66'],[-2,-44,'#4ba75b'],[14,-29,'#57bb6a'],[-15,-26,'#65bf67'],[3,-32,'#92d554']]){line(0,-16,u,v,ink,2);line(0,-18,u,v+3,k,2);for(let j=0;j<12;j++){let a=Math.min(4,j,12-j);r(u-a,v+j,a*2+1,1,ink);if(a>1)r(u-a+1,v+j,a*2-1,1,k)}}c.restore()}
function room(){
diamond(320,246,311,154,'#090d2080')
for(let j=-288;j<=288;j++){let y=388-Math.abs(j)/2;r(320+j,y,1,12,ink);r(320+j,y,1,8,j<0?'#97674f':'#704e48');r(320+j,y,1,3,'#ecad69')}
diamond(320,244,288,144,'#edc28a')
for(let i=0;i<24;i++)for(let j=0;j<24;j++){
let x=320+(i-j)*12,y=100+(i+j)*6
line(x,y,x+12,y+6,'#cf9866');if((i+3*j)%4===0)line(x,y,x-12,y+6,'#cf9866');if((i*j)%3===1)line(x,y+3,x+5,y+5,'#f9d79f')}
for(let side of [-1,1]){c.save();c.translate(320,0);c.scale(side,1)
wall(0,6,290,96,ink);wall(1,10,286,90,side==1?'#91a6c1':'#b0c1d5');wall(0,7,288,4,'#e3eff7');wall(1,94,286,5,'#526079');wall(1,93,286,2,'#f0eef2')
for(let x of (side==1?[148,208]:[98,158,218])){let y=21+x/2;wall(x,y,54,60,ink);wall(x+2,y+3,50,54,'#5ea8e1');for(let j=0;j<5;j++)wall(x+3,y+8+j*6,48,7,['#73bdeb','#8cd1f6','#b0e6ff','#c6efff','#ffedd4'][j]);for(let j=3;j<49;j+=8){let h=9+((j*7+x)%19);r(x+j,y+56+j/2-h,8,h,'#667faa');for(let u=2;u<h-2;u+=5)r(x+j+2,y+56+j/2-u,3,2,'#a8def2')}
r(x+25,y+14,3,57,ink);wall(x+2,y+23,50,2,ink);wall(x-2,y+58,58,4,white);wall(x-2,y+62,58,2,dark)}
if(side==1){wall(24,38,96,49,ink);wall(26,41,92,43,white);for(let j=0;j<5;j++){let h=6+j*4;r(34+j*7,78+j*3.5-h,5,h,'#32b18b')}for(let j=0;j<3;j++){wall(75,73+j*8,30-j*4,2,'#637392');wall(69,70+j*8,4,4,['#fd8c70','#ffc85d','#6dacf9'][j])}}
c.restore()}
c.save();c.translate(231,66);c.transform(1,-.5,0,1,0,0);r(0,0,84,38,ink);r(2,2,80,34,'#0b1f3a');c.font='bold 14px monospace';c.fillStyle='#ffffff';c.fillText('SWIFTPORT',4,17);c.font='bold 11px monospace';c.fillStyle='#47e2d5';c.fillText('LOGISTICS',12,30);r(3,34,52,2,'#1674ea');r(55,34,26,2,'#17a6a0');c.restore()
plant(323,119,.85);plant(65,247,1.25);plant(562,248,1.2)
box(500,207,52,15,27,wood,'#bd794f','#915742');for(let j=0;j<3;j++){let x=454+j*16,y=183+j*8;wall(x,y-23,14,20,'#f3d9b2');wall(x+5,y-16,5,2,ink)}
r(459,145,20,24,ink);r(461,147,16,8,dark);r(463,150,4,2,'#65efb5');r(465,159,8,7,white);plant(494,173,.52)
diamond(157,256,77,38,'#685682');diamond(157,256,72,35,'#d88167');diamond(157,256,68,33,'#f2a479')
box(135,269,48,22,10,'#81dacf','#298883','#246067');box(115,255,32,8,26,'#8ee1d2','#38a39c','#26747a');box(140,268,23,8,26,'#8ee1d2','#38a39c','#26747a')
for(let j=0;j<2;j++)box(115+21*j,257+j*10,20,15,9,'#72d5c7','#349c95','#268485')
for(let j=0;j<2;j++)box(96+44*j,249+j*22,6,22,18,'#8ee1d2','#3caaa3','#21777a')
box(179,272,20,17,12,white,'#bb8161','#a46c52');plant(177,252,.4)
diamond(340,337,57,28,'#415985');diamond(340,337,53,26,'#7195bb');diamond(340,337,49,24,'#526f9e')
c.save();c.translate(338,336);c.transform(1,-.5,1,.5,0,0);r(-22,-11,28,18,white);r(8,-6,10,13,'#68f3bc');r(18,0,4,7,'#68f3bc');r(10,-4,6,5,'#304364');r(-27,-8,14,2,'#68f3bc');r(-30,-4,16,2,'#68f3bc');for(let x of [-16,10]){r(x,5,8,7,ink);r(x+2,7,4,3,white)}c.restore()
plant(273,348,1);plant(475,293,.76)
}
const people=[
['Giani','Tráfico',207,199,'#29bd98','#493429','#ffc997','Coordinar la carga del muelle 01'],
['Moises','Almacén',425,211,'#fa9142','#282738','#e9a978','Revisar los palés del muelle 02'],
['Carlos','Contabilidad',-95,375,'#578dfa','#553726','#ffcd9e','Conciliar los gastos de combustible'],
['Lucía','Facturación',41,330,'#ed6689','#8c402b','#ffc193','Revisar los albaranes antes de facturar'],
['Marta','Finanzas',162,392,'#9070eb','#422c30','#ffcf9f','Preparar la previsión de tesorería'],
['Leo','Cobros y pagos',31,445,'#e69638','#b16a32','#ffd0a4','Revisar los vencimientos de proveedores'],
['Javi','Director general',316,166,'#273b60','#47312c','#ffc895','']]
const boss=6
function avatar(i,x,y,busy){
let [,,,,shirt,hair,skin]=people[i],long=i===3||i===4
c.save();c.translate(x,y)
r(-9,-13,18,13,ink);r(-8,-12,6,8,dark);r(2,-12,6,8,dark);r(-10,-4,8,3,white);r(2,-4,8,3,white)
r(-11,-28,22,18,ink);r(-10,-27,20,15,shirt);r(-7,-16,14,3,'#15183433');r(-4,-27,8,4,skin)
if(i===0||i===boss){r(-2,-24,4,11,white);r(-1,-23,2,9,i===boss?"#e39237":ink)}
for(let j of [-1,1]){let h=busy?Math.floor(Math.sin(t/130+j)*1.5):3;r(j*11-3,-24+h,7,10,ink);r(j*11-2,-23+h,5,5,shirt);r(j*11-2,-18+h,5,4,skin)}
c.translate(0,Math.round(Math.sin(t/510+i)))
r(-12,-47,24,20,ink);r(-10,-50,20,25,ink);r(-8,-52,16,3,ink)
if(long){r(-14,-43,28,21,ink);r(-13,-43,26,20,hair)}
r(-10,-44,20,16,skin);r(-8,-29,16,3,skin);r(-11,-46,22,7,hair);r(-9,-49,18,6,hair);r(-7,-51,14,3,hair);r(-11,-42,4,7,hair);r(8,-43,3,7,hair);r(-8,-47,11,2,'#ffffff2e')
if(i===1||i===4){r(-8,-41,10,3,hair);r(-9,-39,6,3,hair)}
if(i===3){r(-8,-56,12,7,ink);r(-7,-55,10,6,hair);r(-7,-51,12,2,shirt)}
for(let j of [-5,5]){r(j,-36,2,(t+i*420)%3200<140?1:4,ink);r(j-1,-31,4,1,'#da856e');if(i===0||i===2){r(j-3,-38,8,1,ink);r(j-3,-32,8,1,ink);r(j-3,-38,1,6,ink);r(j+4,-38,1,6,ink)}}
if(i===0||i===2)r(-1,-36,3,1,ink);r(-1,-29,4,1,'#9b5146')
if(i===2){r(-14,-43,4,11,ink);r(11,-43,4,11,ink);r(-13,-41,2,6,shirt);r(12,-41,2,6,shirt)}
c.restore()}
function desk(i,busy){
let [,,x,y,k]=people[i];c.save();c.translate(x,y);if(i%2)c.scale(-1,1)
diamond(1,4,47,19,'#43274033');box(0,1,14,12,22,dark,ink,ink);r(-16,-35,31,25,ink);r(-14,-33,27,20,dark)

box(2,24,10,12,18,'#8691ab','#586079','#3d4056');box(35,8,7,13,18,dark,dark,ink)
box(3,7,32,43,4,'#f9cf91','#c38753','#986043');c.save();c.beginPath();c.rect(-18,-62,36,49);c.clip();if(i>=2)avatar(i,0,1,busy);c.restore();c.translate(0,-18);box(5,19,8,18,1,'#ecedf4',dark,dark)
for(let j=0;j<3;j++)for(let n=0;n<6;n++)r(1+n*3+j*2,15-n*1.5+j,2,1,dark)
box(25,11,7,8,2,dark,ink,ink);r(23,-3,4,10,ink)
for(let j=0;j<29;j++){let a=-16-j/2;r(10+j,a,1,21,ink);if(j>1&&j<27)r(10+j,a+2,1,16,busy?'#39486a':'#505573')}
for(let j=0;j<4;j++)line(15,-13+j*3,15+(busy?(Math.floor(t/470+j*7)%13)+4:9),-13+j*3-(busy?(Math.floor(t/470+j*7)%13)+4:9)/2,busy?['#6ff6cb',k,white,'#8ebeff'][j]:'#788499')
r(-15,1,9,10,ink);r(-14,2,7,8,white);r(-13,2,5,2,'#8a513b');r(-7,4,3,4,white)
c.restore()}
let bg=document.createElement('canvas');bg.width=1282;bg.height=620;c=bg.getContext('2d');c.translate(242,0);room();c=ctx



