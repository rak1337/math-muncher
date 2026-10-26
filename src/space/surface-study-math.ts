/** Analytic values for the landing experiment. View scaling never changes these values. */
export function surfaceSample(x:number,y:number,a:number,b:number,c:number){
 return {value:a*Math.sin(b*x)*Math.cos(c*y),dx:a*b*Math.cos(b*x)*Math.cos(c*y),dy:-a*c*Math.sin(b*x)*Math.sin(c*y)};
}
