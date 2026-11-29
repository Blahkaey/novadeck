import type { RepoSync } from "@novadeck/core/files"
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, vi } from "vitest"

import { context, describe, expect, it } from "../test"
import { SyncCard } from "./FilesSync"

const repo: RepoSync = {
  path: "",
  name: "storefront",
  branch: "main",
  behind: null,
  ahead: 0,
  landing: {
    from: "a1",
    to: "b2",
    at: Date.now() - 60_000,
    commits: 1,
    merges: [],
    files: [],
    filesTotal: 1,
    dependencies: { file: "pnpm-lock.yaml", command: "pnpm install", dir: "/work" },
    dependenciesLatest: true,
  },
  moved: 1,
  head: "b2",
}

const undo: (() => void)[] = []
afterEach(() => undo.splice(0).forEach((each) => each()))

// A clipboard that records what is written to it.
const clipboard = () => {
  const written: string[] = []
  return {
    written,
    writeText: vi.fn<(text: string) => Promise<void>>(async (text) => void written.push(text)),
  }
}

describe("A repository's card", () => {
  context("in a window of its own, as a panel in its own window draws it", () => {
    it("copies a command to that window's clipboard, not the page's", () => {
      const frame = document.createElement("iframe")
      document.body.append(frame)
      undo.push(() => frame.remove())
      const view = frame.contentWindow!
      const theirs = clipboard()
      Object.defineProperty(view.navigator, "clipboard", { value: theirs, configurable: true })
      const ours = clipboard()
      vi.stubGlobal("navigator", { ...navigator, clipboard: ours })
      undo.push(() => vi.unstubAllGlobals())
      const container = view.document.body.appendChild(view.document.createElement("div"))
      const root = createRoot(container)
      undo.push(() => act(() => root.unmount()))
      const ignore = (): void => {}
      act(() =>
        root.render(
          createElement(SyncCard, {
            kind: "new",
            repo,
            run: undefined,
            onUpdate: ignore,
            dependency: undefined,
            follow: undefined,
            onRunDependency: ignore,
            push: undefined,
            onPush: ignore,
            pull: undefined,
            onPull: ignore,
            onShowTerminal: ignore,
            onClose: ignore,
          }),
        ),
      )

      act(() =>
        view.document
          .querySelector<HTMLButtonElement>('button[aria-label="Copy pnpm install"]')!
          .click(),
      )

      expect(theirs.written).toEqual(["pnpm install"])
      expect(ours.written).toEqual([])
    })
  })
})
