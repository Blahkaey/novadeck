import { describe, expect, it } from "../../test"
import { readOnce } from "./picture-reads"

const bytes = (value: number) => new Uint8Array([value])

// A reader that counts what it is asked, each reading ending when the test says.
const counted = () => {
  const asked: string[] = []
  const pending: {
    resolve: (value: Uint8Array<ArrayBuffer> | undefined) => void
    reject: (why: Error) => void
  }[] = []
  const read = (name: string) => {
    asked.push(name)
    return new Promise<Uint8Array<ArrayBuffer> | undefined>((resolve, reject) =>
      pending.push({ resolve, reject }),
    )
  }
  return { asked, pending, read }
}

describe("a picture read once", () => {
  it("is read once however often it is asked for, a name asked anew read then", async () => {
    const source = counted()
    const read = readOnce(source.read)
    const first = read("a.png", new AbortController().signal)
    source.pending[0]!.resolve(bytes(1))
    await expect(first).resolves.toEqual(bytes(1))
    await expect(read("a.png", new AbortController().signal)).resolves.toEqual(bytes(1))
    void read("b.png", new AbortController().signal)
    expect(source.asked).toEqual(["a.png", "b.png"])
  })

  it("is read again where it was stopped before it ended", async () => {
    const source = counted()
    const read = readOnce(source.read)
    const stop = new AbortController()
    void read("a.png", stop.signal)
    stop.abort()
    source.pending[0]!.resolve(undefined)
    void read("a.png", new AbortController().signal)
    expect(source.asked).toEqual(["a.png", "a.png"])
  })

  it("keeps a reading that ended though what asked for it stops later", async () => {
    const source = counted()
    const read = readOnce(source.read)
    const stop = new AbortController()
    const first = read("a.png", stop.signal)
    source.pending[0]!.resolve(bytes(1))
    await first
    stop.abort()
    await expect(read("a.png", new AbortController().signal)).resolves.toEqual(bytes(1))
    expect(source.asked).toEqual(["a.png"])
  })

  it("is read again where it failed", async () => {
    const source = counted()
    const read = readOnce(source.read)
    const first = read("a.png", new AbortController().signal)
    source.pending[0]!.reject(new Error("gone"))
    await expect(first).rejects.toThrow("gone")
    void read("a.png", new AbortController().signal)
    expect(source.asked).toEqual(["a.png", "a.png"])
  })
})
