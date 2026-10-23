/** Validate saved records as data; imported expressions never run automatically. */
const operations = ['simplify','factor','expand','differentiate','integrate','solve','evaluate'];
const object = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, limit: number): value is string => typeof value === 'string' && value.length <= limit;
const strings = (value: unknown) => Array.isArray(value) && value.length <= 100 && value.every(s => text(s, 8000));
export function parseExperiment(source: string) {
 if (source.length > 262144) throw Error('Experiment files must be smaller than 256 KB.');
 let item: unknown; try { item = JSON.parse(source); } catch { throw Error('This file is not valid JSON.'); }
 if (!object(item) || !['forma-experiment-v1','axioryn-experiment-v1'].includes(item.format)) throw Error('Choose an exported One More Dimension, Axioryn or Forma experiment.');
 const r=item.request, s=item.response;
 if (!text(item.id,100) || !text(item.at,100) || !Number.isFinite(Date.parse(item.at)) || !object(r) || !object(s)
  || !text(r.expression,400) || !r.expression.trim() || !operations.includes(r.operation)
  || !['x','y','z','a','b','c','n','s'].includes(r.variable) || !['real','complex'].includes(r.domain)
  || !Number.isInteger(r.precision) || r.precision<15 || r.precision>100
  || !object(s.input) || !text(s.input.plain,64000) || !text(s.input.latex,64000)
  || !object(s.result) || !text(s.result.plain,64000) || !text(s.result.latex,64000)
  || !['symbolic','numerical','unresolved'].includes(s.status) || !text(s.method,8000)
  || !strings(s.assumptions) || !strings(s.warnings) || !object(s.engine)
  || !text(s.engine.name,100) || !text(s.engine.version,100)
  || !Number.isFinite(s.durationMs) || s.durationMs<0) throw Error('This experiment is incomplete or contains unsupported fields.');
 if ((item.title!==undefined&&!text(item.title,120))||(item.notes!==undefined&&!text(item.notes,8000))) throw Error('Experiment titles must be text up to 120 characters and notes up to 8000 characters.');
 return {id:item.id,at:item.at,request:r,response:s,title:item.title??'',notes:item.notes??''};
}
