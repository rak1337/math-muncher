export function integer(raw:string):bigint{
 const source=raw.trim();
 if(!/^[+-]?\d{1,120}$/.test(source))throw Error('Enter a signed decimal integer of at most 120 digits, without commas or exponents.');
 return BigInt(source);
}
const abs=(n:bigint)=>n<0n?-n:n;
export const mod=(a:bigint,m:bigint)=>{if(m<2n)throw Error('The modulus must be at least 2.');return ((a%m)+m)%m;};
export function extendedGcd(a:bigint,b:bigint){
 let r0=abs(a),r1=abs(b),x0=1n,x1=0n,y0=0n,y1=1n;
 const steps:{dividend:bigint;divisor:bigint;quotient:bigint;remainder:bigint}[]=[];
 while(r1!==0n){const quotient=r0/r1,remainder=r0%r1;steps.push({dividend:r0,divisor:r1,quotient,remainder});[r0,r1]=[r1,remainder];[x0,x1]=[x1,x0-quotient*x1];[y0,y1]=[y1,y0-quotient*y1];}
 return {gcd:r0,x:a<0n?-x0:x0,y:b<0n?-y0:y0,steps};
}
export function inverse(a:bigint,m:bigint){
 mod(a,m);const certificate=extendedGcd(a,m);
 return {...certificate,value:certificate.gcd===1n?mod(certificate.x,m):null};
}
export function modularPower(a:bigint,e:bigint,m:bigint){
 if(e<0n)throw Error('Use a nonnegative exponent. For negative powers, first compute a modular inverse.');
 let base=mod(a,m),remaining=e,value=1n;
 const steps:{exponent:bigint;base:bigint;used:boolean;value:bigint}[]=[];
 while(remaining>0n){const used=remaining%2n===1n;if(used)value=value*base%m;steps.push({exponent:remaining,base,used,value});base=base*base%m;remaining/=2n;}
 return {value,steps};
}
/** Merge two congruences, including moduli with shared factors. */
export function chineseRemainder(a:bigint,m:bigint,b:bigint,n:bigint){
 const left=mod(a,m),right=mod(b,n),{gcd,x}=extendedGcd(m,n),difference=right-left;
 if(difference%gcd!==0n)return {compatible:false as const,gcd,difference};
 const reduced=n/gcd;
 const k=reduced===1n?0n:mod(difference/gcd*x,reduced);
 const period=m*reduced,residue=mod(left+m*k,period);
 return {compatible:true as const,gcd,difference,residue,period,k,left,right};
}
