/** Runs `action` unless a previous call is still running (`flag.current`).
 *  The flag changes synchronously, so a double click that lands before React
 *  re-renders (and before `isPending` is true) still sends one request.
 *  Returns undefined when the call was ignored. */
export async function runOnce<R>(
  flag: { current: boolean },
  action: () => Promise<R>
): Promise<R | undefined> {
  if (flag.current) return undefined
  flag.current = true
  try {
    return await action()
  } finally {
    flag.current = false
  }
}
