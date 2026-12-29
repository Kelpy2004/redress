import { packs } from '@redress/rules/packs'
import { Finder } from '../src/finder.tsx'
import { GuideList } from '../src/guide-list.tsx'

export default function Home() {
  return (
    <div className="shell home">
      <h1 className="visually-hidden">Find out where your complaint can go next</h1>
      <Finder packs={packs} />
      <section className="promises">
        <div>
          <h2>The dates come from the rule</h2>
          <p>
            Each route links to the official page it's based on. A solver checked the rules for
            every date up to 2060. One can run out while you wait for the company, and its guide
            warns you.
          </p>
        </div>
        <div>
          <h2>Your case stays yours</h2>
          <p>
            A case you keep is encrypted on your device. The server passes it to your other devices
            and can't open it. It works without a connection too.
          </p>
        </div>
      </section>
      <section>
        <h2 className="section-title">Guides by country</h2>
        <GuideList packs={packs} />
      </section>
    </div>
  )
}
