import { render } from "@novadeck/test-kit/render"
import { createElement } from "react"
import { afterEach } from "vitest"

import { describe, expect, it } from "../test"
import type { InboxBadge } from "./inbox-badge"
import { railTooltip, SidebarRail } from "./SidebarRail"

const unmounts: (() => void)[] = []
afterEach(() => unmounts.splice(0).forEach((unmount) => unmount()))

const waiting: InboxBadge = { count: 1, label: "Inbox, 1 waiting" }

const rail = (badge: InboxBadge | undefined, bellRings: number, sessionsAsk?: string) =>
  createElement(SidebarRail, {
    sidebarVisible: false,
    sidebarPanel: "terminals",
    zen: false,
    badge,
    bellRings,
    sessionsAsk,
    toggleRail: () => {},
  })

describe("the rail's Inbox dot", () => {
  it("rings for a new item, and not again when the Inbox empties and the dot comes back", () => {
    const { container, rerender, unmount } = render(rail(undefined, 0))
    unmounts.push(unmount)
    const dot = () => container.querySelector("#inbox-toggle .bell-dot")
    const ring = () => container.querySelector("#inbox-toggle .bell-dot-ring")
    expect(dot()).toBeNull()
    rerender(rail(waiting, 0))
    expect(dot()).not.toBeNull()
    expect(ring()).toBeNull()
    rerender(rail(waiting, 1))
    expect(ring()).not.toBeNull()
    rerender(rail(undefined, 1))
    expect(dot()).toBeNull()
    rerender(rail(waiting, 1))
    expect(dot()).not.toBeNull()
    expect(ring()).toBeNull()
  })
})

describe("the rail's dot for other sessions", () => {
  it("shows on Terminals while another session asks, in its description, and never rings", () => {
    const { container, rerender, unmount } = render(rail(undefined, 0))
    unmounts.push(unmount)
    expect(container.querySelector("#sessions-toggle")).toBeNull()
    const toggle = () => container.querySelector("#terminals-toggle")!
    expect(toggle().querySelector(".bell-dot")).toBeNull()
    expect(toggle().getAttribute("aria-label")).toBe("Terminals")
    rerender(rail(undefined, 0, "1 needs you"))
    expect(toggle().querySelector(".bell-dot")).not.toBeNull()
    expect(toggle().getAttribute("aria-label")).toBe("Terminals")
    expect(toggle().getAttribute("aria-description")).toBe("1 needs you")
    rerender(rail(undefined, 0, "3 need you · 1 question"))
    expect(toggle().getAttribute("aria-description")).toBe("3 need you · 1 question")
    rerender(rail(undefined, 5, "1 needs you"))
    expect(toggle().querySelector(".bell-dot-ring")).toBeNull()
  })
})

describe("the rail's Files dot", () => {
  const filesRail = (open: boolean, filesNews?: string) =>
    createElement(SidebarRail, {
      sidebarVisible: open,
      sidebarPanel: open ? "files" : "terminals",
      zen: false,
      badge: undefined,
      bellRings: 0,
      hasFiles: true,
      filesNews,
      toggleRail: () => {},
    })

  it("shows while a repository has news and the Files panel isn't showing, and says what", () => {
    const { container, rerender, unmount } = render(filesRail(false))
    unmounts.push(unmount)
    const toggle = () => container.querySelector("#files-toggle")!
    expect(toggle().querySelector(".bell-dot")).toBeNull()
    rerender(filesRail(false, "main moved"))
    expect(toggle().querySelector(".bell-dot")).not.toBeNull()
    expect(toggle().getAttribute("aria-label")).toBe("Files")
    expect(toggle().getAttribute("aria-description")).toBe("main moved")
    rerender(filesRail(true, "main moved"))
    expect(toggle().querySelector(".bell-dot")).toBeNull()
  })

  it("doesn't show while the Files panel's window is in sight, on the stage or of its own", () => {
    const away = (inSight: boolean, own: boolean) =>
      createElement(SidebarRail, {
        sidebarVisible: false,
        sidebarPanel: "terminals",
        zen: false,
        badge: undefined,
        bellRings: 0,
        hasFiles: true,
        filesNews: "main moved",
        detached: ["files"],
        ...(own ? { ownWindows: ["files" as const] } : {}),
        filesInWindow: inSight,
        toggleRail: () => {},
      })
    const { container, rerender, unmount } = render(away(true, false))
    unmounts.push(unmount)
    const toggle = () => container.querySelector("#files-toggle")!
    expect(toggle().querySelector(".bell-dot")).toBeNull()
    rerender(away(true, true))
    expect(toggle().querySelector(".bell-dot")).toBeNull()
    // Its window panned or scrolled out of sight, the dot says the news again.
    rerender(away(false, false))
    expect(toggle().querySelector(".bell-dot")).not.toBeNull()
    expect(toggle().getAttribute("aria-description")).toContain("main moved")
  })
})

