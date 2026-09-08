export const G = 6.67430e-11;
export const C = 299792458;
export const SOLAR_MASS = 1.98847e30;
export const schwarzschildKm = (massSolar:number) => 2*G*massSolar*SOLAR_MASS/(C*C)/1000;
export const clockRate = (radiusInHorizons:number) => radiusInHorizons>1?Math.sqrt(1-1/radiusInHorizons):NaN;
export function oscillator(t:number,amplitude:number,k:number,mass:number){const omega=Math.sqrt(k/mass),x=amplitude*Math.cos(omega*t),v=-amplitude*omega*Math.sin(omega*t);return{x,v,omega,period:2*Math.PI/omega,kinetic:mass*v*v/2,potential:k*x*x/2,total:k*amplitude*amplitude/2};}
export function projectile(t:number,speed:number,angleDeg:number,g:number){const angle=angleDeg*Math.PI/180,vx=speed*Math.cos(angle),vy0=speed*Math.sin(angle),flight=2*vy0/g;return{x:vx*t,y:vy0*t-g*t*t/2,vx,vy:vy0-g*t,flight,range:vx*flight,peak:vy0*vy0/(2*g)};}
