import { describe, expect, it } from "vitest"

import { needsResolution, resolutionText, type SettlementPlayer } from "./settlement"

const base = {
  resolution: null,
  closingBalance: 0,
  received: 0,
  paid: 0,
  note: null,
} as unknown as SettlementPlayer

describe("needsResolution", () => {
  it("counts only unresolved players who ended with points in favor", () => {
    expect(needsResolution({ resolution: null, closingBalance: 20 })).toBe(true)
    expect(needsResolution({ resolution: null, closingBalance: -20 })).toBe(false)
    expect(needsResolution({ resolution: null, closingBalance: 0 })).toBe(false)
    expect(needsResolution({ resolution: "paid_out", closingBalance: 20 })).toBe(false)
  })
})

describe("resolutionText", () => {
  it("words resolutions as points", () => {
    expect(resolutionText({ ...base, resolution: "paid_in", received: 60 })).toBe("Entregó 60 PTS")
    expect(resolutionText({ ...base, resolution: "play" })).toBe("Deja sus puntos para jugar")
  })
})
