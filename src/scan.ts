// Preserve raw OCR separately: normalization only translates unambiguous notation.
export function normalizeScan(raw:string){
 const superscripts:Record<string,string>={'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁻':'-','⁺':'+'};
 return raw.trim().replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g,s=>`^(${[...s].map(c=>superscripts[c]).join('')})`).replace(/[−–—]/g,'-').replace(/[×·⋅]/g,'*').replace(/÷/g,'/').replace(/π/g,'pi').replace(/[“”]/g,'"').replace(/\s+/g,' ').trim();
}
export const scanLines=(text:string)=>text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
