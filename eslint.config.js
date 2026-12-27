import antfu from '@antfu/eslint-config'
import tailwind from 'eslint-plugin-better-tailwindcss'

export default antfu({
  ignores: ['.claude/**'],
  formatters: true,
  typescript: true,
  vue: true,
  settings: {
    'better-tailwindcss': {
      entryPoint: 'src/assets/tailwind.css',
    },
  },
  rules: {
    'vue/first-attribute-linebreak': 'off',
  },
}, {
  ...tailwind.configs['recommended-error'],
  rules: {
    ...tailwind.configs['recommended-error'].rules,
    'better-tailwindcss/no-unknown-classes': 'off',
    // repo enforces LF via .gitattributes (eol=lf), so this is safe on Windows and Linux alike
    'better-tailwindcss/enforce-consistent-line-wrapping': [
      'error',
      { lineBreakStyle: 'unix' },
    ],
  },
}, {
  // The engine is a module with one entrance, so that its files can move without the app noticing.
  files: ['**/*.{ts,vue}'],
  ignores: ['src/engine/**'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: String.raw`^@/engine/|^(\.\.?/)+(.*/)?engine(/|$)`,
            message: 'Import the game engine from \'@/engine\' only, never from a file inside it. Export what is missing from src/engine/index.ts.',
          },
        ],
      },
    ],
  },
}, {
  files: ['src/engine/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: '^@/engine(/|$)',
            message: 'Files of the engine import each other by relative path, never through \'@/engine\' (that would be a circular import).',
          },
        ],
      },
    ],
  },
})
