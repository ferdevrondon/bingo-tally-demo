import { describe, expect, it } from "vitest"

import {
  findNicknameOwner,
  findSamePlayer,
  offersCreatePlayer,
  playerInputSchema,
  playerMatchesQuery,
} from "./players"

const base = { nickname: "" }

describe("playerInputSchema", () => {
  it("only needs the name", () => {
    expect(playerInputSchema.safeParse({ ...base, name: "ana" }).success).toBe(true)
    expect(playerInputSchema.safeParse({ ...base, name: "  " }).success).toBe(false)
  })

  it("uppercases the name and the nickname", () => {
    const parsed = playerInputSchema.parse({ name: " ana ", nickname: "pepa" })
    expect(parsed).toEqual({ name: "ANA", nickname: "PEPA" })
  })

  it("keeps only the name and the nickname", () => {
    const parsed = playerInputSchema.parse({ name: "ana", nickname: "", email: "a@b.co", bank: "chase" })
    expect(parsed).toEqual({ name: "ANA", nickname: "" })
  })
})

describe("playerMatchesQuery", () => {
  const ana = { name: "MARÍA JOSÉ", nickname: "PEPA" }

  it("ignores case and accents", () => {
    expect(playerMatchesQuery(ana, "maria")).toBe(true)
    expect(playerMatchesQuery(ana, "JOSE")).toBe(true)
  })

  it("matches the nickname too", () => {
    expect(playerMatchesQuery(ana, "pepa")).toBe(true)
  })

  it("matches everyone on an empty search and nobody on a miss", () => {
    expect(playerMatchesQuery(ana, "   ")).toBe(true)
    expect(playerMatchesQuery(ana, "zoe")).toBe(false)
  })
})

describe("quick add player", () => {
  const players = [
    { id: 1, name: "ANA TORRES" },
    { id: 2, name: "JOSÉ PÉREZ" },
  ]

  it("finds the same name ignoring accents, case and extra spaces", () => {
    expect(findSamePlayer("  ana   torres ", players)?.id).toBe(1)
    expect(findSamePlayer("jose perez", players)?.id).toBe(2)
    expect(findSamePlayer("ana", players)).toBeNull()
    expect(findSamePlayer("   ", players)).toBeNull()
  })

  it("offers creating only for a new, non-empty name", () => {
    expect(offersCreatePlayer("ana", players)).toBe(true)
    expect(offersCreatePlayer("Ana Torres", players)).toBe(false)
    expect(offersCreatePlayer("  ", players)).toBe(false)
  })
})

describe("nickname owner", () => {
  const players = [
    { id: 1, name: "ANA", nickname: "ANITA" },
    { id: 2, name: "BETO", nickname: "" },
  ]

  it("finds who already uses a nickname, ignoring case and spaces", () => {
    expect(findNicknameOwner(" anita ", players)?.id).toBe(1)
    expect(findNicknameOwner("BETO", players)).toBeNull()
    expect(findNicknameOwner("", players)).toBeNull()
  })

  it("ignores the player being edited", () => {
    expect(findNicknameOwner("ANITA", players, 1)).toBeNull()
  })
})
