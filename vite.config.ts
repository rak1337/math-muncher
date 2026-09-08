import {defineConfig} from 'vite';
const proxy={'/api':{target:'http://127.0.0.1:5178',changeOrigin:false}};
export default defineConfig({
  server:{host:'127.0.0.1',port:5177,strictPort:true,proxy},
  preview:{host:'127.0.0.1',port:5177,strictPort:true,proxy},
  build:{rollupOptions:{output:{manualChunks:{
    math:['mathjs'],react:['react','react-dom'],typesetting:['katex'],
  }}}},
});
