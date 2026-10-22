export type DiceEvent='sum-seven'|'sum-even'|'first-even'|'double'|'impossible'|'all';
export const diceEvents:Record<DiceEvent,string>={'sum-seven':'Sum is 7','sum-even':'Sum is even','first-even':'First die is even',double:'Both dice match',impossible:'Sum is 13 (impossible)',all:'Any outcome'};
export function diceEvent(event:DiceEvent,x:number,y:number):boolean{
 switch(event){case 'sum-seven':return x+y===7;case 'sum-even':return (x+y)%2===0;case 'first-even':return x%2===0;case 'double':return x===y;case 'impossible':return false;case 'all':return true;default:throw Error('Unknown event.');}
}
export function diceProbability(a:DiceEvent,b:DiceEvent){
 const outcomes=Array.from({length:36},(_,i)=>{const x=Math.floor(i/6)+1,y=i%6+1;return {x,y,a:diceEvent(a,x,y),b:diceEvent(b,x,y)};});
 const countA=outcomes.filter(o=>o.a).length,countB=outcomes.filter(o=>o.b).length,both=outcomes.filter(o=>o.a&&o.b).length;
 return {outcomes,countA,countB,both,conditional:countB?both/countB:null,independent:both*36===countA*countB};
}
