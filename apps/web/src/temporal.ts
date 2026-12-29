// Safari and older browsers don't have the date library the rules use
if (!('Temporal' in globalThis)) await import('temporal-polyfill/global')

export {}
