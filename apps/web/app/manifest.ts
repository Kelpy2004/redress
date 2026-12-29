import type { MetadataRoute } from 'next'

export const dynamic = 'force-static'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Redress',
    short_name: 'Redress',
    description: 'Your complaints, their deadlines and the proof, encrypted on your own devices.',
    start_url: '/cases/',
    display: 'standalone',
    background_color: '#f3f5f1',
    theme_color: '#ffffff',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  }
}
