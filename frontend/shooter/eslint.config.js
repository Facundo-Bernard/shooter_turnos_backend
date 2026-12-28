import react from 'eslint-plugin-react';
export default [{
  files: ['src/**/*.{js,jsx}'],
  languageOptions: {ecmaVersion: 'latest', sourceType: 'module', parserOptions: {ecmaFeatures: {jsx: true}}, globals: {window: 'readonly', document: 'readonly', CustomEvent: 'readonly', Event: 'readonly', Blob: 'readonly', Option: 'readonly', localStorage: 'readonly', sessionStorage: 'readonly', fetch: 'readonly', URL:'readonly', AbortController:'readonly', URLSearchParams:'readonly', HTMLElement:'readonly', setTimeout:'readonly', clearTimeout:'readonly'}},
  plugins: {react},
  settings: {react: {version: '19.0'}},
  rules: {'no-unused-vars': ['error', {argsIgnorePattern: '^_'}], 'no-undef': 'error', 'react/jsx-uses-react': 'error', 'react/jsx-uses-vars': 'error', 'react/jsx-key': 'error'},
}];
