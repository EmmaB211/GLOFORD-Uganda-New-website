import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({mode,command})=>{
  const env=loadEnv(mode,process.cwd(),'');
  const apiProxyTarget=process.env.API_PROXY_TARGET||env.API_PROXY_TARGET||`http://127.0.0.1:${process.env.PORT||env.PORT||3001}`;
  return {
    plugins: [react()],
    base: command==='build'?'/GLOFORD-Uganda-New-website/':'/',
    build: { outDir: 'dist' },
    server: { proxy: { '/api': apiProxyTarget, '/uploads': apiProxyTarget, '/admin': apiProxyTarget } }
  };
});
