import { useMemo } from 'react';
import { parse } from 'mathjs';
import katex from 'katex';

/** Presentation only: the restricted numerical compiler remains authoritative. */
export function EquationLabel({expression}:{expression:string}){
 const html=useMemo(()=>{
  try{
   const match=expression.match(/^([yz])\s*=\s*(.*)$/);
   const tex=(match?`${match[1]} = `:'')+parse(match?match[2]:expression).toTex({parenthesis:'auto',implicit:'hide'});
   return katex.renderToString(tex,{throwOnError:false,trust:false,maxExpand:100,maxSize:10,output:'htmlAndMathml'});
  }catch{return null;}
 },[expression]);
 return html?<span dangerouslySetInnerHTML={{__html:html}}/>:<span>{expression}</span>;
}
