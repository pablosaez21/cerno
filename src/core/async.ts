// Small promise helpers for the analysis pipeline.

export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (e: Error) => void;
}

export function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  // Someone may stop waiting (another part of the run failed first): not an unhandled rejection.
  promise.catch(() => {});
  return { promise, resolve, reject };
}

export const abortError = () => new DOMException("Aborted", "AbortError");

/** `work`, or an AbortError as soon as the signal aborts: nobody waits for work in flight. */
export async function untilAbort<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return work;
  if (signal.aborted) {
    work.catch(() => {});
    throw abortError();
  }
  const stop = deferred<never>();
  const onAbort = () => stop.reject(abortError());
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    return await Promise.race([work, stop.promise]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}
