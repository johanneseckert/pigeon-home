import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist', 'node_modules'] },
  js.configs.recommended,
  { files: ['src/**/*.js', 'dev/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['*.config.js', 'tools/**'], languageOptions: { globals: globals.node } },
];
