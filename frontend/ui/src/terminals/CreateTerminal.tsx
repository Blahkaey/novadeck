import { machineStateNote, otherMachines, reachable, type Machine } from "@novadeck/core/machines"
import { ContextMenu, type ContextMenuAction } from "@novadeck/toolkit/ContextMenu"
import { ChevronDown, Laptop, Plus, Server } from "lucide-react"

import { shortcutBindings } from "../interaction/shortcuts"
import { sidebarCreateClasses } from "../sidebar/SidebarPanel"

// The machines a new terminal can open on, this one among them, by their runners' ids, where the
// backend lists others: "+ Terminal" then gets a menu of them (machines.ts). `here` is this
// one's id; `on` is where it opens unless the person picks: undefined or this machine's id for here.
// `elsewhere` is the project's name where it lives on another machine: it has no folder here
// for a terminal to open in.
export type CreateMachines = {
  readonly here: string
  readonly list: readonly Machine[]
  readonly on: string | undefined
  readonly elsewhere?: string | undefined
  readonly onCreateOn: (machine: string | null) => void
}

// The machines "+ Terminal"'s menu offers: here, then the others, each by its word, one no
// terminal can open on shown but not chosen, with why: here too, for a project that lives on
// another machine. The shortcut sits on the one it opens on.
export const machineItems = ({
  here,
  list,
  on,
  elsewhere,
  onCreateOn,
}: CreateMachines): ContextMenuAction[] => {
  const keys = <kbd className="hint">{shortcutBindings().newTerminal.display.join(" ")}</kbd>
  const own = list.find((machine) => machine.id === here)
  return [
    {
      // Not a runner id a machine could have: every value is a menu item's key.
      value: " here",
      label: own?.word ?? "this computer",
      icon: <Laptop size={14} strokeWidth={1.5} />,
      ...(elsewhere === undefined
        ? {
            detail: (
              <>
                this computer
                {(on === undefined || on === here) && keys}
              </>
            ),
          }
        : { disabled: true, detail: `${elsewhere} has no folder on this computer` }),
      onSelect: () => onCreateOn(null),
    },
    ...otherMachines(list, here).map((machine): ContextMenuAction => ({
      value: machine.id,
      label: machine.word,
      icon: <Server size={14} strokeWidth={1.5} />,
      disabled: !reachable(machine),
      ...(machine.state === "connected"
        ? on === machine.id && { detail: keys }
        : { detail: machineStateNote[machine.state] }),
      onSelect: () => onCreateOn(machine.id),
    })),
  ]
}

// The Terminals panel's "+ Terminal", and beside it, where there are other machines, the menu
// that picks one.
export const CreateTerminal = ({
  onCreate,
  machines,
}: {
  readonly onCreate: () => void
  readonly machines: CreateMachines | undefined
}): React.JSX.Element => {
  const split = machines !== undefined && otherMachines(machines.list, machines.here).length > 0
  const button = (
    <button
      className={`${sidebarCreateClasses} ${split ? "min-w-0 flex-1" : ""}`}
      aria-label="New terminal"
      data-terminals-create
      onClick={onCreate}
    >
      <Plus size={14} className="shrink-0" />
      <span className="min-w-0 truncate">Terminal</span>
      {!split && (
        <kbd className="hint mb-[-2px] ml-auto shrink-0 whitespace-nowrap">
          {shortcutBindings().newTerminal.display.join(" ")}
        </kbd>
      )}
    </button>
  )
  if (!split) return button
  return (
    <div className="flex shrink-0 gap-1">
      {button}
      <ContextMenu
        label="New terminal on"
        title="New terminal on"
        opensOn="click"
        placement="bottom-end"
        tooltip="Choose the machine"
        items={machineItems(machines)}
        trigger={
          <button
            className="button sidebar-create w-[34px] shrink-0 justify-center px-0"
            aria-label="Choose the machine for a new terminal"
            data-terminals-machines
          >
            <ChevronDown size={14} />
          </button>
        }
      />
    </div>
  )
}
