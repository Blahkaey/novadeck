import { itemIdOf } from "@novadeck/core/items"
import type { Work, Works, WorksState } from "@novadeck/core/works"
import { useCallback, useContext } from "react"

import { WorktreesPanel, type WorktreesWire } from "../sidebar/WorktreesPanel"
import { useUiState, useWorkspaceServices, useWorkspaceState } from "./controller/context"
import { useStoreSelector } from "./controller/useStoreSelector"
import { sameWorks } from "./files-feed"
import { usePanelOpen, usePanelShowing } from "./panels-shown"
import { currentState } from "./selectors"
import { toggleTeamFold } from "./team-fold"
import { worktreesFoldContext, WorktreesWireContext } from "./worktrees-wire"

const noLeads: readonly string[] = []

const sameNames = (a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): boolean =>
  a.size === b.size && [...a].every(([id, name]) => b.get(id) === name)

// The Worktrees panel, wired to where the backend reports the terminals' work: the open
// project's works, each shown on its owner's bar.
export const WorktreesSection = ({ works }: { readonly works: Works }): React.JSX.Element => {
  const { commands, ui } = useWorkspaceServices()
  const projectId = useWorkspaceState((workspace) => workspace.activeProjectId)
  // The open project's works: the panel lists only these.
  const ofProject = useCallback(
    (state: WorksState) => state.works.filter((work) => work.projectId === projectId),
    [projectId],
  )
  const projectWorks = useStoreSelector(works.state, ofProject, sameWorks)
  const reported = useStoreSelector(works.state, (state) => state.reported)
  // Titles of every project's terminals, in every session of it, for the rows to name.
  const titles = useWorkspaceState(
    (workspace) =>
      new Map(
        workspace.projects.flatMap((project) =>
          project.history.flatMap((session) =>
            session.state.roster.terminals.map((terminal) => [terminal.id, terminal.name] as const),
          ),
        ),
      ),
    sameNames,
  )
  // Handles of every project's terminals, bare, for the rows to say whose they are.
  const handles = useWorkspaceState(
    (workspace) =>
      new Map(
        workspace.projects.flatMap((project) =>
          project.history.flatMap((session) =>
            session.state.roster.terminals.flatMap((terminal) =>
              terminal.handle ? [[terminal.id, terminal.handle] as const] : [],
            ),
          ),
        ),
      ),
    sameNames,
  )
  const selectedId = useWorkspaceState((workspace) => currentState(workspace).selected)
  const { revealTerminal, openBarTab } = commands
  // A work is shown on the bar of the terminal the panel names (its owner's, or the selected
  // terminal's where it has none or its owner is closed). A failure reaches the panel.
  const onSelect = useCallback(
    async (work: Work, terminalId: string | undefined): Promise<void> => {
      if (terminalId === undefined) return
      revealTerminal(terminalId, projectId)
      const itemId = await works.show(work.root, terminalId)
      if (itemId !== null) openBarTab(terminalId, itemIdOf(itemId))
    },
    [works, revealTerminal, openBarTab, projectId],
  )
  // Its teams fold as the Terminals list's do, kept in the ui store by project; the team wire on
  // the rail (App's WorktreesWireSection) takes what the panel lends it.
  const foldContext = worktreesFoldContext(projectId)
  const folded = useUiState((state) => state.foldedTeams[foldContext] ?? noLeads)
  const preview = useUiState((state) =>
    state.foldPreview?.context === foldContext ? state.foldPreview.lead : undefined,
  )
  const unfolding = useUiState((state) =>
    state.unfolding?.context === foldContext ? state.unfolding.lead : undefined,
  )
  const folding = useUiState((state) =>
    state.folding?.context === foldContext ? state.folding.lead : undefined,
  )
  const onFold = useCallback(
    (lead: string) => toggleTeamFold(ui, foldContext, lead),
    [ui, foldContext],
  )
  const wireStore = useContext(WorktreesWireContext)
  const onWire = useCallback(
    (wire: WorktreesWire | null, taken?: HTMLElement | null): void => {
      // A panel taking back its list leaves another's in place.
      wireStore?.update((current) =>
        wire !== null ? wire : current === null || current.list === taken ? null : current,
      )
    },
    [wireStore],
  )
  const active = usePanelOpen("worktrees")
  const showing = usePanelShowing("worktrees")
  return (
    <WorktreesPanel
      works={projectWorks}
      reported={reported}
      watch={works.watch}
      titles={titles}
      selectedId={selectedId}
      onSelect={onSelect}
      onCloseWork={works.close}
      handles={handles}
      folded={folded}
      preview={preview}
      unfolding={unfolding}
      folding={folding}
      onFold={onFold}
      onWire={onWire}
      active={active}
      showing={showing}
      onClose={commands.hideSidebar}
    />
  )
}
