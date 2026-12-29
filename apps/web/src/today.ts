import { useSyncExternalStore } from 'react'

const never = () => () => {}

// null in the built page, which can't know the day it will be opened
export const useToday = () =>
  useSyncExternalStore(
    never,
    () => Temporal.Now.plainDateISO().toString(),
    () => null,
  )
