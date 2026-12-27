import antfu, { javascript } from '@antfu/eslint-config'
import tailwind from 'eslint-plugin-better-tailwindcss'

// Setting a rule replaces its options, so the engine's own entry is added to the ones antfu ships.
const [, ...antfuRestrictedProperties] = (await javascript())
  .find(config => config.rules?.['no-restricted-properties'])
  .rules['no-restricted-properties']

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
  // An allowlist rather than a list of bans, so that a dependency nobody thought of is refused too.
  files: ['src/engine/**'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: String.raw`^(?!zod$|\./(?!index$)\w+$)`,
            message: 'A file of the engine may import only \'zod\' and its neighbours (\'./x\', not the index): the rules must not depend on the app, so that they can be ported and run elsewhere.',
          },
        ],
      },
    ],
  },
}, {
  files: ['src/engine/**'],
  rules: {
    'no-restricted-properties': [
      'error',
      ...antfuRestrictedProperties,
      {
        object: 'Math',
        property: 'random',
        message: 'The engine never draws numbers on its own: take a `random: RandomSource` parameter and let the caller pass Math.random. In a spec use seededRandom(seed), so that the result is repeatable.',
      },
    ],
  },
}, {
  // The specs of the engine come in two layers, `api/` and `unit/`, over the helpers next to them.
  files: ['src/engine/__tests__/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: String.raw`^(?!zod$|vitest$|\.\.?/\w+$)`,
            message: 'A test helper of the engine may import only \'vitest\', \'zod\' and files of the engine (\'../x\'): the rules must not depend on the app, so that they can be ported and run elsewhere.',
          },
        ],
      },
    ],
  },
}, {
  files: ['src/engine/__tests__/api/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: String.raw`^(?!zod$|vitest$|\.\./\.\./index$|\.\./\w+$)`,
            message: 'A spec of the public API may import only \'vitest\', \'zod\', the entrance of the engine (\'../../index\') and the helpers (\'../x\'), so that it can run against a port of the engine. A test of an internal function belongs in unit/.',
          },
        ],
      },
    ],
  },
}, {
  files: ['src/engine/__tests__/unit/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: String.raw`^(?!zod$|vitest$|\.\./\.\./(?!index$)\w+$|\.\./\w+$)`,
            message: 'A unit spec of the engine may import only \'vitest\', \'zod\', files of the engine (\'../../x\', not the index) and the helpers (\'../x\'). A test of the public API belongs in api/.',
          },
        ],
      },
    ],
  },
})
