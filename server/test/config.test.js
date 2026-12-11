import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config.js'

describe('loadConfig', () => {
  it('refuses to start without MONGODB_URI and names the missing setting', () => {
    expect(() => loadConfig({})).toThrow(/MONGODB_URI/)
  })

  it('fills in defaults and turns PORT into a number', () => {
    const config = loadConfig({ MONGODB_URI: 'mongodb://127.0.0.1:27017/redress', PORT: '6000' })

    expect(config).toEqual({
      NODE_ENV: 'development',
      PORT: 6000,
      MONGODB_URI: 'mongodb://127.0.0.1:27017/redress',
    })
  })

  it('rejects a PORT that is not a number', () => {
    expect(() => loadConfig({ MONGODB_URI: 'mongodb://x', PORT: 'abc' })).toThrow(/PORT/)
  })
})
