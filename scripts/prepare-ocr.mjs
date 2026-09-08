import {mkdir,copyFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
const require=createRequire(import.meta.url);
const dest=new URL('../public/ocr/',import.meta.url);
await mkdir(dest,{recursive:true});
const pkg=dirname(require.resolve('tesseract.js/package.json'));
const core=dirname(require.resolve('tesseract.js-core/package.json'));
const data=dirname(require.resolve('@tesseract.js-data/eng/package.json'));
await copyFile(join(pkg,'dist/worker.min.js'),new URL('worker.min.js',dest));
for(const file of await readdir(core)){if(file.endsWith('.wasm')||file.endsWith('.wasm.js'))await copyFile(join(core,file),new URL(file,dest));}
await copyFile(join(data,'4.0.0_best_int/eng.traineddata.gz'),new URL('eng.traineddata.gz',dest));
console.log('Local OCR worker, engine and English model prepared.');
