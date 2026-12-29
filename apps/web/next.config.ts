import type { NextConfig } from 'next'

const config: NextConfig = {
  // plain files, so the API can serve them from its own address
  output: 'export',
  trailingSlash: true,
  // `npm run typecheck` covers this
  typescript: { ignoreBuildErrors: true },
}

export default config
