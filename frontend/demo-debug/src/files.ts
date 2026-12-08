import { keepMainOffWhy } from "@novadeck/core/files"
import type { TerminalKey } from "@novadeck/core/port"
import { isAgentProgram } from "@novadeck/core/terminals/process"
import type { Workspace } from "@novadeck/core/types"
import { demoPaths, filesThird, type DemoFiles } from "@novadeck/demo/files"
import { terminalOf } from "@novadeck/demo/workspace"

import { refuseClipboard, restoreClipboard } from "./clipboard"
import type { DemoLaunch } from "./debug-demo"
import type { DemoActionGroup } from "./types"

// Files exist for the storefront project only.
const project = "storefront"
const fallback = "crow"

// The handle of the selected terminal's agent, as the Files panel names it; Crow's where
// the selected terminal isn't an agent of the storefront project.
const handleOf = (key: TerminalKey | undefined, workspace: Workspace | undefined): string => {
  const terminal = key?.projectId === project ? terminalOf(workspace, key) : undefined
  return terminal?.handle && terminal.state === "running" && isAgentProgram(terminal.process)
    ? terminal.handle
    : fallback
}

// The panel's group for the Files panel's states, which need the demo's files: the
// storefront project's tree, where the agents change files by themselves too, and the person
// makes, renames, cuts, copies, pastes and deletes them where the launch offers it.
export const filesGroups = (
  files: DemoFiles | undefined,
  launch: Pick<DemoLaunch, "setFileOperations">,
): readonly DemoActionGroup[] =>
  files
    ? [
        {
          section: "Agents",
          title: "Files",
          actions: [
            {
              label: "Agent writes a file",
              hint: "Open Files: the selected storefront agent's row pulses and its cursor moves to the file, back on one after it stopped (Crow if the selection isn't a storefront agent); an agent that isn't working loses the cursor again at the workspace's next change",
              run: ({ selected, workspace }) => files.write(handleOf(selected(), workspace())),
            },
            {
              label: "Agent writes Checkout.tsx",
              hint: "Open Files and click src/checkout/Checkout.tsx (agents demo): the file preview's change of the selected storefront agent (Crow's if none) grows by a line, pulsing cyan, with its cursor at the end of it, and the Files row pulses the same; an agent that isn't working loses the cursor again at the workspace's next change",
              run: ({ selected, workspace }) =>
                files.write(handleOf(selected(), workspace()), demoPaths.checkout),
            },
            {
              label: "Agent stops writing (Files only)",
              hint: "Open Files: the selected storefront agent's cursor goes, its changes stay; only the Files cursor changes, the agent's turn is not (use the Agent group to end or rest it; Crow if none)",
              run: ({ selected, workspace }) => files.endTurn(handleOf(selected(), workspace())),
            },
            {
              label: "Third agent edits Checkout.tsx",
              hint: `Open Files: src/checkout/Checkout.tsx shows moth, crow and ${filesThird} (storefront's third terminal, Claude Code in the agents demos), the chips folding into +1; the row pulses once and ${filesThird} leaves no cursor`,
              // One write and done: the simulation never runs this agent, so nothing else
              // would take its cursor away.
              run: () => {
                files.write(filesThird, demoPaths.checkout)
                files.endTurn(filesThird)
              },
            },
            {
              label: "A folder can't be read",
              hint: "Open Files, then show the panel again (switch panels and back) or end an agent's turn: src/cart, once open, shows a muted \"Can't read this folder\" row",
              run: () => files.degrade("src/cart", "fail"),
            },
            {
              label: "Agent makes a folder in its worktree",
              hint: "Open Files: src/receipts opens with Receipt.tsx, added by the selected storefront agent (Crow if none), and no \"Can't read this folder\" row, though the project's folder doesn't have src/receipts to read",
              run: ({ selected, workspace }) => {
                files.degrade("src/receipts", "fail")
                files.write(handleOf(selected(), workspace()), "src/receipts/Receipt.tsx")
              },
            },
            {
              label: "A folder lists only part",
              hint: 'Open Files, then show the panel again or end an agent\'s turn: src/components, once open, lists two files and a muted "More not shown" row',
              run: () => files.degrade("src/components", "truncate"),
            },
            {
              label: "The project's files can't be read",
              hint: "Open Files, then show the panel again or end an agent's turn: the tree gives way to a line saying the files can't be read",
              run: () => files.degrade("", "fail"),
            },
            {
              label: "The project's folder is empty",
              hint: "Open Files, then show the panel again or end an agent's turn: the tree gives way to \"This project's folder is empty.\"",
              run: () => files.degrade("", "empty"),
            },
            {
              label: "The project lists only part",
              hint: 'Open Files, then show the panel again or end an agent\'s turn: the root lists two entries and ends with a muted "More not shown" row',
              run: () => files.degrade("", "truncate"),
            },
            {
              label: "Next hide-list save fails",
              hint: "In Files, the next save of the open project's hidden files fails, once: Save in the Hidden files dialog (the crossed-out eye at the top of the panel) keeps the dialog open with a red line under the lists saying why, and Hide in This Project on a row's right-click puts a red-edged line above the tree saying it couldn't hide that path, with Dismiss; Files read normally again lifts it before then",
              run: () => files.failNextExcludeSave(),
            },
            {
              label: "Hidden files can't be read",
              hint: "Every read of a project's hidden files fails until Files read normally again. Switch to another project and open Files: there is no Hidden files button (the crossed-out eye) at the top of the panel and no Hide in This Project on a row's right-click, and only the patterns for every project hide anything. A panel that read them already keeps them, and Hide in This Project there puts a red-edged line above the tree saying it couldn't hide that path",
              run: () => files.failExcludeReads(),
            },
            {
              label: "Next file operation fails",
              hint: "In Files, the next New File…, New Folder…, Rename… or Delete fails, once: a red-edged line above the tree says it couldn't make, rename or delete that path, and why, with Dismiss, and the tree is as it was; Files read normally again lifts it before then",
              run: () => files.failNextChange(),
            },
            {
              label: "Next paste fails",
              hint: "In Files, the next Paste (from a row's or the empty space's right-click, or Ctrl+V, ⌘V on macOS) that copies or moves a row fails, once (a cut pasted back into its own folder moves nothing): a red-edged line above the tree says it couldn't move or copy that path into the folder, and why, with Dismiss; a cut stays dimmed to paste again. Files read normally again lifts it before then",
              run: () => files.failNextPaste(),
            },
            {
              label: "Next paste takes 5 s",
              hint: "In Files, the next Paste of a row cut or copied takes 5 seconds: meanwhile the row pasted shows a spinner in its icon's place and is busy, and a cut's Paste stays greyed in the menus; then the copy or the moved row shows, a file selected unless the selection moved meanwhile, with the keyboard focus where it was still on the row pasted on. Files read normally again lifts it before then",
              run: () => files.slowNextPaste(5000),
            },
            {
              label: "Copy a folder in Finder",
              hint: "In Files, Paste shows preparation and transfer progress, then adds Finder files with Notes.txt and an empty folder",
              run: () => {
                files.prepareFinderPaste()
                files.slowNextPaste(5000)
              },
            },
            {
              label: "Finder paste fails",
              hint: "In Files, Paste from the menu or keyboard shows an error above the tree after the transfer starts",
              run: () => {
                files.prepareFinderPaste()
                files.failNextPaste()
              },
            },
            {
              label: "Next change's answer is lost",
              hint: "In Files, the next Paste, Rename… or Delete is made, but answers as though the connection to the runner dropped first: after a copy or a Delete a red-edged line above the tree says Novadeck lost its connection before it heard whether it could do it, that it may have been done or may still be under way, and the tree, read again, shows it done; a cut or a Rename shows done with no line, as the folders read say it moved. Files read normally again lifts it before then",
              run: () => files.loseNextAnswer(),
            },
            {
              label: "File operations not offered",
              hint: "Files' right-click menus have no New File…, New Folder…, Cut, Copy, Paste, Rename… or Delete, and F2, Delete and Ctrl+X, C and V (⌘ on macOS) on a row do nothing, as on a runner without them; the path copies, Refresh and Hide in This Project stay",
              reboots: true,
              run: () => launch.setFileOperations(false),
            },
            {
              label: "File operations offered",
              hint: "Files' right-click menus offer New File…, New Folder… and Paste, and Cut, Copy, Rename… and Delete on a row of the project's folder, with F2, Delete and Ctrl+X, C and V (⌘ on macOS) on a focused row, as the demo starts",
              reboots: true,
              run: () => launch.setFileOperations(true),
            },
            {
              label: "Copying a path fails",
              hint: "Every copy in the page fails until Files read normally again or a reboot: in Files, Copy Path or Copy Relative Path on a row's right-click, Copy Path on the empty space's, or Shift+Alt+C on a focused row shows a red-edged line above the tree saying it couldn't copy that path, with a Dismiss button; hiding the panel clears it",
              run: refuseClipboard,
            },
            {
              label: "Files read normally again",
              hint: "Open Files, then show the panel again or end an agent's turn: every folder lists in full again, and hidden files read again; paths copy, hidden files save, and files are made, renamed, pasted and deleted again at once",
              run: () => {
                restoreClipboard()
                files.failNextChange(false)
                files.failNextPaste(false)
                files.slowNextPaste()
                files.prepareFinderPaste(false)
                files.loseNextAnswer(false)
                files.failNextExcludeSave(false)
                files.failExcludeReads(false)
                for (const folder of ["", "src/cart", "src/components"])
                  files.degrade(folder, undefined)
              },
            },
            {
              label: "Checkout is behind main",
              hint: 'Open Files: the branch icon beside the panel\'s title stays grey with no dot, as Keep main current moves main itself and asks no look ("Checkout is behind, Keep main current off" and "Checkout can\'t update" bring the dot)',
              run: () => files.stand({ count: 3 }),
            },
            {
              label: "Checkout is behind, Keep main current off",
              hint: "Open Files: the branch icon beside the panel's title wears the dot; a press on it opens a card with the waiting merges, the command and Run, and no reason line (the person turned it off) (the checkout may be on any branch: Run moves main)",
              run: () => files.stand({ count: 3, why: keepMainOffWhy }),
            },
            {
              label: "Checkout can't update",
              hint: "Open Files: the card; Run prints git’s refusal in red (error: Your local changes to the following files would be overwritten by merge) and says where main stays, with Run kept on the line",
              run: () =>
                files.stand({
                  count: 3,
                  refusal: "Your local changes to src/cart/useCart.ts would be overwritten.",
                }),
            },
            {
              label: "Checkout is ahead of origin",
              hint: "Open Files: the branch icon beside the panel's title (with the dot) opens a card that lists the two commits and git push origin main with Copy and Run (Run opens a terminal); with \"Checkout is behind main\" too, the card is Behind: origin's merges, git pull --rebase origin main as the first Run, then the commits and the push",
              run: () => files.ahead(2),
            },
            {
              label: "Checkout is off main",
              hint: 'Open Files: the branch icon beside the panel\'s title is amber, and hovering it unfolds feat/receipt-step (its tooltip says "On feat/receipt-step"); "Checkout is up to date" puts it back on main',
              run: () => files.branch("feat/receipt-step"),
            },
            {
              label: "A nested repository has news",
              hint: 'Open Files with src/ shown: src/api wears the git folder icon, and its branch icon at the end of the row wears the attention dot (hovering it unfolds "main" and says "1 behind origin, package-lock.json changed"); a press on the branch icon opens the card, a press on the rest of the row folds it; closing src puts the dot on src, and the dot stays until main moves',
              run: () => files.nest({ behind: true, landed: true }),
            },
            {
              label: "A nested repository, nothing new",
              hint: 'Open Files with src/ shown: src/api wears the git folder icon and a grey branch icon at the end of its row, with no dot; hovering the branch icon unfolds "main", and a press on the row folds it',
              run: () => files.nest({}),
            },
            {
              label: "A nested repository off main",
              hint: "Open Files with src/ shown: src/api's branch icon is amber, and hovering it unfolds feat/payments-retry (its tooltip names it in full)",
              run: () => files.nest({ checkout: "feat/payments-retry" }),
            },
            {
              label: "A nested repository with a detached HEAD",
              hint: 'Open Files with src/ shown: src/api\'s branch icon is amber, and hovering it unfolds its commit, 4c1d9e2 (its tooltip says "Detached at 4c1d9e2")',
              run: () => files.nest({ checkout: null }),
            },
            {
              label: "A nested repository from an older runner",
              hint: "Open Files with src/ shown: src/api wears the git folder icon and a grey branch icon that unfolds nothing, as a runner before revision 29 names no branch",
              run: () => files.nest({ checkout: false }),
            },
            {
              label: "Checkout is up to date",
              hint: "Open Files: the branch icon beside the panel's title goes grey, on main, with no dot within a few seconds (the panel asks again every 20 s while shown, or when it is shown again)",
              run: () => {
                files.stand(undefined)
                files.ahead(0)
                files.branch("main")
                files.nest(undefined)
              },
            },
            {
              label: "Main moves the checkout",
              hint: "Open Files: the branch icon beside the panel's title (the lockfile changed) opens a card that lists the merges and the install, and the rail's Files toggle wears a dot while the panel is hidden. With src/checkout and src/components open, within a few seconds src/checkout/Receipt.tsx is added and src/components/Price.tsx removed, as when a fetch fast-forwarded the checkout",
              run: () => files.moveCheckout(),
            },
            {
              label: "Agent creates a file in a folder",
              hint: "Open Files with src/api closed: the folder opens by itself (unless you closed it yourself), shows Crow's chip, and payments.ts appears inside, added",
              run: () => files.write(fallback, demoPaths.payments),
            },
          ],
        },
      ]
    : []
