export type Fraction={n:number;d:number};
export function fraction(n:number,d:number):Fraction{
 if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||Math.abs(n)>10000||Math.abs(d)>10000||d===0)throw Error('Use whole numbers from −10000 to 10000 with a nonzero denominator.');
 const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a;const g=gcd(Math.abs(n),Math.abs(d));
 return {n:n/g*Math.sign(d),d:Math.abs(d)/g};
}
export function fractionOperation(a:Fraction,b:Fraction,op:'add'|'multiply'):Fraction{
 const n=op==='add'?a.n*b.d+b.n*a.d:a.n*b.n,d=a.d*b.d;
 const gcd=(x:number,y:number):number=>y?gcd(y,x%y):x;const g=gcd(Math.abs(n),d);
 return {n:n/g,d:d/g};
}
