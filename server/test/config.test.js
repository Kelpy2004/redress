import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config.js'

describe('loadConfig', () => {
  const settings = { MONGODB_URI: 'mongodb://127.0.0.1:27017/redress', JWT_SECRET: 'x'.repeat(32) }

  it('rejects missing or short session signing secrets', () => {
    for (const value of [undefined, 'short']) {
      expect(() => loadConfig({ ...settings, JWT_SECRET: value })).toThrow(/JWT_SECRET/)
    }
  })
  it('refuses to start without MONGODB_URI and names the missing setting', () => {
    expect(() => loadConfig({})).toThrow(/MONGODB_URI/)
  })

  it('fills in defaults and turns PORT into a number', () => {
    const config = loadConfig({ ...settings, PORT: '6000' })

    expect(config).toEqual({
      NODE_ENV: 'development',
      PORT: 6000,
      ...settings,
    })
  })

  it('rejects a PORT that is not a number', () => {
    expect(() => loadConfig({ MONGODB_URI: 'mongodb://x', PORT: 'abc' })).toThrow(/PORT/)
  })
})
