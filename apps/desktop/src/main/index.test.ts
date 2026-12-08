import { readFile } from "node:fs/promises"
import { join } from "node:path"

import { context, describe, expect, it } from "../test"

const output = join(process.cwd(), "out")
const read = (path: string): Promise<string> => readFile(join(output, path), "utf8")

describe("the compiled desktop app", () => {
  context("after the production build", () => {
    it("keeps the application identity and starts the embedded HTTP server", async () => {
      const main = await read("main/index.js")
      const preload = await read("preload/index.cjs")

      expect(main).toContain('const appId = "dev.mzpk.novadeck"')
      // Which folder a launch keeps its data in is covered in ./data-folder.test.ts.
      expect(main).toMatch(/app\.setPath\(\s*"userData"/)
      expect(main).toContain("dataFolderName({ packaged: app.isPackaged })")
      expect(main).toContain('"novadeck-dev"')
      // A folder given by --user-data-dir, as the packaged smoke test gives, is kept.
      expect(main).toContain('app.commandLine.getSwitchValue("user-data-dir")')
      expect(main).toContain("startHttpServer")
      // Chromium's WebGL context limit is raised before the app is ready, and the window's
      // preload is told it; the switch itself is covered in ./graphics/webgl.test.ts.
      expect(main).toMatch(/raiseWebglContexts\(\s*app\.commandLine\s*\)/)
      expect(main).toContain("webglContextsArgument(")
      expect(main).toContain("port: 0")
      expect(main).toContain('join(process.resourcesPath, "ui", "index.html")')
      expect(main).toContain("loadFile")
      expect(main).toContain("additionalArguments")
      expect(preload).toContain('exposeInMainWorld("novadeck"')
      expect(preload).toContain("127.0.0.1")
    })

    it("runs the runner in a utility process and relays one port per request", async () => {
      const main = await read("main/index.js")
      const preload = await read("preload/index.cjs")

      expect(main).toContain("utilityProcess.fork")
      expect(main).toContain("runner.js")
      expect(main).toContain("voiceEngineArgumentPrefix")
      expect(main).toContain("voiceSourceArgumentPrefix")
      expect(main).toContain("murmurEngineArgumentPrefix")
      expect(main).toContain("murmurSourceArgumentPrefix")
      expect(main).toContain("graphicsArgumentPrefix")
      expect(main).toContain("MessageChannelMain")
      expect(main).toContain("senderFrame")
      expect(preload).toContain("novadeck:runner-port")
      expect(preload).toContain("requestRunner")
      // The main process takes only the broker from wire's `/electron`, not the preload's relay.
      expect(main).not.toContain("ipcRenderer")
      // The sandboxed preload may load nothing but electron.
      expect(new Set(preload.match(/require\("[^"]+"\)/g))).toEqual(
        new Set(['require("electron")']),
      )
    })

    it("connects to another machine's runner, where the data folder names one, in place of starting its own", async () => {
      const main = await read("main/index.js")
      const preload = await read("preload/index.cjs")

      expect(main).toContain('"remote-runner.json"')
      // Read before either runner is made, and only one of the two is.
      const settings = main.indexOf("const settings = await remoteSettings()")
      expect(settings).toBeGreaterThan(-1)
      expect(settings).toBeLessThan(main.indexOf("runner = linkRemote(remote)"))
      expect(main).toMatch(
        /if \(remote\) runner = linkRemote\(remote\);?\n\s*else\s*runner = startRunner\(/u,
      )
      // The owner's connection (`host.*`), and with it the transcript key and `host.close` as
      // the app quits, is made only by `startRunner`; other machines are followed only through
      // the app's own runner.
      expect(main).toMatch(/if \(!remote\)\s*machines = followMachines\(/u)
      // Its connections are dropped as the system wakes, and each pings the runner.
      expect(main).toMatch(/powerMonitor\.on\("resume", \(\) => linked\.reconnect\(\)\)/u)
      expect(main).toContain("handshakeTimeout")
      // `ws` loads from the packaged app's own node_modules, as a dependency: bundled, its
      // optional native helpers would be empty stand-ins that break masking a large frame,
      // on an Electron whose Node has no masking of its own.
      expect(main).toMatch(/import \{[^}]*WebSocket[^}]*\} from "ws"/u)
      expect(main).not.toContain("viteOptionalPeerDep_bufferutil")
      // The runner's token is added to each handshake in the main process; the preload
      // hears only that the runner is remote.
      expect(main).toContain("tunnelPort(")
      expect(preload).toContain("--novadeck-remote=")
      expect(preload).not.toContain("remote-runner.json")
      // Its folders are asked for by path, and its pages may load through its proxy.
      expect(main).toContain("askRemoteFolder(")
      expect(main).toContain('proxyBypassRules: "<-loopback>"')
    })

    it("offers connection settings from the menu and a failed launch, and saves before restarting", async () => {
      const main = await read("main/index.js")
      expect(main).toContain("askRemoteSettings(")
      // Over an app window, never a panel window, which goes with its opener.
      expect(main).toMatch(
        /askRemoteSettings\(\s*focused && !panels\.is\(focused\) \? focused : appWindows\(\)\[0\]/u,
      )
      expect(main).toContain('"Open Settings…"')
      expect(main).toContain('"Remote Runner…"')
      expect(main).toContain('"remote-runner.off.json"')
      expect(main).toContain("check: checkRemoteSettings")
      expect(main).toContain("writeRemoteSettings(folder, settings)")
      expect(main).toContain("disableRemoteSettings(folder)")
      expect(main).toContain("runnerHost: new URL(remote.url).hostname")
      expect(main).toContain("app.relaunch()")
    })

    it("offers a folder picker parented to the requesting window", async () => {
      const main = await read("main/index.js")
      const preload = await read("preload/index.cjs")

      expect(main).toContain("ipcMain.handle(directoryPickerChannel")
      expect(main).toContain("showOpenDialog")
      expect(main).toContain("openDirectory")
      expect(main).toContain("createDirectory")
      expect(preload).toContain("novadeck:pick-directory")
      expect(preload).toContain("pickDirectory")
    })

    it("opens no window, and keeps no server, once a quit began while the app started", async () => {
      const main = await read("main/index.js")

      // The server that starts after the quit closed what it found is closed in turn, and
      // the window waits on both checks.
      const started = main.indexOf("const started = await startHttpServer(")
      const window = main.indexOf(
        "openFirstWindows(server.origin, await savedWindows.load());\n  void updates",
      )
      expect(started).toBeGreaterThan(-1)
      expect(window).toBeGreaterThan(started)
      const tail = main.slice(started, window)
      expect(tail).toMatch(
        /if \(quitting\.stopping\) \{\s*await started\.close\(\)\.catch\([^;]*;\s*return;\s*\}\s*server = started;/u,
      )
      expect(tail).toMatch(
        /await waitForUi\(developmentOrigin\);\s*if \(quitting\.stopping\) return;\s*$/u,
      )
    })

    it("lets pages save before quitting or closing a window ends the runner's shells", async () => {
      const main = await read("main/index.js")
      const preload = await read("preload/index.cjs")

      expect(main).toContain('app.on("before-quit"')
      // Only the app's own windows: a look's, out of sight, has no page to save, and a panel
      // window's page is its opener's.
      expect(main).toContain("saveWindows(appWindows())")
      expect(main).toMatch(
        /appWindows = \(\) => BrowserWindow\.getAllWindows\(\)\.filter\(\(window\) => !looker\.is\(window\) && !panels\.is\(window\)\)/,
      )
      expect(main).toContain("() => saveWindows([window])")
      // The order itself is covered in ./quit.test.ts; this is that the app hands it its steps.
      expect(main).toContain("beforeQuit(event, quitSteps)")
      expect(main).toContain("held: updates.holdsQuit")
      expect(main).toContain("begin: updates.quitBegins")
      expect(main).toContain("persist: () => runner?.persist()")
      expect(main).toContain("closeRunner: () => runner?.close(),")
      expect(main).toContain("Promise.all([server?.close(), machines?.close()])")
      expect(main).toContain("updates.installMacUpdateOnQuit()")
      expect(main).toContain("connectionRestart ? Promise.resolve()")
      expect(main).toContain("app.relaunch()")
      expect(main).toContain("updates.openAppImageAfterQuit()")
      expect(main).toContain("updates.openCurrentAfterQuit()")
      expect(main).toContain("keepUpdate: updates.keepUpdateOnQuit")
      // The runner's end reaches the quit, and an abandoned runner's quit turns off both of
      // the installs; what that does is covered in ./updates/updater.test.ts.
      expect(main).toMatch(
        /const shutDown = \(\) => shutDownInOrder\(\{[^;]*closeServer: \(\) => Promise\.all\(\[server\?\.close\(\), machines\?\.close\(\)\]\)\.then\(\(\) => void 0\)\s*\}\);/u,
      )
      expect(main).toMatch(
        /keepUpdateOnQuit: \(\) => \{\s*runnerKept = true;\s*keepUpdateOnQuit\(\[updater, macQuitInstall\], \{\s*swapped: appImageSwapped,\s*log: \(\w+\) => log\w*\.warn\(\w+\)/u,
      )
      expect(main).toMatch(
        /hosting: \(\) => Boolean\(server \|\| runner \|\| connectionRestart\),\s*shutDown,/u,
      )
      expect(main).toContain("saveBeforeQuitChannel")
      expect(preload).toContain("novadeck:save-before-quit")
      expect(preload).toContain("beforeQuit")
    })

    it("loads the updater only in a build that updates itself, and shuts down as quitting does before installing", async () => {
      const main = await read("main/index.js")
      const preload = await read("preload/index.cjs")

      // The decision itself is covered in ./updates/updater.test.ts.
      expect(main).toContain("updatePlan(")
      expect(main).toContain('await import("electron-updater")')
      expect(preload).toContain("novadeck:update-offer")
      expect(preload).toContain("novadeck:open-update-page")
      expect(preload).toContain("novadeck:set-update-channel")
      // electron-builder's portable Windows target is not shipped, and its variable is not read.
      expect(main).not.toContain("PORTABLE_EXECUTABLE_DIR")
    })

    it("takes the single-instance lock before anything starts, and brings the window forward for a second launch", async () => {
      const main = await read("main/index.js")

      expect(main).toContain("requestSingleInstanceLock()")
      expect(main).toContain('app.on("second-instance"')
      expect(main.indexOf("requestSingleInstanceLock()")).toBeLessThan(main.indexOf("whenReady()"))
      // A second launch says which data folder is taken before it quits.
      const refusal = main.slice(main.indexOf("if (!primaryInstance)"))
      expect(refusal.indexOf("console.error(")).toBeGreaterThan(-1)
      expect(refusal.indexOf("console.error(")).toBeLessThan(refusal.indexOf("app.exit(0)"))
      expect(refusal.slice(0, refusal.indexOf("app.exit(0)"))).toContain('getPath("userData")')
    })

    it("starts the installed AppImage as a detached child after letting go of the lock, never through app.relaunch", async () => {
      const main = await read("main/index.js")

      expect(main).toContain("releaseLock: () => app.releaseSingleInstanceLock()")
      // Exits through the helper that logs the launch's end first.
      // The bundler may rename `exitApp` where a module is handed it.
      expect(main).toMatch(/exit: \(\) => exitApp\d*\(0\)/u)
      expect(main).toContain('import { execFile, spawn } from "node:child_process"')
      // The lock goes first so the child can take it; the child is let go of before this one
      // exits. The bundler may rename `spawn`.
      expect(main).toMatch(
        /releaseLock\(\);[\s\S]*?spawn\d*\(file, args, \{\s*detached: true,\s*stdio: "ignore"[\s\S]*?child\.unref\(\);\s*exit\(\);/u,
      )
      // Electron's relaunch hands the child no-new-privileges, which stops an AppImage from
      // mounting; only macOS and Windows use it, with the executable alone.
      expect(main).not.toContain("args: []")
      // A connection-settings restart uses the same AppImage helper on Linux. An unpacked
      // build, macOS and Windows can relaunch directly after the normal shutdown.
      expect(main).toContain("copies.startInstalledImage(process.env.APPIMAGE, process.pid)")
      expect(main.match(/app\.relaunch\(/gu)).toHaveLength(3)
    })

    it("opens the kept windows for a second launch when the app has none, as on macOS", async () => {
      const main = await read("main/index.js")
      const handler = main.slice(main.indexOf('app.on("second-instance"'))

      expect(handler.slice(0, handler.indexOf("\n});"))).toMatch(
        /bringForward\(window\);\s*else if \(server && !quitting\.stopping\) openFirstWindows\(server\.origin, savedWindows\.current\(\)\);\s*if \(process\.platform === "darwin"\) app\.focus\(\{ steal: true \}\)/u,
      )
    })

    it("opens the launch's records before it waits on anything, and ends them on every exit", async () => {
      const main = await read("main/index.js")
      const opened = main.indexOf("openSession(")
      expect(opened).toBeGreaterThan(-1)
      // Before the app is ready, and before the launch, whose first await comes early.
      expect(opened).toBeLessThan(main.indexOf("app.whenReady()"))
      expect(opened).toBeLessThan(main.indexOf("const launch = async"))
      // app.exit skips Node's exit event, so nothing calls it but the helper that logs the end.
      expect(main.match(/app\.exit\(/g)).toHaveLength(2)
    })

    it("reads installed versions with the environment the installed copy gets", async () => {
      const main = await read("main/index.js")

      expect(main).toMatch(
        /extractWithProcess\(installedEnvironment\(process\.env, appImageMounts\(\)\)\)/u,
      )
    })

    it("tells a portable copy of a newer installed one before the runner starts, and offers the install to the page", async () => {
      const main = await read("main/index.js")
      const preload = await read("preload/index.cjs")

      expect(main).toContain("await leaveForNewerInstalled(")
      const leaves = main.indexOf("await portableCopies.leaveForNewer(portable)")
      expect(leaves).toBeGreaterThan(-1)
      expect(leaves).toBeLessThan(main.indexOf("runner = startRunner("))
      // The signature is left out, so macOS never waits for codesign to open its window.
      expect(main).toMatch(
        /known = await build\.unsignedBuild\(\);\s*const portable = portableOf\(\{ \.\.\.known/u,
      )
      expect(main).not.toMatch(/portableOf\(await (?:build\.)?updateBuild\(\)\)/u)
      expect(main).toContain("registerPortableIpc(")
      expect(preload).toContain("novadeck:portable")
      expect(preload).toContain("novadeck:install-app")
      expect(preload).not.toContain("novadeck:open-installed")
    })

    it("copies to Applications only when the page asks to install, never quitting or relaunching for it, and opens release pages only from app-update.yml", async () => {
      const main = await read("main/index.js")

      // Linux's Ctrl+Q and Quit item mark the quit as the person's before quitting.
      expect(main).toContain("linuxMenu(")
      expect(main).toContain("Menu.setApplicationMenu")
      // Electron's move always quits and relaunches, which a portable copy must not do.
      expect(main).not.toContain("moveToApplicationsFolder")
      expect(main).toContain("isInApplicationsFolder")
      // No launch-time modal asks; the copy is the install of a portable copy.
      expect(main).not.toContain("Move Novadeck to your Applications folder?")
      expect(main).toMatch(/process\.platform === "darwin"\s*\? installMacBundle\(/u)
      expect(main).toContain("/usr/bin/ditto")
      expect(main).toContain("com.apple.quarantine")
      expect(main).toContain('"app-update.yml"')
      expect(main).not.toContain("novadeck-org/novadeck/releases/tag")
    })

    it("installs on Windows from a setup run while the app keeps running, detached and never through the shell", async () => {
      const main = await read("main/index.js")

      expect(main).toContain("installWindowsSetup(")
      expect(main).toContain("releaseLatestUrl(")
      expect(main).toContain("runSetup(")
      // Only a copy the installer did not make is portable, which the launch checks.
      expect(main).toContain("windowsInstalled")
      // The setup is never opened through the shell, which would apply SmartScreen. Only the
      // data folder is, for the person to look at.
      expect(main).not.toMatch(/shell\.openPath\((?!app\.getPath\("userData"\))/u)
      // The Windows copy, unlike Linux's, lets go of the lock inside startDetached.
      expect(main).toContain("startWindowsCopy")
      // Downloads go through Electron's network stack, which honours the system proxy.
      expect(main).toContain("net.fetch(")
    })

    it("opens windows on the page's last ground and follows its appearance", async () => {
      const main = await read("main/index.js")
      const preload = await read("preload/index.cjs")

      expect(main).toContain("appearance.json")
      // How launch restores the kept scheme is covered in ./window/appearance.test.ts.
      expect(main).toContain("restore(nativeTheme)")
      expect(main).toContain("nativeTheme.themeSource")
      expect(main).toContain("setBackgroundColor")
      expect(main).toContain("appearance.current()?.ground")
      expect(preload).toContain("novadeck:appearance")
      expect(preload).toContain("showAppearance")
    })

    it("tells the app's page of the requests a page in its view sees fail", async () => {
      const main = await read("main/index.js")
      const preload = await read("preload/index.cjs")

      // What it reports and skips is covered in the viewers' browser/host.test.ts.
      expect(main).toContain("watchPageRequests(")
      expect(main).toContain("novadeck:page-request")
      expect(preload).toContain("novadeck:page-request")
    })

    it("opens a sidebar panel's window only for the app page's main frame, with none of its powers", async () => {
      const main = await read("main/index.js")

      // The app window's handler allows a panel's window alone; anything else is denied, a
      // web address after it goes to the system's browser. Which requests, where the window
      // goes and how it lives are covered in ./window/panel-windows.test.ts.
      expect(main).toMatch(
        /setWindowOpenHandler\(\(details\) => \{\s*const panel = panels\d*\.request\(window, details\);\s*if \(panel\) return \{ action: "allow", overrideBrowserWindowOptions: panel \};\s*openOutside\(details\.url\);\s*return \{ action: "deny" \};\s*\}\);\s*panels\d*\.host\(window\);/u,
      )
      // Its features may name its place and size alone: any other would set a native option.
      expect(main).toMatch(
        /url === "about:blank" && railPanels\.some\([^;]*\? requestedBounds\(features\) : void 0;/u,
      )
      // Opened from anything but the app page's main frame, it loads and opens nothing and is
      // destroyed before it shows.
      expect(main).toMatch(
        /if \(frame !== opener\.webContents\.mainFrame \|\| !isAppPage\d*\(frame\.url\)\) \{\s*contents\.setWindowOpenHandler\(\(\) => \(\{ action: "deny" \}\)\);\s*contents\.on\("will-navigate", \(event\) => event\.preventDefault\(\)\);\s*setImmediate\(\(\) => \{\s*if \(!panel\.isDestroyed\(\)\) panel\.destroy\(\);\s*\}\);\s*return;\s*\}/u,
      )
      const options = main.slice(
        main.indexOf("const panelWindowOptions = "),
        main.indexOf("const panelWindows = "),
      )
      expect(options).toMatch(
        /show: false,[\s\S]*webPreferences: \{\s*contextIsolation: true,\s*nodeIntegration: false,\s*nodeIntegrationInSubFrames: false,\s*nodeIntegrationInWorker: false,\s*sandbox: true,\s*webSecurity: true,\s*webviewTag: false,\s*zoomFactor\s*\}/u,
      )
      expect(options).not.toContain("preload")
      // Whatever a feature could set to hide it, cover others or keep it open is pinned too.
      for (const pinned of [
        "frame: true",
        "transparent: false",
        "opacity: 1",
        "focusable: true",
        "alwaysOnTop: false",
        "skipTaskbar: false",
        "fullscreenable: true",
        "simpleFullscreen: false",
        "kiosk: false",
        "closable: true",
      ])
        expect(options).toContain(pinned)
      // It loads and opens nothing itself, and goes with its opener's page.
      const start = main.indexOf("const adopt = ")
      const adopt = main.slice(start, main.indexOf("const closeAll = ", start))
      expect(adopt).toMatch(
        /contents\.setWindowOpenHandler\(\(\{ url \}\) => \{\s*outside\(url\);\s*return \{ action: "deny" \};\s*\}\)/u,
      )
      expect(adopt).toContain('contents.on("will-navigate", (event) => event.preventDefault())')
      expect(adopt).toContain("setBackgroundThrottling(false)")
      expect(main).toContain('opener.on("closed", () => closeAll(opener))')
      expect(main).toContain("panels.followDisplays()")
      // Its page may write to the clipboard and nothing else; which frames is covered in
      // ./window/permissions.test.ts.
      expect(main).toMatch(
        /limitPermissions\(\s*session\.defaultSession,\s*isAppPage,\s*panels\.isPage,/u,
      )
      // The page hears of its window's focus with its panel windows', settled.
      expect(main).toMatch(/panels\d*\.watchFocus\(window\);/u)
      expect(main).toContain("request: panels.tellFocus")
    })

    it("blocks renderer navigation and denies permissions but the app page's clipboard and microphone", async () => {
      const main = await read("main/index.js")

      expect(main).toContain('webContents.on("will-navigate"')
      expect(main).toContain("setPermissionCheckHandler")
      expect(main).toContain("setPermissionRequestHandler")
      // Which frames get the clipboard and the microphone is covered in ./window/permissions.test.ts.
      expect(main).toContain("limitPermissions(")
      expect(main).toContain("session.defaultSession")
      expect(main).toContain('askForMediaAccess("microphone")')
    })
  })
})
