# Case files

A case that several devices can edit offline, and that the server stores without being able to read it.

```ts
import { CaseFile } from '@redress/casefile'
import { newDevice, newRecoveryCode, deviceFromCode } from '@redress/casefile/device'
import { connect } from '@redress/casefile/http'

const phone = await newDevice()
const recovery = (await deviceFromCode(await newRecoveryCode())).card
const file = await CaseFile.create<{ company: string }>(phone, recovery)
await file.edit((doc) => {
  doc.company = 'Skylark Air'
})
await file.sync(connect('https://redress.example', phone))
```

## How it works

A case has two logs, and every item in them is signed by the device that wrote it.

The first log says who has access. Each entry names the one before it by its hash, so entries can't be dropped or reordered. The id of the case is the hash of the first entry. Every change of access also starts a new content key, sealed once for each device that still belongs to the case (HPKE with X25519).

The second log has the edits. Each edit is an Automerge change, encrypted with AES-256-GCM under the content key of its time. Automerge merges edits made on two offline devices, so both are kept.

The case is worked out from the two logs alone. Two devices with the same logs always show the same case, whatever order things arrived in.

A device's id is a hash of its public keys. To link a device you type the id from its own screen, so the server can't swap in keys of its own. The recovery code is a device too, one that exists only on paper.

## What the server can and can't do

It can see how many edits a case has, how big they are and when they came, and the ids and roles of the devices in it. It can't read an edit, write one, or add a device.

These limits are known:

- It can hold back the newest edits. The other devices only notice when a later edit builds on one of them.
- Restoring the server from an old backup isn't handled. Devices that are ahead of it would need to send the missing part again.
- A removed device keeps what it already had. It gets nothing written after that.
- A helper with a changed app can send two edits under the same number. Only one is kept, and an edit that built on the other one is lost.
- Every write checks the whole access log again. That's fine for the tens of entries a case has, and it would be slow for thousands.
- The design hasn't been reviewed by anyone outside the project. It needs that before real people rely on it.

## Tests

`npm test -w @redress/casefile` runs the unit tests and a simulator. In each simulated run, several devices edit, go offline, crash, join and leave in a random order. The network loses messages, and in a third of the runs the server also cuts, reorders and changes what it hands out. At the end every device that belongs to the case has to show the same thing, with no saved edit lost. A failing run prints its seed, and the seed replays it exactly.
