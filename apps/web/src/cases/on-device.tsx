'use client'

import dynamic from 'next/dynamic'

// the keys and the files are only ever on the device, so there's nothing to render on a server
export const CasesOnDevice = dynamic(() => import('./cases.tsx').then(({ Cases }) => Cases), {
  ssr: false,
  loading: () => <p>Opening your cases</p>,
})
