// Import this from scripts that keep every core busy for minutes: it lowers the priority of the
// process, and of the engines it starts, so tests, the browser and other threads go first. With a
// free machine the script is as fast as before. Results do not change: searches are fixed by
// nodes, not by time. Never import it from benchmarks.
import os from "node:os";

const NICE = 10;
if (os.getPriority() < NICE) os.setPriority(NICE);
