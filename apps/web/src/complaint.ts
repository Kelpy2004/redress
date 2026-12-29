import { factsFrom, routesFor } from '@redress/rules'
import type { Pack, Sector } from '@redress/rules/packs'

export interface Contact {
  id: string
  // 'company', or the id of a route
  level: string
  type: 'filed' | 'reply' | 'promise' | 'chase'
  date: string
  channel: 'phone' | 'email' | 'letter' | 'form' | 'chat'
  outcome?: 'rejected' | 'partial' | 'accepted'
  final?: boolean
  reference?: string
  note?: string
  // the device that wrote it
  by: string
}

export interface Complaint {
  title: string
  company: string
  country: string
  companyCountry: string
  sector: Sector
  // in the smallest unit of the currency
  amount?: number
  currency: string
  cause?: string
  responseDays?: number
  contacts: Contact[]
  names: Record<string, string>
}

export function routesOf(complaint: Complaint, today: string, packs: Pack[]) {
  const { country, companyCountry, sector, cause, responseDays, contacts } = complaint
  const facts = { country, companyCountry, sector, cause, responseDays }
  return routesFor({ ...facts, ...factsFrom(contacts, today) }, today, packs)
}
