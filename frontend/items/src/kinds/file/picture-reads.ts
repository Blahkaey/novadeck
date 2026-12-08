import type { ReadBeside } from "./previews"

// Reads by `read`, each name once: a name asked again has the reading it had. A Markdown file's
// pictures are read again with each change to its text, so an edited one reads only a picture it
// names anew. A reading stopped before it ends, or one that fails, is forgotten, to be asked again.
export const readOnce = (read: ReadBeside): ReadBeside => {
  const known = new Map<string, ReturnType<ReadBeside>>()
  return (name, signal) => {
    const had = known.get(name)
    if (had) return had
    const reading = read(name, signal)
    known.set(name, reading)
    let settled = false
    const forget = (): void => {
      if (known.get(name) === reading) known.delete(name)
    }
    signal.addEventListener("abort", () => settled || forget(), { once: true })
    reading.then(
      () => {
        settled = true
      },
      () => {
        settled = true
        forget()
      },
    )
    return reading
  }
}