describe("the rail's tooltips", () => {
  it("say where a click on the open panel's toggle takes the sidebar, and each panel's key", () => {
    const keys = (letter: string) =>
      (navigator.platform.includes("Mac")
        ? ["⌘", "Shift", letter]
        : ["Ctrl", "Shift", letter]
      ).join("\u00a0")
    expect(railTooltip({ panel: "terminals", open: false, back: "inbox" })).toBe(
      `Terminals · ${keys("E")}`,
    )
    expect(railTooltip({ panel: "terminals", open: true, back: "inbox" })).toBe(
      `Terminals · back to Inbox · ${keys("E")}`,
    )
    // While the sessions show, the Sessions key does what the click does.
    expect(railTooltip({ panel: "terminals", view: "sessions", open: true, back: "inbox" })).toBe(
      `Terminals · back to Inbox · ${keys("S")}`,
    )
    expect(railTooltip({ panel: "terminals", view: "sessions", open: false, back: null })).toBe(
      `Terminals · ${keys("E")}`,
    )
    expect(railTooltip({ panel: "inbox", open: true, back: "sessions" })).toBe(
      `Inbox · back to Sessions · ${keys("B")}`,
    )
    expect(railTooltip({ panel: "inbox", detail: "2 waiting", open: true, back: "inbox" })).toBe(
      `Inbox · 2 waiting · hide sidebar · ${keys("B")}`,
    )
    expect(railTooltip({ panel: "history", open: true, back: null })).toBe(
      `History · hide sidebar · ${keys("H")}`,
    )
    expect(railTooltip({ panel: "worktrees", open: false, back: null })).toBe(
      `Worktrees · ${keys("G")}`,
    )
    expect(railTooltip({ panel: "files", open: false, back: null })).toBe(`Files · ${keys("F")}`)
    expect(railTooltip({ panel: "notes", open: false, back: null })).toBe(`Notes · ${keys("L")}`)
    expect(railTooltip({ panel: "todo", detail: "3 to do", open: false, back: null })).toBe(
      `Todo · 3 to do · ${keys("D")}`,
    )
  })
})

describe("a panel in a window", () => {
  const notesRail = (detached: readonly ("notes" | "todo")[]) =>
    createElement(SidebarRail, {
      sidebarVisible: true,
      sidebarPanel: "notes",
      zen: false,
      badge: undefined,
      bellRings: 0,
      hasNotes: true,
      detached,
      toggleRail: () => {},
    })

  it("keeps its toggle in place, marked, and never shows as the sidebar's open panel", () => {
    const { container, rerender, unmount } = render(notesRail([]))
    unmounts.push(unmount)
    const toggle = () => container.querySelector("#notes-toggle")!
    const order = () => [...container.querySelectorAll("[id$='-toggle']")].map((each) => each.id)
    const before = order()
    expect(toggle().getAttribute("aria-checked")).toBe("true")
    expect(toggle().hasAttribute("data-detached")).toBe(false)
    rerender(notesRail(["notes"]))
    expect(order()).toEqual(before)
    expect(toggle().getAttribute("data-detached")).toBe("true")
    expect(toggle().querySelector(".rail-detached-mark")).not.toBeNull()
    expect(toggle().getAttribute("aria-checked")).toBe("false")
    expect(toggle().getAttribute("aria-description")).toBe("In a window")
  })

  it("says in its tooltip that a click goes to its window", () => {
    const keys = (
      navigator.platform.includes("Mac") ? ["⌘", "Shift", "L"] : ["Ctrl", "Shift", "L"]
    ).join("\u00a0")
    expect(railTooltip({ panel: "notes", open: false, back: null, away: "stage" })).toBe(
      `Notes · in a window: go to it · ${keys}`,
    )
    expect(railTooltip({ panel: "notes", open: false, back: null, away: "window" })).toBe(
      `Notes · in its own window: go to it · ${keys}`,
    )
  })

  it("says so where its window is its own", () => {
    const { container, unmount } = render(
      createElement(SidebarRail, {
        sidebarVisible: true,
        sidebarPanel: "terminals",
        zen: false,
        badge: undefined,
        bellRings: 0,
        hasNotes: true,
        detached: ["notes", "todo"],
        ownWindows: ["notes"],
        toggleRail: () => {},
      }),
    )
    unmounts.push(unmount)
    const toggle = (panel: string) => container.querySelector(`#${panel}-toggle`)!
    expect(toggle("notes").getAttribute("data-detached")).toBe("true")
    expect(toggle("notes").getAttribute("aria-description")).toBe("In its own window")
    expect(toggle("todo").getAttribute("aria-description")).toBe("In a window")
  })
})

