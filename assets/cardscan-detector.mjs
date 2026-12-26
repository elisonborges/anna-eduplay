import {DICTIONARY,MAX_CARDS} from './cardscan-engine.mjs';
let loading;
function script(path){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL(path,import.meta.url).href;s.onload=resolve;s.onerror=()=>reject(Error('Não foi possível carregar o leitor local.'));document.head.append(s)})}
export async function loadDetector(){if(!loading)loading=(async()=>{if(!window.CV)await script('./vendor/cardscan/cv.js');if(!window.AR)await script('./vendor/cardscan/aruco.js');if(!window.AR?.Detector)throw Error('Leitor indisponível.');return window.AR})().catch(e=>{loading=null;throw e});return loading}
export const createDetector=AR=>new AR.Detector({dictionaryName:DICTIONARY,maxHammingDistance:2});
export function markerBits(AR,id){if(!Number.isInteger(id)||id<1||id>MAX_CARDS)throw Error('Cartão inválido.');const d=new AR.Dictionary(DICTIONARY);return d.codeList[id]}
export function drawMarker(ctx,bits,x,y,cell,rotation=0){
 ctx.save();ctx.translate(x+cell*5,y+cell*5);ctx.rotate(rotation*Math.PI/2);ctx.translate(-cell*5,-cell*5);
 ctx.fillStyle='#fff';ctx.fillRect(0,0,10*cell,10*cell);
 ctx.fillStyle='#000';ctx.fillRect(cell,cell,8*cell,8*cell);
 ctx.fillStyle='#fff';for(let i=0;i<36;i++)if(bits[i]==='1')ctx.fillRect((2+i%6)*cell,(2+Math.floor(i/6))*cell,cell,cell);ctx.restore();
}
export function sampleImage(AR,canvas,count,options=4){
 const ctx=canvas.getContext('2d',{willReadFrequently:true});canvas.width=600;canvas.height=220;ctx.fillStyle='#dedede';ctx.fillRect(0,0,600,220);
 for(let i=0;i<Math.min(count,3);i++)drawMarker(ctx,markerBits(AR,i+1),15+i*195,25,16,-(i%options));return ctx.getImageData(0,0,canvas.width,canvas.height);
}
