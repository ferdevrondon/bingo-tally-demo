import { describe, expect, it } from "vitest"

import { runOnce } from "./run-once"

describe("runOnce", () => {
  it("ignores a second call made while the first is running", async () => {
    const flag = { current: false }
    let calls = 0
    const action = async () => {
      calls += 1
      await Promise.resolve()
      return "saved"
    }
    const [first, second] = await Promise.all([
      runOnce(flag, action),
      runOnce(flag, action),
    ])
    expect(calls).toBe(1)
    expect(first).toBe("saved")
    expect(second).toBeUndefined()
  })

  it("allows a new call once the first has finished, even after an error", async () => {
    const flag = { current: false }
    await expect(
      runOnce(flag, async () => {
        throw new Error("boom")
      })
    ).rejects.toThrow("boom")
    expect(flag.current).toBe(false)
    expect(await runOnce(flag, async () => 1)).toBe(1)
  })
})
