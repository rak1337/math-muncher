export type Matrix = number[][];
export type Rotation = { a: number; b: number; angle: number };
export function identity(n:number):Matrix{if(!Number.isInteger(n)||n<1||n>32)throw new RangeError("Use 1–32 dimensions.");return Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)));}
export function compose(n:number,rotations:Rotation[]):Matrix{
 if(rotations.length>4096)throw new RangeError("Use at most 4096 rotations.");
 const m=identity(n);
 for(const {a,b,angle} of rotations){if(!Number.isInteger(a)||!Number.isInteger(b)||a===b||a<0||b<0||a>=n||b>=n||!Number.isFinite(angle))throw Error("Invalid rotation plane.");
 const c=Math.cos(angle),s=Math.sin(angle);for(let j=0;j<n;j++){const x=m[a][j],y=m[b][j];m[a][j]=c*x-s*y;m[b][j]=s*x+c*y;}}
 return m;
}
export const mul=(m:Matrix,v:number[])=>m.map(row=>row.reduce((s,x,i)=>s+x*v[i],0));
export function orthonormal(rows:Matrix):Matrix{
 if(rows.length<1||rows.length>32||rows[0].length<1||rows[0].length>32||rows.length>rows[0].length||rows.some(row=>row.length!==rows[0].length||!row.every(Number.isFinite)))throw new RangeError("Use a finite rectangular projection with at most 32 axes.");
 const basis:Matrix=[];
 for(const row of rows){const v=[...row];for(const q of basis){const dot=v.reduce((s,x,i)=>s+x*q[i],0);v.forEach((_,i)=>v[i]-=dot*q[i]);}const norm=Math.hypot(...v);if(!Number.isFinite(norm)||norm<1e-10)throw Error("Projection axes must be independent.");basis.push(v.map(x=>x/norm));}
 return basis;
}
