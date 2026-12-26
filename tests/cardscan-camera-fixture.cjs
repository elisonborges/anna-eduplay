// An isolated fake camera only for Chromium regression; no people or real images.
const fs=require('node:fs');const {AR}=require('../assets/vendor/cardscan/aruco.js');
const d=new AR.Dictionary('ARUCO_MIP_36h12'),w=640,h=480,y=Buffer.alloc(w*h,235),uv=Buffer.alloc(w*h/4,128);
function draw(id,x0,y0,turn){const bits=d.codeList[id],cell=18;for(let row=0;row<10;row++)for(let col=0;col<10;col++){
 const white=row===0||row===9||col===0||col===9||(row>1&&row<8&&col>1&&col<8&&bits[(row-2)*6+col-2]==='1');
 let x=col,r=row;for(let i=0;i<turn;i++){const old=x;x=9-r;r=old}
 for(let j=0;j<cell;j++)y.fill(white?235:16,(y0+r*cell+j)*w+x0+x*cell,(y0+r*cell+j)*w+x0+(x+1)*cell);
}}
draw(1,100,120,0);draw(2,340,120,3);const file=process.argv[2];const frame=Buffer.concat([Buffer.from('FRAME\n'),y,uv,uv]);fs.writeFileSync(file,Buffer.concat([Buffer.from('YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420jpeg\n'),...Array.from({length:20},()=>frame)]));