describe("the rail's History dot", () => {
  const historyRail = (historyDrops: number, open = false, inWindow = false) =>
    createElement(SidebarRail, {
      sidebarVisible: open,
      sidebarPanel: open ? "history" : "terminals",
      zen: false,
      badge: undefined,
      bellRings: 0,
      hasHistory: true,
      historyDrops,
      lastDrop: "Tests closed just now",
      ...(inWindow ? { detached: ["history" as const], historyInWindow: true } : {}),
      toggleRail: () => {},
    })

  it("flares for a landing, but not while History shows, nor afterwards for that one", () => {
    const { container, rerender, unmount } = render(historyRail(0))
    unmounts.push(unmount)
    const dot = () => container.querySelector("#history-toggle .flare-dot")
    expect(dot()).toBeNull()
    rerender(historyRail(1))
    expect(dot()).not.toBeNull()
    rerender(historyRail(2, true))
    expect(dot()).toBeNull()
    rerender(historyRail(2))
    expect(dot()).toBeNull()
  })

  it("doesn't flare for a landing History's window shows on the stage", () => {
    const { container, rerender, unmount } = render(historyRail(0, false, true))
    unmounts.push(unmount)
    const dot = () => container.querySelector("#history-toggle .flare-dot")
    rerender(historyRail(1, false, true))
    expect(dot()).toBeNull()
    rerender(historyRail(1))
    expect(dot()).toBeNull()
    rerender(historyRail(2))
    expect(dot()).not.toBeNull()
  })
})

describe("the rail's Worktrees dot", () => {
  const worktreesRail = (count: number, open = false, mobile = false, projectId = "p") =>
    createElement(SidebarRail, {
      mobile,
      sidebarVisible: open,
      sidebarPanel: open ? "worktrees" : "terminals",
      zen: false,
      badge: undefined,
      bellRings: 0,
      hasWorktrees: true,
      hasHistory: true,
      worksMade: { count, projectId },
      toggleRail: () => {},
    })

  it("flares for each worktree made, but not for the count at mount, nor while Worktrees shows", () => {
    const { container, rerender, unmount } = render(worktreesRail(4))
    unmounts.push(unmount)
    const dot = () => container.querySelector("#worktrees-toggle .flare-dot")
    expect(dot()).toBeNull()
    rerender(worktreesRail(5))
    expect(dot()).not.toBeNull()
    expect(dot()?.querySelector(".bell-dot-ring")).not.toBeNull()
    // History's toggle has none of it.
    expect(container.querySelector("#history-toggle .flare-dot")).toBeNull()
    rerender(worktreesRail(6, true))
    expect(dot()).toBeNull()
    rerender(worktreesRail(6))
    expect(dot()).toBeNull()
  })

  it("flares for nothing at a switch to a project that made worktrees, then for its next", () => {
    const { container, rerender, unmount } = render(worktreesRail(1))
    unmounts.push(unmount)
    const dot = () => container.querySelector("#worktrees-toggle .flare-dot")
    rerender(worktreesRail(4, false, false, "q"))
    expect(dot()).toBeNull()
    rerender(worktreesRail(1))
    expect(dot()).toBeNull()
    rerender(worktreesRail(2))
    expect(dot()).not.toBeNull()
  })

  it("flares afresh for a worktree made while another plays, on the phone's rail too", () => {
    const { container, rerender, unmount } = render(worktreesRail(0, false, true))
    unmounts.push(unmount)
    const dot = () => container.querySelector("#mobile-worktrees-toggle .flare-dot")
    rerender(worktreesRail(1, false, true))
    const first = dot()
    expect(first).not.toBeNull()
    rerender(worktreesRail(2, false, true))
    expect(dot()).not.toBe(first)
  })
})

describe("the rail's Notes and Todo toggles", () => {
  const notesRail = (hasNotes: boolean) =>
    createElement(SidebarRail, {
      sidebarVisible: false,
      sidebarPanel: "terminals",
      zen: false,
      badge: undefined,
      bellRings: 0,
      hasNotes,
      todosLeft: 3,
      toggleRail: () => {},
    })

  it("show only where the backend keeps the person's notes, Todo after Notes, with no dot", () => {
    const { container, rerender, unmount } = render(notesRail(false))
    unmounts.push(unmount)
    expect(container.querySelector("#notes-toggle")).toBeNull()
    expect(container.querySelector("#todo-toggle")).toBeNull()
    rerender(notesRail(true))
    const labels = [...container.querySelectorAll("[id$='-toggle']")].map((toggle) =>
      toggle.getAttribute("aria-label"),
    )
    expect(labels.slice(labels.indexOf("Notes"), labels.indexOf("Notes") + 2)).toEqual([
      "Notes",
      "Todo",
    ])
    for (const id of ["#notes-toggle", "#todo-toggle"])
      expect(container.querySelector(id)?.querySelector("[class*='dot']")).toBeNull()
  })
})

describe("the rail's Worktrees toggle", () => {
  const worktreesRail = (hasWorktrees: boolean) =>
    createElement(SidebarRail, {
      sidebarVisible: false,
      sidebarPanel: "terminals",
      zen: false,
      badge: undefined,
      bellRings: 0,
      hasWorktrees,
      toggleRail: () => {},
    })

  it("shows only where the backend reports the terminals' work", () => {
    const { container, rerender, unmount } = render(worktreesRail(false))
    unmounts.push(unmount)
    expect(container.querySelector("#worktrees-toggle")).toBeNull()
    rerender(worktreesRail(true))
    expect(container.querySelector("#worktrees-toggle")).not.toBeNull()
  })
})
