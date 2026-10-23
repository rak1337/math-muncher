export type AnimationState = {curve:string;formula:string;time:number;amplitude:number;speed:number;angle:number};
export type AnimationRecord = AnimationState & {format:'axioryn-animation-v1';title:string};
export const ANIMATION_STORAGE_KEY='axioryn.animation.history.v1';
/** Validate data only: importing must never compile or evaluate formulas. */
export function parseAnimationRecord(source:string):AnimationRecord {
 if(new TextEncoder().encode(source).length>8192)throw Error('Animation record exceeds 8 KB.');
 const v=JSON.parse(source);
 if(!v||typeof v!=='object'||Array.isArray(v)||v.format!=='axioryn-animation-v1')throw Error('Expected a One More Dimension animation record.');
 for(const key of ['curve','formula'])if(typeof v[key]!=='string'||!v[key].trim()||v[key].length>220)throw Error('Formulas must contain 1–220 characters.');
 if(typeof v.title!=='string'||v.title.length>120)throw Error('Title must contain at most 120 characters.');
 for(const [key,min,max] of [['time',0,12],['amplitude',0,2],['angle',0,6.28]] as const)if(typeof v[key]!=='number'||!Number.isFinite(v[key])||v[key]<min||v[key]>max)throw Error(`Invalid ${key}.`);
 if(![.25,.5,1,2].includes(v.speed))throw Error('Invalid playback speed.');
 return {format:'axioryn-animation-v1',title:v.title,curve:v.curve,formula:v.formula,time:v.time,amplitude:v.amplitude,speed:v.speed,angle:v.angle};
}
export function parseAnimationHistory(source:string):AnimationRecord[]{
 if(source.length>180000)throw Error('Animation history is too large.');
 const rows=JSON.parse(source);if(!Array.isArray(rows)||rows.length>20)throw Error('Invalid animation history.');
 return rows.map(row=>parseAnimationRecord(JSON.stringify(row)));
}
