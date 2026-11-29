import type { AgentName } from "@novadeck/core/harnesses"
import type { ClosedTerminal } from "@novadeck/core/history"
import type { AgentConnection } from "@novadeck/core/port"
import { panelLabels } from "@novadeck/core/types"
import { ConfirmDialog } from "@novadeck/toolkit/ConfirmDialog"
import { ContextMenu, type ContextMenuAction } from "@novadeck/toolkit/ContextMenu"
import { SidebarItem, sidebarListClasses } from "@novadeck/toolkit/SidebarItem"
import { SubjectBar, SubjectDetail, SubjectName, SubjectSide } from "@novadeck/toolkit/SubjectBar"
import { Tooltip } from "@novadeck/toolkit/Tooltip"
import {
  ArrowRight,
  History as HistoryIcon,
  ListX,
  Plug,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react"
import {
  Fragment,
  useCallback,
  useEffect,
  useState,
  type CSSProperties,
  type ReactNode,
  memo,
} from "react"

import {
  agentName,
  clearWords,
  closedCount,
  closedFull,
  litPieces,
  removable,
  rowMatches,
  rowFolder,
  rowTooltip,
  rowView,
  summaryExcerpt,
  unremovedWords,
  type RowView,
  type Unremoved,
} from "./history-rows"
import { usePanelView } from "./panel-host"
import { SidebarPanel } from "./SidebarPanel"

// A row's accessible name, as a tab's: what selecting it selects, and how it stands where it
// can't be restored.
const labelOf = (row: ClosedTerminal, view: RowView): string => {
  switch (view.state) {
    case "ready":
      return `Select ${row.title}`
    case "open":
      return `Select ${row.title}, open as ${view.end.text}`
    case "restoring":
      return `Select ${row.title}, restoring`
    case "gone":
      return `Select ${row.title}, unavailable`
    case "disconnected":
      return `Select ${row.title}, not connected`
  }
}

const Lit = ({ text, typed }: { text: string; typed: string }): React.JSX.Element => (
  <>
    {litPieces(text, typed).map((piece) =>
      piece.lit ? (
        <mark key={piece.at}>{piece.text}</mark>
      ) : (
        <Fragment key={piece.at}>{piece.text}</Fragment>
      ),
    )}
  </>
)

// What Clear asks about: the rows it takes, as they were when it was pressed, and how many
// stay because they are being restored.
type Clearing = { readonly rows: readonly ClosedTerminal[]; readonly staying: number }

const clearBar = ({ rows }: Clearing): React.JSX.Element => (
  <SubjectBar>
    <SubjectSide>
      <HistoryIcon size={14} strokeWidth={1.5} aria-hidden="true" />
      <SubjectName>{panelLabels.history}</SubjectName>
    </SubjectSide>
    <SubjectDetail end>{closedCount(rows.length)}</SubjectDetail>
  </SubjectBar>
)

const panel = "#history-panel"

// Where the keyboard goes from a row's Remove, its button or its menu's, as its row leaves: the
// row after it, else the one before, else the panel's Hide button, or in a window of its own its
// button back to the sidebar. `page` is the document the panel is in.
const focusBeside = (page: Document, id: string): void => {
  const rows = Array.from(page.querySelectorAll<HTMLElement>(`${panel} [data-history-row]`))
  const at = rows.findIndex((row) => row.dataset.historyRow === id)
  const beside = (rows[at + 1] ?? rows[at - 1])?.querySelector<HTMLElement>(".sidebar-item-select")
  ;(
    beside ?? page.querySelector<HTMLElement>(`${panel} :is(.sidebar-close, .sidebar-return)`)
  )?.focus()
}

const iconProps = { size: 14, strokeWidth: 1.5 } as const
const actionClasses = "history-row-action icon-button small dim quiet"

// A row drawn as a terminal's tab is (TerminalTab.tsx), from the same sidebar item: its icon
// and title, then its detail line, a glyph for how it stands (a spinner while it restores) and
// its program, or a plain terminal's folder, with when it closed where a tab holds its
// @handle, and under them the start of its summary, cut to where a search found it. Its
// handle isn't shown: a restore keeps it only where it is still free in the session. A click
// only selects it, as a tab's does; what it can do are its actions, which fade in where the
// time was under the pointer, with focus or while it is selected, as a tab's Hide and Rename
// do over its handle: Restore, Show the terminal its conversation is open in, or Connect its
// agent, and on every row but one being restored, Remove after it, which deletes the row
// without asking. A right-click opens the same as a menu.
const HistoryRow = ({
  row,
  view,
  typed,
  now,
  icon,
  selected,
  onSelect,
  onRestore,
  onReveal,
  onConnect,
  onRemove,
}: {
  row: ClosedTerminal
  view: RowView
  typed: string
  now: number
  icon: ReactNode
  selected: boolean
  onSelect: (row: ClosedTerminal) => void
  onRestore: (row: ClosedTerminal) => void
  onReveal: (terminalId: string) => void
  onConnect: (agent: AgentName) => void
  // `moveFocus` when the focus is on the row and would leave with it, so it moves on: Remove
  // pressed with a key, or chosen from the row's menu, which hands focus back to the row.
  onRemove: (row: ClosedTerminal, moveFocus: boolean) => void
}): React.JSX.Element => {
  const folder = rowFolder(row)
  const { availability } = row
  const program = folder ?? row.program ?? row.agent ?? ""
  const description = [
    view.reason,
    `Closed ${closedFull(row.closedAt, now)}${row.closedBy ? ` by @${row.closedBy}` : ""}`,
  ]
    .filter(Boolean)
    .join(". ")
  const act = (): void => {
    if (view.inert) return
    if (availability.state === "open") onReveal(availability.terminalId)
    else onRestore(row)
  }
  const connect = view.connect
  // What its click does, and the connection it offers instead, as its menu.
  const menu: ContextMenuAction[] =
    availability.state === "open"
      ? [
          {
            value: "show",
            label: `Show ${view.end.text}`,
            icon: <ArrowRight {...iconProps} />,
            onSelect: act,
          },
        ]
      : [
          {
            value: "restore",
            label: "Restore",
            icon: <RotateCcw {...iconProps} />,
            disabled: view.inert,
            onSelect: act,
          },
          ...(connect
            ? [
                {
                  value: "connect",
                  label: `Connect ${agentName(connect)}…`,
                  icon: <Plug {...iconProps} />,
                  onSelect: () => onConnect(connect),
                },
              ]
            : []),
        ]
  const removes = removable(row)
  const menuItems: ContextMenuAction[] = removes
    ? [
        ...menu,
        {
          value: "remove",
          label: "Remove from History",
          icon: <Trash2 {...iconProps} />,
          separated: true,
          onSelect: () => onRemove(row, true),
        },
      ]
    : menu
  const action = connect ? (
    <Tooltip content={`Connect ${agentName(connect)} in Preferences`}>
      <button
        type="button"
        className={actionClasses}
        aria-label={`Connect ${agentName(connect)} in Preferences`}
        onClick={() => onConnect(connect)}
      >
        <Plug {...iconProps} />
      </button>
    </Tooltip>
  ) : view.state === "ready" ? (
    <Tooltip content="Restore">
      <button
        type="button"
        className={actionClasses}
        aria-label={`Restore ${row.title}`}
        onClick={act}
      >
        <RotateCcw {...iconProps} />
      </button>
    </Tooltip>
  ) : view.state === "open" ? (
    <Tooltip content={`Show ${view.end.text}`}>
      <button
        type="button"
        className={actionClasses}
        aria-label={`Show ${row.title} in ${view.end.text}`}
        onClick={act}
      >
        <ArrowRight {...iconProps} />
      </button>
    </Tooltip>
  ) : undefined
  const remove = removes ? (
    <Tooltip content="Remove · can’t be restored after">
      <button
        type="button"
        className={`${actionClasses} history-row-remove`}
        aria-label={`Remove ${row.title} from History`}
        onClick={(event) => onRemove(row, event.detail === 0)}
      >
        <Trash2 {...iconProps} />
      </button>
    </Tooltip>
  ) : undefined
  // Room on the detail line for the actions: a tab's 26px each.
  const buttons = Number(action !== undefined) + Number(removes)
  const item = (
    <div className="contents" role="listitem">
      <SidebarItem
        name={row.title}
        icon={icon}
        detail={
          <>
            {/* One glyph wide in every state, so the text beside it never shifts. */}
            <span aria-hidden className="history-glyph inline-block w-[1ch] shrink-0 text-center" />
            <span className="history-row-program truncate">{program}</span>
            <span className="history-row-end sidebar-item-end shrink-0" data-end={view.end.kind}>
              {view.end.text}
            </span>
          </>
        }
        {...(row.summary
          ? {
              below: (
                <span className="history-row-summary truncate">
                  <Lit text={summaryExcerpt(row.summary, typed)} typed={typed} />
                </span>
              ),
            }
          : {})}
        selected={selected}
        selectLabel={labelOf(row, view)}
        tooltip={rowTooltip(row, view, now)}
        description={description}
        onSelect={() => onSelect(row)}
        className="history-row"
        style={{ "--_sidebar-actions-space": `${buttons * 26}px` } as CSSProperties}
        data-state={view.state}
        data-history-row={row.id}
        {...(selected ? { "data-actions": "shown" } : {})}
        {...(buttons > 0
          ? {
              actions: (
                <div className="history-row-slot sidebar-item-slot flex items-center">
                  {action}
                  {remove}
                </div>
              ),
            }
          : {})}
      />
    </div>
  )
  return <ContextMenu label={`${row.title} actions`} items={menuItems} trigger={item} />
}

// The sidebar's History panel: the terminals closed in this project, newest first, with a
// search while there are any. The count beside the title is the matches over the total
// while searching. Clear, beside Hide while any row can be removed, deletes them all once
// its question is confirmed, whatever the search shows; a row's own Remove deletes just it.
const HistoryPanelView = ({
  rows,
  list,
  connections,
  iconOf,
  active,
  showing,
  onClose,
  onRestore,
  onReveal,
  onConnect,
  onRemove,
}: {
  rows: readonly ClosedTerminal[]
  // Reads the project's rows afresh, with their availability checked; the rows follow.
  list: () => Promise<unknown>
  // The agents the backend can connect, where it has them.
  connections: readonly AgentConnection[] | undefined
  iconOf: (row: ClosedTerminal) => ReactNode
  // Whether this is the sidebar's panel now.
  active: boolean
  // Whether the panel is in sight: the rows are read only then.
  showing: boolean
  onClose: () => void
  onRestore: (row: ClosedTerminal) => void
  // Goes to the terminal that holds a conversation, by its handle.
  onReveal: (terminalId: string) => void
  onConnect: (agent: AgentName) => void
  // Deletes the rows of these ids for good; they leave `rows` as the backend reports them
  // gone. Rejects when it couldn't.
  onRemove: (ids: readonly string[]) => Promise<void>
}): React.JSX.Element => {
  const [typed, setTyped] = useState("")
  // The row the person selected, by id, while the panel stands; a search that hides it keeps
  // it, and a restored row never comes back under its id.
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  // What Clear's dialog asks about, and the removal that failed last.
  const [clearing, setClearing] = useState<Clearing | null>(null)
  const [unremoved, setUnremoved] = useState<Unremoved | null>(null)
  // Each goes with the rows it names, and a search with the last row: settled as the rows
  // change, during render.
  const [seen, setSeen] = useState(rows)
  if (seen !== rows) {
    setSeen(rows)
    const listed = (id: string): boolean => rows.some((row) => row.id === id)
    if (clearing && !clearing.rows.some((row) => listed(row.id))) setClearing(null)
    if (unremoved && (unremoved.kind === "row" ? !listed(unremoved.id) : rows.length === 0))
      setUnremoved(null)
    if (rows.length === 0) setTyped("")
  }
  // A panel shown again says nothing of a removal that failed before it was hidden.
  const [wasShowing, setWasShowing] = useState(showing)
  if (wasShowing !== showing) {
    setWasShowing(showing)
    if (!showing) setUnremoved(null)
  }
  // Asks the backend to delete rows. When it couldn't, they stay, and a line says so.
  const remove = (taken: readonly ClosedTerminal[], failure: Unremoved): void => {
    setUnremoved(null)
    onRemove(taken.map((row) => row.id)).catch(() => setUnremoved(failure))
  }
  // Rows say when they closed against the day it is, which is read when the panel opens.
  const [now, setNow] = useState(() => Date.now())
  // The window the panel is drawn in: the page's, or its own.
  const view = usePanelView()
  // The rows are read when the panel opens, so what the runner checked is what shows.
  // And again when the window is looked at, as another window may have changed what a row needs.
  useEffect(() => {
    if (!showing) return
    let current = true
    const read = (): void => {
      list().then(
        () => {
          if (!current) return
          setNow(Date.now())
          setFailed(false)
        },
        () => current && setFailed(true),
      )
    }
    read()
    view.addEventListener("focus", read)
    return () => {
      current = false
      view.removeEventListener("focus", read)
    }
  }, [showing, list, view])
  const matches = rows.filter((row) => rowMatches(row, typed))
  const selectRow = useCallback((row: ClosedTerminal) => setSelectedId(row.id), [])
  const searching = typed.trim() !== ""
  const clearable = rows.filter(removable)
  return (
    <SidebarPanel
      id="history-panel"
      title={panelLabels.history}
      count={rows.length === 0 ? "" : searching ? `${matches.length}/${rows.length}` : rows.length}
      active={active}
      onClose={onClose}
      actions={
        clearable.length > 0 ? (
          <Tooltip content="Clear History">
            <button
              type="button"
              className="history-clear icon-button dim quiet size-7"
              aria-label="Clear History"
              onClick={() =>
                setClearing({ rows: clearable, staying: rows.length - clearable.length })
              }
            >
              <ListX size={14} strokeWidth={1.6} />
            </button>
          </Tooltip>
        ) : undefined
      }
    >
      {rows.length > 0 && (
        <label className="field history-search flex h-9 shrink-0 items-center gap-2 px-2.5">
          <Search size={14} className="field-indicator shrink-0" aria-hidden="true" />
          <input
            type="search"
            className="field-input min-w-0 flex-1 text-control"
            aria-label="Find a closed terminal"
            placeholder="Find a closed terminal…"
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
      )}
      {failed && (
        <p className="history-empty" role="status">
          Couldn’t read the closed terminals. This is what was last heard.
        </p>
      )}
      {unremoved && (
        <p className="history-empty" role="status">
          {unremovedWords(unremoved)}
        </p>
      )}
      <div
        className={`history-list ${sidebarListClasses}`}
        role="list"
        aria-label="Closed terminals"
      >
        {matches.map((row) => (
          <HistoryRow
            key={row.id}
            row={row}
            view={rowView(row, now, connections)}
            typed={typed}
            now={now}
            icon={iconOf(row)}
            selected={row.id === selectedId}
            onSelect={selectRow}
            onRestore={onRestore}
            onReveal={onReveal}
            onConnect={onConnect}
            onRemove={(taken, moveFocus) => {
              if (moveFocus) focusBeside(view.document, taken.id)
              remove([taken], { kind: "row", id: taken.id, title: taken.title })
            }}
          />
        ))}
        {matches.length === 0 && (
          <p className="history-empty" role="status">
            {rows.length === 0
              ? "Terminals you close appear here, so you can bring them back."
              : `No closed terminal matches “${typed.trim()}”.`}
          </p>
        )}
      </div>
      <ConfirmDialog
        subject={clearing}
        bar={clearBar}
        title={() => "Clear History?"}
        description={(asked) => clearWords(asked.rows.length, asked.staying)}
        confirmLabel="Clear History"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (clearing) remove(clearing.rows, { kind: "clear" })
          setClearing(null)
        }}
        onCancel={() => setClearing(null)}
        returnFocus={() => view.document.querySelector<HTMLElement>(`${panel} .history-clear`)}
        widthClassName="w-[min(360px,calc(100vw-32px))]"
      />
    </SidebarPanel>
  )
}

// Drawn again only as its own props change: the sidebar keeps every panel mounted.
export const HistoryPanel = memo(HistoryPanelView)
