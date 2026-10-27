/** Bounded exploratory sampling. Finite samples do not certify continuity. */
export function sampleFlight(f:(x:number)=>number,min:number,max:number){
 const intervals=Math.min(16384,Math.max(1024,Math.ceil((max-min)*32)));
 const step=(max-min)/intervals;
 const values=Array.from({length:intervals+1},(_,i)=>{const x=i===intervals?max:min+i*step;return {x,y:f(x)};});
 let sum=0;
 const integral=values.map((v,i)=>{if(i){const previous=values[i-1];sum=Number.isFinite(sum)&&Number.isFinite(v.y)&&Number.isFinite(previous.y)?sum+(v.y+previous.y)*.5*step:NaN;}return {x:v.x,y:sum};});
 const derivative=values.map(v=>{const h=Math.cbrt(Number.EPSILON)*Math.max(1,Math.abs(v.x));return {x:v.x,y:(f(v.x+h)-f(v.x-h))/(2*h)};});
 return {values,integral,derivative,count:intervals+1,capped:intervals===16384};
}
