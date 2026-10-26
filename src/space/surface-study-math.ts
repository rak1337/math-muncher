/** Analytic values for the landing experiment. View scaling never changes these values. */
export function surfaceSample(x:number,y:number,a:number,b:number,c:number){
 return {value:a*Math.sin(b*x)*Math.cos(c*y),dx:a*b*Math.cos(b*x)*Math.cos(c*y),dy:-a*c*Math.sin(b*x)*Math.sin(c*y)};
}

/** Transfer the mathematical parameters; display scale is deliberately excluded. */
export function surfaceExpression({a,b,c}:{a:number;b:number;c:number}){
 return `z = ${a===1?'':`${a}*`}sin(${b===1?'':`${b}*`}x)*cos(${c===1?'':`${c}*`}y)`;
}
