import type { UciTransport } from "../../engine";

/** A scripted engine: answers the handshake, and each search with what `search` says of its position, command and MultiPV. */
export function scriptedEngine(search: (fen: string, go: string, multiPv: number) => string[], sent: string[] = []): UciTransport {
  let line: (l: string) => void = () => {}, fen = "", multiPv = 1;
  return {
    send(cmd) {
      sent.push(cmd);
      if (cmd.startsWith("position fen ")) fen = cmd.slice(13);
      if (cmd.startsWith("setoption name MultiPV")) multiPv = Number(cmd.split(" ").at(-1));
      const out = cmd === "uci" ? ["uciok"] : cmd === "isready" ? ["readyok"] : cmd.startsWith("go") ? search(fen, cmd, multiPv) : [];
      queueMicrotask(() => out.forEach((l) => line(l)));
    },
    onLine: (f) => void (line = f),
    terminate() {},
  };
}
