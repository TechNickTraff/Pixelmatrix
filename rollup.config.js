import terser from '@rollup/plugin-terser';

export default {
  input: 'web/main.mjs',
  output: {
    file: 'sd/main.mjs',
    format: 'iife',
  },
  plugins: [terser()],
};
