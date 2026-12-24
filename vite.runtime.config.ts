import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * 预览运行时单独构建：输出单文件 IIFE 到 public/runtime.js（离线演示包使用）。
 * 仅包含 interpret + PreviewApp + 组件渲染器，不含编辑器代码。
 */
export default defineConfig({
  plugins: [react()],
  // 构建产物直接写到 public/（作为主应用的静态资源），不再二次拷贝 publicDir
  publicDir: false,
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: 'public',
    emptyOutDir: false,
    cssCodeSplit: false,
    minify: 'esbuild',
    sourcemap: false,
    lib: {
      entry: 'src/runtime/runtime-entry.tsx',
      name: 'LprotoRuntime',
      formats: ['iife'],
      fileName: () => 'runtime.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        extend: false,
      },
    },
  },
});