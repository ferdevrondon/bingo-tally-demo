import { formatMoney } from "@/lib/rounds"

/** The player's signed balance (business rule B) in words: "Debe 30 PTS",
 *  "A favor 50 PTS" or "Al día". */
export function balanceLabel(balance: number): string {
  if (balance < 0) return ` - En contra ${formatMoney(-balance)}`
  if (balance > 0) return `A favor ${formatMoney(balance)}`
  return "Al día"
}

/** "-30 PTS", "+50 PTS", "0 PTS". */
export function signedMoney(value: number): string {
  if (value < 0) return `-${formatMoney(-value)}`
  if (value > 0) return `+${formatMoney(value)}`
  return formatMoney(0)
}
