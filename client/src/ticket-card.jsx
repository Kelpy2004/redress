import { motion } from 'motion/react'

// same card on the landing deck, case desk and case list
export function TicketCard({ tone, kind, code, title, sub, rungs, now, next, stub, ...props }) {
  return (
    <motion.article className="ticket" data-tone={tone} {...props}>
      <div className="ticket-main">
        <p className="ticket-kind">
          {kind} {code && <span className="ref">{code}</span>}
        </p>
        <h2>{title}</h2>
        {sub && <p className="ticket-company">{sub}</p>}
        {rungs && (
          <ol className="ticket-rungs">
            {rungs.map((rung, i) => (
              <li key={rung} className={i < now ? 'passed' : i === now ? 'now' : undefined}>
                {rung}
              </li>
            ))}
          </ol>
        )}
        {next && <p className="ticket-next">{next}</p>}
      </div>
      <div className="ticket-stub">
        <strong>{stub.big}</strong>
        <span>{stub.label}</span>
        {stub.date && (
          <small>
            {stub.dateLabel}
            <b>{stub.date}</b>
          </small>
        )}
      </div>
    </motion.article>
  )
}
