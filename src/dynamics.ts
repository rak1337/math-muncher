export type System = "spring" | "pendulum" | "orbit";
export type Settings = { damping: number; drive: number; frequency: number; initial: number };
export type Sample = { t: number; state: number[]; energy: number };
export function rk4(y: number[], t: number, h: number, f: (t:number,y:number[])=>number[]) {
  const a=f(t,y), b=f(t+h/2,y.map((v,i)=>v+h*a[i]/2)), c=f(t+h/2,y.map((v,i)=>v+h*b[i]/2)), d=f(t+h,y.map((v,i)=>v+h*c[i]));
  return y.map((v,i)=>v+h*(a[i]+2*b[i]+2*c[i]+d[i])/6);
}
export function simulate(system:System, p:Settings): { samples:Sample[]; stopped:boolean } {
  if (![p.damping,p.drive,p.frequency,p.initial].every(Number.isFinite) || p.damping<0 || p.damping>2 || p.drive<0 || p.drive>3 || p.frequency<.1 || p.frequency>3 || p.initial<.2 || p.initial>2.8)
    throw Error("Simulation parameters are outside the supported range.");
  let y=system==="orbit"?[1,0,0,p.initial]:[p.initial,0];
  const energy=(s:number[])=>system==="orbit"?(s[2]**2+s[3]**2)/2-1/Math.hypot(s[0],s[1]):system==="pendulum"?s[1]**2/2+9.81*(1-Math.cos(s[0])):(s[1]**2+4*s[0]**2)/2;
  const f=(t:number,s:number[])=>{
    if(system==="orbit"){const r=Math.hypot(s[0],s[1]);return [s[2],s[3],-s[0]/r**3,-s[1]/r**3];}
    return [s[1],-(system==="spring"?4*s[0]:9.81*Math.sin(s[0]))-p.damping*s[1]+p.drive*Math.cos(p.frequency*t)];
  };
  const samples:Sample[]=[{t:0,state:[...y],energy:energy(y)}], h=1/240;
  let stopped=false;
  for(let i=1;i<=4800;i++){
    y=rk4(y,(i-1)*h,h,f);
    if(y.some(v=>!Number.isFinite(v)||Math.abs(v)>1e4)||(system==="orbit"&&Math.hypot(y[0],y[1])<.12)){stopped=true;break;}
    if(i%4===0)samples.push({t:i*h,state:[...y],energy:energy(y)});
  }
  return {samples,stopped};
}
