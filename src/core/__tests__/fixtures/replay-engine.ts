// A real engine that does not repeat itself. Searches are limited by nodes and start from
// `ucinewgame`, so the same commands always give the same lines (pool-size.test.ts checks it with
// real searches). Tests about everything around the engine can therefore share its answers: the
// first search of each position is real and recorded, the next ones replay its lines.
// Do not use it to test the engine, the pool or anything that depends on time.
import type { UciTransport } from "../../uci";

export type Recording = Map<string, string[]>;

export function replayTransport(engine: UciTransport, build: string, recording: Recording): UciTransport {
  let deliver: ((line: string) => void) | undefined;
  let options: string[] = [];
  /** The searches since `ucinewgame`: the next one depends on them through the hash. */
  let game: string[] = [];
  let position = "";
  /** Commands of replayed searches, which the engine has not seen. */
  let skipped: string[] = [];
  /** Real searches whose answer nobody waits for: they only bring the engine up to date. */
  let silent = 0;
  let pending: { key: string; lines: string[] } | undefined;
  let ended = false;
  engine.onLine((line) => {
    if (silent) {
      if (line.startsWith("bestmove")) silent--;
      return;
    }
    if (pending) {
      pending.lines.push(line);
      if (line.startsWith("bestmove")) {
        recording.set(pending.key, pending.lines);
        pending = undefined;
      }
    }
    deliver?.(line);
  });
  return {
    send(cmd) {
      if (cmd.startsWith("setoption ")) {
        const name = cmd.split(" value ")[0];
        options = [...options.filter((o) => o.split(" value ")[0] !== name), cmd].sort();
        if (skipped.length) skipped.push(cmd);
        else engine.send(cmd);
      } else if (cmd === "ucinewgame") {
        for (const c of skipped) if (c.startsWith("setoption ")) engine.send(c);
        skipped = [];
        game = [];
        engine.send(cmd);
      } else if (cmd.startsWith("position ")) position = cmd;
      else if (cmd.startsWith("go ")) {
        game.push(JSON.stringify([options, position, cmd]));
        const key = JSON.stringify([build, game]);
        const known = recording.get(key);
        if (known) {
          skipped.push(position, cmd);
          setImmediate(() => {
            if (!ended) for (const line of known) deliver?.(line);
          });
          return;
        }
        silent = skipped.filter((c) => c.startsWith("go ")).length;
        for (const c of skipped) engine.send(c);
        skipped = [];
        pending = { key, lines: [] };
        engine.send(position);
        engine.send(cmd);
      } else engine.send(cmd);
    },
    onLine: (cb) => void (deliver = cb),
    onError: (cb) => engine.onError?.(cb),
    terminate() {
      ended = true;
      engine.terminate();
    },
  };
}
