import type { Pack } from '@redress/rules/packs'
import { routesOf } from '../complaint.ts'
import type { Desk } from '../desk.ts'
import { nextStep } from '../next-step.ts'

const urgency = ['due', 'open', 'ask', 'start', 'wait', 'filed', 'late', 'none', 'done']

interface Props {
  desk: Desk
  packs: Pack[]
  today: string
}

export function CaseList({ desk, packs, today }: Props) {
  const cases = desk.cases
    .map((file) => ({
      ...file,
      step: nextStep(file.doc, routesOf(file.doc, today, packs), today),
    }))
    .sort((a, b) => urgency.indexOf(a.step.tone) - urgency.indexOf(b.step.tone))
  return (
    <>
      <div className="heading">
        <h1>Your cases</h1>
        {desk.canAdd && (
          <a className="button" href="#new">
            Add a case
          </a>
        )}
      </div>
      {!desk.canAdd && (
        <p className="notice">
          This device can't add cases, because it was removed from yours. To use it again, erase it
          under Devices and start over.
        </p>
      )}
      {cases.length === 0 && (
        <p className="lede">
          Nothing here yet. Add the complaint you're dealing with now, even if you only have a date
          and a company name.
        </p>
      )}
      <ul className="case-list">
        {cases.map(({ id, doc, step, removed, role }) => (
          <li key={id} data-tone={step.tone}>
            <a href={`#${id}`}>
              <span>
                <b>{doc.title}</b>
                <small>
                  {doc.company}
                  {removed && '. You no longer have access'}
                  {role === 'helper' && '. Shared with you'}
                </small>
              </span>
              <span className="case-step">{step.headline}</span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}
