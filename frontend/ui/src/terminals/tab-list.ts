import { createStore, type MutableStore } from "@novadeck/core/store"
import { createContext } from "react"

// The Terminals panel's list can mount in a sidebar, at home on a phone, or in a panel
// window of its own. The workspace provides its current element to TeamWire and the Inbox.
export type TabListStore = MutableStore<HTMLElement | null>

export const createTabListStore = (): TabListStore => createStore<HTMLElement | null>(null)

export const TabListContext = createContext<TabListStore | undefined>(undefined)
