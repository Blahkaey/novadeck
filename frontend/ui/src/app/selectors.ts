import { descendantsOf, leadChain } from "@novadeck/core/derivations"
import type { ProjectWindows } from "@novadeck/core/desktop/project-windows"
import type { Item } from "@novadeck/core/items"
import { hasPanel, panelTile, tilesOf } from "@novadeck/core/roster"
import { activeProject, activeSession } from "@novadeck/core/state"
import {
  railPanelOf,
  type RailPanel,
  type SidebarPanel,
  type TerminalMetadata,
  type TerminalsView,
  type Tile,
  type ViewMode,
  type WindowedView,
  type Workspace,
  type WorkspaceState,
  type WorkspaceTarget,
} from "@novadeck/core/types"
import type { FoldedTeams } from "@novadeck/toolkit/team-fold"

import { sidebarVisible, type FocusPreview } from "../shell/shell-state"
import type { UiState } from "./ui-store"

// The active session's state; the workspace always has one once seeded.
export const currentState = (workspace: Workspace): WorkspaceState =>
  activeSession(workspace)!.state

// `${projectId}/${workspaceSessionId}`; presentation state is scoped to it.
export const currentContext = (workspace: Workspace): string =>
  `${workspace.activeProjectId}/${activeProject(workspace)!.activeSessionId}`

// What a person sees change on Back/Forward: the session, its view and its selection.
export const currentPresentation = (workspace: Workspace): string => {
  const { view, selected } = currentState(workspace)
  return `${currentContext(workspace)}/${view}/${selected}`
}

// Where commands for the active session are addressed.
export const currentTarget = (workspace: Workspace): WorkspaceTarget => ({
  projectId: workspace.activeProjectId,
  workspaceSessionId: activeProject(workspace)!.activeSessionId,
})

// Where Focus hands a terminal back to: the session's windowed view if enabled,
// otherwise the first enabled view that is not Focus.
export const windowedDestination = (
  windowedView: WindowedView,
  enabledViews: readonly ViewMode[],
): ViewMode | undefined =>
  enabledViews.includes(windowedView) ? windowedView : enabledViews.find((mode) => mode !== "focus")

export const sameTarget = (a: WorkspaceTarget, b: WorkspaceTarget): boolean =>
  a.projectId === b.projectId && a.workspaceSessionId === b.workspaceSessionId

// The state of the session `target` names, while it's there.
export const stateAt = (
  workspace: Workspace,
  target: WorkspaceTarget,
): WorkspaceState | undefined =>
  workspace.projects
    .find((project) => project.id === target.projectId)
    ?.history.find((session) => session.id === target.workspaceSessionId)?.state

// A file a project window shows, by the path it points at.
export type ProjectFile = Item & { readonly path: string }

const isProjectFile = (item: Item | undefined): item is ProjectFile =>
  item !== undefined && item.path !== null

// The file the session's project window shows, while it has one.
export const projectWindowFile = (state: WorkspaceState | undefined): ProjectFile | undefined => {
  const window = state?.roster.windows.find((each) => each.home === "project")
  const item = window && state?.items.find((each) => each.id === window.itemId)
  return isProjectFile(item) ? item : undefined
}

// Equal when both hold the identical items in the same order.
export const sameItems = <T>(a: readonly T[], b: readonly T[]): boolean =>
  a.length === b.length && a.every((item, index) => Object.is(item, b[index]))

// Equal when both have the same keys holding identical values.
export const shallowEqual = <T>(a: T, b: T): boolean => {
  if (Object.is(a, b)) return true
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.is(a[key as keyof T], b[key as keyof T]))
  )
}

// The terminal Focus shows: the selection, a kept preview, or the first terminal.
export const activeTerminal = (
  terminals: readonly Tile[],
  selected: string,
  context: string,
  focusPreview: FocusPreview | null,
): Tile | undefined => {
  const displayed = selected || (focusPreview?.context === context ? focusPreview.id : "")
  return terminals.find((terminal) => terminal.id === displayed) ?? terminals[0]
}

// The terminal whose close waits on the person: only in the session it was asked in,
// and only while the terminal is still there.
export const closeQuestion = (
  ui: Pick<UiState, "closing">,
  workspace: Workspace,
): TerminalMetadata | undefined =>
  ui.closing?.context === currentContext(workspace)
    ? currentState(workspace).roster.terminals.find((terminal) => terminal.id === ui.closing!.id)
    : undefined

