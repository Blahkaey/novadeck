import { WebSocket } from "ws"

import type { Channel } from "./channel.js"
import { positive } from "./limits.js"

/** What guards one `ws` socket, at either end. */
export type SocketGuards = {
  /** Bytes the socket may have waiting to send; past it the socket is ended, not queued. */
  readonly sendBudgetBytes: number
  /** How often the far end is pinged; one that sent nothing since the last ping is dropped. */
  readonly heartbeatMs: number
  /**
   * The network socket under it, where this end has it, as a server does in its upgrade's
   * request: any byte read from it since a ping answers the ping, not only the pong.
   */
  readonly link?: { readonly bytesRead: number }
}

/** A guarded socket as a channel, which `close` closes and `terminate` drops without a word. */
export type GuardedSocket = Channel & { terminate(): void }

/**
 * A channel over a `ws` socket that guards it at its own end, whichever end opened it: a
 * heartbeat (a far end not heard from between one ping and the next is dropped) and a send
 * budget (a far end that can't keep up is dropped rather than queued for). `ended` is told once,
 * at once, as the socket ends for any reason, before a close the far end asked for is answered,
 * so a client that sees its socket close finds its session already released.
 */
export const guardSocket = (
  socket: WebSocket,
  guards: SocketGuards,
  ended: () => void = () => {},
): GuardedSocket => {
  const budget = positive("sendBudgetBytes", guards.sendBudgetBytes)
  const heartbeatMs = positive("heartbeatMs", guards.heartbeatMs)
  socket.binaryType = "arraybuffer"
  let settle: (() => void) | undefined
  const closed = new Promise<void>((resolve) => {
    settle = resolve
  })
  let over = false
  let heartbeat: ReturnType<typeof setInterval> | undefined
  const end = () => {
    if (over) return
    over = true
    clearInterval(heartbeat)
    ended()
    settle?.()
  }
  // ws closes the socket itself on the far end's close frame: end first, then answer it.
  const close = socket.close.bind(socket)
  socket.close = (code, reason) => {
    end()
    close(code, reason)
  }
  const terminate = () => {
    end()
    socket.terminate()
  }
  socket.on("close", end)
  socket.on("error", terminate)
  // The pong waits behind whatever the far end sent before it, which on a slow link can take
  // longer than a heartbeat to arrive while it goes on arriving. So where the network socket
  // is at hand, any byte read since the ping answers it, a part of a message included; else
  // the pong alone does. The first beat only pings.
  let pongs = 0
  socket.on("pong", () => {
    pongs += 1
  })
  const link = guards.link
  const heard = link ? () => link.bytesRead : () => pongs
  let last: number | undefined
  heartbeat = setInterval(() => {
    const now = heard()
    if (now === last) return terminate()
    last = now
    if (socket.readyState === WebSocket.OPEN) socket.ping()
  }, heartbeatMs)
  heartbeat.unref()
  return {
    get open() {
      return !over && socket.readyState === WebSocket.OPEN
    },
    send: (message) => {
      const bytes = typeof message === "string" ? Buffer.byteLength(message) : message.byteLength
      if (socket.bufferedAmount + bytes > budget) return terminate()
      if (socket.readyState === WebSocket.OPEN) socket.send(message)
    },
    // Text arrives as a Buffer, binary as an ArrayBuffer (`binaryType`).
    listen: (receive) =>
      socket.on("message", (data, binary) => receive(binary ? data : data.toString())),
    closed,
    close: () => socket.close(),
    terminate,
  }
}
