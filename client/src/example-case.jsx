import { useState } from 'react'
import { displayDate } from './case-labels.js'
import { examples, exampleStep } from './examples.js'
import { instruction } from './ladder.js'
import { Ladder } from './ladder.jsx'

export function ExampleCase() {
  const [sector, setSector] = useState('Banking')
  const [index, setIndex] = useState(0)
  const { title, frames } = examples[sector]
  const { today, step } = exampleStep(sector, index)
  const { headline, detail } = instruction(step)
  return (
    <section className="climb" id="example-case" aria-labelledby="climb-title">
      <div className="shell">
        <h2 id="climb-title">Watch a case climb.</h2>
        <p className="lede">
          Two sample complaints, one contact at a time. Pick a day to see what Redress would tell
          you on it.
        </p>
        <fieldset className="toggle">
          <legend className="visually-hidden">Sample complaint</legend>
          {Object.keys(examples).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === sector}
              onClick={() => {
                setSector(key)
                setIndex(0)
              }}
            >
              {key}
            </button>
          ))}
        </fieldset>
        <div className="climb-body">
          <ol className="days">
            {frames.map((f, i) => (
              <li key={f.today}>
                <button type="button" aria-pressed={index === i} onClick={() => setIndex(i)}>
                  <time dateTime={f.today}>{displayDate(f.today)}</time>
                  <b>{f.event}</b>
                  <span>{f.note}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="climb-view">
            <p className="sample-title">Sample: {title}</p>
            <div className="climb-next" aria-live="polite">
              <div key={sector + index}>
                <p className="instruction">{headline}</p>
                {detail && <p>{detail}</p>}
              </div>
            </div>
            <Ladder step={step} today={today} />
          </div>
        </div>
      </div>
    </section>
  )
}
