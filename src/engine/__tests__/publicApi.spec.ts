import { expect, it } from 'vitest'
import * as engine from '../index'

const apiSpecs = Object.values(import.meta.glob<string>('./api/*.spec.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
})).join('\n')

it('every function the engine exports is called in a spec of its public API', () => {
  const functions = Object.entries(engine)
    .filter(([, exported]) => typeof exported === 'function')
    .map(([name]) => name)

  expect(functions).not.toEqual([])
  expect(functions.filter(name => !apiSpecs.includes(`${name}(`))).toEqual([])
})