// The crash count the crash-loop dialog shows; 0 when it does not ask.
export const crashLoopQuestion = (ui: Pick<UiState, "crashLoop" | "crashLoopDismissed">): number =>
  ui.crashLoopDismissed ? 0 : ui.crashLoop

// Whether an alert dialog is on screen, which holds every shortcut back.
export const alertOpen = (ui: UiState, workspace: Workspace): boolean =>
  closeQuestion(ui, workspace) !== undefined || crashLoopQuestion(ui) > 0 || ui.leaving !== null

// Whether a modal dialog covers the page, which a doorbell waits out: Search or Preferences
// (the route's), the close confirmation, the crash-loop question, the question about leaving
// edits that can't be saved, or the terminal switcher opened by click (the held one, from
// Ctrl+Tab, takes no pointer and blocks nothing).
//
// The welcome dialog is the backend's own state, not the UI store's, and the name offer is a
// chip that blocks nothing, so neither counts. Nor can the project-removal confirmation (the
// switcher's local state), the plan-close confirmation (the companion's) or the phone sidebar
// drawer (the panels'): a toast there sits under the dialog, and its item stays in the Inbox.
export const modalOpen = (ui: UiState): boolean =>
  ui.location.route.dialog !== null ||
  ui.closing !== null ||
  crashLoopQuestion(ui) > 0 ||
  ui.leaving !== null ||
  ui.recent.switcher?.mode === "click"

// Where a panel of the rail is in the session on screen: in a window of its own, whatever the
// session, while it has one open; else on the session's stage, as a window, while its roster
// holds the panel's tile; else in the sidebar. Each session keeps its own stage; a window of its
// own is this run's.
export type PanelPlace = "sidebar" | "stage" | "window"

export const panelPlace = (
  ui: Pick<UiState, "ownWindows">,
  workspace: Workspace,
  panel: RailPanel,
): PanelPlace =>
  ui.ownWindows.includes(panel)
    ? "window"
    : hasPanel(currentState(workspace).roster, panelTile(panel).id)
      ? "stage"
      : "sidebar"

// The panels in a window on the stage of the session on screen, in the order they opened; a new
// list each time, for `sameItems` to compare.
export const panelsOnStage = (workspace: Workspace): readonly RailPanel[] =>
  currentState(workspace).roster.panels.map(({ panel }) => panel)

// The panels out of the sidebar: in a window of their own, then on the stage of the session on
// screen, each once; a new list each time, for `sameItems` to compare.
export const panelsAway = (
  ui: Pick<UiState, "ownWindows">,
  workspace: Workspace,
): readonly RailPanel[] => [
  ...ui.ownWindows,
  ...panelsOnStage(workspace).filter((panel) => !ui.ownWindows.includes(panel)),
]

// Whether a panel, or a view of the Terminals panel, is the one its place shows: in the sidebar,
// the one the route names; in a window, the panel itself, and of the Terminals panel the view the
// person last chose (`terminalsView`), as the route names the sidebar's panel, not the window's.
export const panelOpen = (
  ui: Pick<UiState, "ownWindows" | "location" | "shell">,
  workspace: Workspace,
  panel: SidebarPanel,
): boolean =>
  panelPlace(ui, workspace, railPanelOf(panel)) === "sidebar"
    ? ui.location.route.panel === panel
    : railPanelOf(panel) !== "terminals" || ui.shell.terminalsView === panel

// The view the Terminals panel shows (`panelOpen`), where it is in a window or the route names it.
export const terminalsViewShown = (
  ui: Pick<UiState, "ownWindows" | "location" | "shell">,
  workspace: Workspace,
): TerminalsView | null =>
  (["terminals", "sessions"] as const).find((view) => panelOpen(ui, workspace, view)) ?? null

// Whether the panel's window is in sight on the stage: in Focus, the tile Focus shows; in Grid
// and Canvas, one the person hasn't hidden, or hidden and selected, which they show for a look.
const windowInSight = (ui: UiState, workspace: Workspace, panel: RailPanel): boolean => {
  const { id } = panelTile(panel)
  const { view, roster, selected, layout } = currentState(workspace)
  if (view !== "focus") return !layout.hidden[id] || selected === id
  const context = currentContext(workspace)
  return activeTerminal(tilesOf(roster), selected, context, ui.shell.focusPreview)?.id === id
}

