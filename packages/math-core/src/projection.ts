import { compose, mul, type Matrix } from './linear.js';
import { compileTrack, type ParameterTrack } from './track.js';
export type ProjectionObject = {
  id: string;
  kind: 'projection';
  dimension: number;
  points: number[][];
  edges: [number, number][];
  projection: Matrix;
  rotations: { a: number; b: number; angle: number | ParameterTrack }[];
};
export type ProjectionFrame = {
  id: string; kind: 'projection'; sourceDimension: number; targetDimension: number;
  projection: Matrix; rotation: Matrix;
  points: (number[] | null)[]; edges: [number, number][];
};
export function compileProjection(object: ProjectionObject): (time: number) => ProjectionFrame {
  const n=object.dimension;
  if(!Number.isInteger(n)||n<2||n>12)throw new RangeError('Projection scenes support 2–12 dimensions.');
  if(!Array.isArray(object.points)||object.points.length<1||object.points.length>16384||object.points.some(p=>!Array.isArray(p)||p.length!==n||!p.every(Number.isFinite)))throw new RangeError('Use 1–16384 finite points matching the source dimension.');
  if(!Array.isArray(object.edges)||object.edges.length>65536||object.edges.some(e=>!Array.isArray(e)||e.length!==2||e.some(i=>!Number.isInteger(i)||i<0||i>=object.points.length)))throw new RangeError('Use at most 65536 edges with valid vertex indices.');
  if(!Array.isArray(object.projection)||![2,3].includes(object.projection.length)||object.projection.length>n||object.projection.some(row=>!Array.isArray(row)||row.length!==n||!row.every(Number.isFinite)))throw new RangeError('Use a finite 2×n or 3×n projection matrix.');
  if(!Array.isArray(object.rotations)||object.rotations.length>64)throw new RangeError('Use at most 64 animated rotation planes.');
  const rotations=object.rotations.map(r=>{
    compose(n,[{a:r.a,b:r.b,angle:0}]);
    const sourceAngle=r.angle;
    const angle=typeof sourceAngle==='number'&&Number.isFinite(sourceAngle)?(_time:number)=>sourceAngle:typeof sourceAngle==='object'&&sourceAngle?compileTrack(sourceAngle):null;
    if(!angle)throw new RangeError('Use finite angles or parameter tracks.');
    return {a:r.a,b:r.b,angle};
  });
  const id=object.id,points=object.points.map(p=>[...p]),edges=object.edges.map(e=>[...e] as [number,number]),projection=object.projection.map(row=>[...row]);
  return time=>{
    const rotation=compose(n,rotations.map(r=>({a:r.a,b:r.b,angle:r.angle(time)})));
    const transform=projection.map(row=>Array.from({length:n},(_,j)=>row.reduce((sum,value,k)=>sum+value*rotation[k][j],0)));
    return {id,kind:'projection',sourceDimension:n,targetDimension:projection.length,projection:projection.map(row=>[...row]),rotation,
      points:points.map(p=>{const q=mul(transform,p);return q.every(Number.isFinite)?q:null;}),edges:edges.map(e=>[...e] as [number,number])};
  };
}
