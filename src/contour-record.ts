import type {CirclePath} from './contour';
import type {PlotParameters} from './research-plot-math';
export type ContourRecord={title:string;expression:string;parameters:PlotParameters;path:CirclePath;samples:number};
export const CONTOUR_STORAGE_KEY='axioryn.contour.history.v1';
export function validateContourRecord(input:unknown):ContourRecord{
 const r=input as ContourRecord;
 if(!r||typeof r!=='object'||typeof r.title!=='string'||r.title.length>120||typeof r.expression!=='string'||!r.expression.trim()||r.expression.length>220)throw Error('Invalid contour record.');
 if(![64,128,256,512,1024,2048].includes(r.samples))throw Error('Invalid sample count.');
 const p=r.path;
 if(!p||![p.re,p.im,p.radius].every(n=>typeof n==='number'&&Number.isFinite(n))||Math.abs(p.re)>100||Math.abs(p.im)>100||p.radius<.01||p.radius>100||![1,-1].includes(p.direction))throw Error('Invalid circle path.');
 if(!r.parameters||typeof r.parameters!=='object'||Array.isArray(r.parameters))throw Error('Invalid parameters.');
 const parameters:PlotParameters={};
 for(const key of Object.keys(r.parameters)){const v=r.parameters[key];if(!['a','b','c'].includes(key)||typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>5)throw Error('Invalid parameter.');parameters[key]=v;}
 return {title:r.title,expression:r.expression,parameters,path:{re:p.re,im:p.im,radius:p.radius,direction:p.direction},samples:r.samples};
}
export function readContourHistory(source:string):ContourRecord[]{
 if(source.length>100000)throw Error('Contour history too large.');
 const rows=JSON.parse(source);if(!Array.isArray(rows)||rows.length>20)throw Error('Invalid contour history.');
 return rows.map(validateContourRecord);
}
export function exportContourRecord(record:ContourRecord):string {
 return JSON.stringify({format:'axioryn-contour-v1',settings:validateContourRecord(record)},null,2);
}
export function importContourRecord(source:string):ContourRecord {
 if(new TextEncoder().encode(source).length>8192)throw Error('Contour file exceeds 8 KB.');
 const data=JSON.parse(source);
 if(data?.format!=='axioryn-contour-v1')throw Error('Expected a One More Dimension contour file.');
 return validateContourRecord(data.settings);
}