// Whether a panel of the rail is in sight, which is when it reads, follows and ticks, and when
// what it lists counts as seen. In the sidebar: while the sidebar shows, open on it (on either
// view of the Terminals panel for its toggle). In a window on the stage: while the window is in
// sight. In a window of its own: while it is open. `desktop` is asked only when the route names
// a panel in the sidebar.
export const panelShowing = (
  ui: UiState,
  workspace: Workspace,
  panel: RailPanel,
  desktop: () => boolean,
): boolean => {
  const place = panelPlace(ui, workspace, panel)
  if (place === "window") return true
  if (place === "stage") return windowInSight(ui, workspace, panel)
  return railPanelOf(ui.location.route.panel) === panel && sidebarVisible(ui.shell, desktop())
}

// Whether the Inbox's panel is in sight.
export const inboxShown = (ui: UiState, workspace: Workspace, desktop: () => boolean): boolean =>
  panelShowing(ui, workspace, "inbox", desktop)

// Whether the app's own window has the person's focus: the page's, and none of the panels'
// windows of their own, which the desktop app counts as its focus too and a browser doesn't.
export const mainWindowFocused = (ui: Pick<UiState, "pageFocused" | "ownWindowFocused">): boolean =>
  ui.pageFocused && ui.ownWindowFocused === null

// Whether the person looks at the Inbox, for its toasts and pings to hold back: as it shows
// (`inboxShown`), but on the stage only while its window is in the view's sight, not panned or
// scrolled away (`offScreenPanels`), and in its window of its own only while that window has
// their focus, as whether it shows behind another can't be told.
export const inboxInSight = (ui: UiState, workspace: Workspace, desktop: () => boolean): boolean =>
  panelPlace(ui, workspace, "inbox") === "window"
    ? ui.ownWindowFocused === "inbox"
    : !ui.offScreenPanels.includes("inbox") && inboxShown(ui, workspace, desktop)

// Whether a toast may show now: the page has the person's focus, they want to hear what
// needs them, and the Inbox isn't what they look at. (The toasts also skip an item of the
// terminal they've come back to, see inbox-toasts.ts.) `desktop` is asked only when the
// sidebar matters.
export const mayToast = (ui: UiState, workspace: Workspace, desktop: () => boolean): boolean =>
  mainWindowFocused(ui) && ui.preferences.notifyNeeds && !inboxInSight(ui, workspace, desktop)

// Whether a toast for the item waits behind a modal dialog: it would show but for the dialog.
// The OS ping defers the same items, so that one never rings for what no toast waits for.
export const heldForToast = (ui: UiState, workspace: Workspace, desktop: () => boolean): boolean =>
  modalOpen(ui) && mayToast(ui, workspace, desktop)

// The current session's folds, each lead with the tabs its fold hides (not the one the person is
// on, nor the leads above it, which show in place): what a drag keeps together.
export const foldsOf = (
  workspace: Workspace,
  foldedTeams: FoldedTeams,
): { readonly lead: string; readonly hidden: readonly string[] }[] => {
  const context = currentContext(workspace)
  const { selected } = currentState(workspace)
  const kept = new Set([selected, ...leadChain(workspace, selected)])
  return (foldedTeams[context] ?? []).map((lead) => ({
    lead,
    hidden: descendantsOf(workspace, lead).filter((id) => !kept.has(id)),
  }))
}

// Whether another window shows the project, in a desktop app that opens project windows.
export const shownElsewhere = (
  state: Pick<UiState, "windows">,
  windows: ProjectWindows | undefined,
  projectId: string,
): boolean => windows !== undefined && state.windows.elsewhere.includes(projectId)

// The views a phone's layout shows: Focus alone. Grid's windows and Canvas's map have no room on
// a phone's screen, and the sidebar's drawer lists every terminal and how it's doing.
export const phoneViews: readonly ViewMode[] = ["focus"]

// The view the page shows of the one the person chose: Focus on a phone's layout (shell/desktop.ts),
// whatever the choice, which stays as it was (this device's own, runner-adapter's sessions/views.ts)
// for when the page has room again, as a window widens or a tablet turns back on its side.
export const shownView = (view: ViewMode, desktop: boolean): ViewMode => (desktop ? view : "focus")

// The views the person can switch between: those they turned on, or a phone's.
export const shownViews = (enabled: readonly ViewMode[], desktop: boolean): readonly ViewMode[] =>
  desktop ? enabled : phoneViews
