"use client"

import * as React from "react"

import { signedMoney } from "@/lib/round-draft/balance"
import { formatMoney } from "@/lib/rounds"

// How the balance dialog names amounts. In the live game (/active-round) the
// player's balance is shown as points, "20 PTS", and the words follow ("Puntos
// a favor", "Puntos a agregar"); /players and the settlement keep dollars.
// Only the display changes: the values and what is stored are the same.

export type AmountUnit = "money" | "points"

const AmountUnitContext = React.createContext<AmountUnit>("points")

export function AmountUnitProvider({
  unit,
  children,
}: {
  unit: AmountUnit
  children: React.ReactNode
}) {
  return (
    <AmountUnitContext.Provider value={unit}>
      {children}
    </AmountUnitContext.Provider>
  )
}

/** "20 PTS", "12.50 PTS". */
export function formatPoints(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(2)} PTS`
}

/** "-30 PTS", "+50 PTS", "0 PTS". */
export function signedPoints(value: number): string {
  if (value < 0) return `-${formatPoints(-value)}`
  if (value > 0) return `+${formatPoints(value)}`
  return formatPoints(0)
}

export interface AmountFormat {
  points: boolean
  /** An unsigned amount: "20 PTS". */
  format: (value: number) => string
  /** A signed balance: "+20 PTS". */
  signed: (value: number) => string
}

const MONEY: AmountFormat = {
  points: false,
  format: formatMoney,
  signed: signedMoney,
}
const POINTS: AmountFormat = {
  points: true,
  format: formatPoints,
  signed: signedPoints,
}

export function useAmountFormat(): AmountFormat {
  return React.useContext(AmountUnitContext) === "points" ? POINTS : MONEY
}
