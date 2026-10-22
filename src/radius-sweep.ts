export function sweepRadii(start:number,end:number,count:number):number[]{
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<.01||end>100||end<=start||!Number.isInteger(count)||count<2||count>12)throw Error('Choose increasing radii from 0.01 to 100 and 2–12 steps.');
 return Array.from({length:count},(_,i)=>i===count-1?end:start+(end-start)*i/(count-1));
}
