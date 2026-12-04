"use client"

import * as React from "react"

import {
  AmountField,
  BalanceCard,
  FieldSection,
  FormMessage,
  NotesField,
  PanelBody,
  QuickAmounts,
  SelectField,
  SummaryFooter,
  SummaryRows,
} from "@/components/balance-dialog-parts"
import { AmountUnitProvider, useAmountFormat } from "@/components/amount-unit"
import { ConfirmMovementDialog } from "@/components/confirm-movement-dialog"
import { LastNoteNotice, useLastNote } from "@/components/last-note"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { runOnce } from "@/lib/run-once"

export type MovementDirection = "in" | "out"

export interface MovementValues {
  amount: number
  note: string | null
  /** One per dialog opening: a double click records the move once. */
  requestId: string
  /** The player's missing name / nickname, typed in the settlement's
   *  dialog (uppercase): saved to the player before the move, never over
   *  one the player already has. */
  missingNames?: { name?: string; nickname?: string }
}

// A cash move asks only for the amount and a note: no bank, payment method,
// payout type or contact (items 1.1, 1.2: data security). The player's last
// note shows in the form and in the confirmation (item 1.4).
export interface MovementPlayer {
  /** Reads the player's last note. */
  id: number
  name: string
  /** Shown in the settlement's dialog; "" = missing, asked there. */
  nickname?: string
  balance: number
}

const PRESET_AMOUNTS = [10, 20, 50, 100, 200]

/** The full balance the move would settle, or "" when it goes the other way. */
function suggestedAmount(
  direction: MovementDirection,
  balance: number
): string {
  if (direction === "in" && balance < 0) return String(-balance)
  if (direction === "out" && balance > 0) return String(balance)
  return ""
}

// The state of "Sumar puntos" / "Restar puntos", shared by the /players
// panel (AccountMovementForm, worded Sumar / Restar) and the wide settlement
// dialog. `withTags`:
// the form asks for the player's missing name / nickname.
function useMovementForm({
  direction,
  player,
  withTags,
  onConfirm,
  onDone,
}: {
  direction: MovementDirection
  player: MovementPlayer
  withTags: boolean
  onConfirm: (values: MovementValues) => Promise<boolean>
  onDone: () => void
}) {
  const [amount, setAmount] = React.useState(() =>
    suggestedAmount(direction, player.balance)
  )
  const [note, setNote] = React.useState("")
  const lastNote = useLastNote(player.id)
  // Only for what the player lacks; what they have is shown, not edited.
  const knownName = player.name.trim()
  const knownNickname = (player.nickname ?? "").trim()
  const [nameInput, setNameInput] = React.useState("")
  const [nicknameInput, setNicknameInput] = React.useState("")
  const [requestId] = React.useState(() => crypto.randomUUID())
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false)
  const [isPending, startTransition] = React.useTransition()
  const inFlight = React.useRef(false)

  const parsedAmount = Number.parseFloat(amount)
  const isValid = Number.isFinite(parsedAmount) && parsedAmount > 0
  const balanceAfter = isValid
    ? player.balance + (direction === "in" ? parsedAmount : -parsedAmount)
    : player.balance
  const leavesOwing = direction === "out" && isValid && balanceAfter < 0
  const typedName = knownName ? "" : nameInput.trim().toUpperCase()
  const typedNickname = knownNickname ? "" : nicknameInput.trim().toUpperCase()
  const missingNames =
    withTags && (typedName || typedNickname)
      ? {
          ...(typedName ? { name: typedName } : {}),
          ...(typedNickname ? { nickname: typedNickname } : {}),
        }
      : null

  // The form's button opens the confirmation; confirming records the move.
  function handleConfirm() {
    if (!isValid || isPending || inFlight.current) return
    startTransition(() =>
      runOnce(inFlight, async () => {
        try {
          const saved = await onConfirm({
            amount: parsedAmount,
            note: note.trim() || null,
            requestId,
            ...(missingNames ? { missingNames } : {}),
          })
          if (saved) onDone()
        } finally {
          setIsConfirmOpen(false)
        }
      })
    )
  }

  const confirmation = isValid ? (
    <ConfirmMovementDialog
      open={isConfirmOpen}
      onOpenChange={setIsConfirmOpen}
      kind={
        withTags
          ? direction === "in"
            ? "receive"
            : "payout"
          : direction === "in"
            ? "add"
            : "subtract"
      }
      amount={parsedAmount}
      playerName={knownName || typedName || player.name}
      playerNickname={knownNickname || typedNickname}
      onConfirm={handleConfirm}
      pending={isPending}
    />
  ) : null

  return {
    amount,
    setAmount,
    parsedAmount,
    note,
    setNote,
    lastNote,
    knownName,
    knownNickname,
    nameInput,
    setNameInput,
    nicknameInput,
    setNicknameInput,
    isValid,
    isPending,
    balanceAfter,
    leavesOwing,
    openConfirm: () => setIsConfirmOpen(true),
    confirmation,
  }
}

type MovementForm = ReturnType<typeof useMovementForm>

function AmountFields({ form }: { form: MovementForm }) {
  const unit = useAmountFormat()
  return (
    <>
      <AmountField
        label={unit.points ? "Puntos" : "Monto"}
        value={form.amount}
        onChange={form.setAmount}
        step={0.01}
      />
      <QuickAmounts
        options={PRESET_AMOUNTS.map((p) => ({
          label: unit.format(p),
          amount: p,
        }))}
        current={form.parsedAmount}
        onPick={(value) => form.setAmount(String(value))}
      />
    </>
  )
}

function Warnings({ form }: { form: MovementForm }) {
  const unit = useAmountFormat()
  if (form.leavesOwing)
    return (
      <FormMessage tone="destructive">
        {`La resta es mayor a ${unit.points ? "sus puntos" : "su saldo"} a favor: quedará en contra: ${unit.format(-form.balanceAfter)}.`}
      </FormMessage>
    )
  return null
}

// "Sumar puntos" (the player hands in points) and "Restar puntos" (the points
// pays the player) as a panel of the balance dialog in /players. Opens with
// the full balance, editable for a partial payment. Payouts have no limit: a
// warning shows when one leaves the player owing.
export function AccountMovementForm({
  direction,
  player,
  showBalance = true,
  onConfirm,
  onDone,
}: {
  direction: MovementDirection
  player: MovementPlayer
  /** Draw the balance card; false inside the balance dialog, which has its own. */
  showBalance?: boolean
  /** Resolves true when saved; the dialog closes then. */
  onConfirm: (values: MovementValues) => Promise<boolean>
  /** The move was saved: the dialog closes. */
  onDone: () => void
}) {
  const unit = useAmountFormat()
  const form = useMovementForm({
    direction,
    player,
    withTags: false,
    onConfirm,
    onDone,
  })

  return (
    <PanelBody>
      {showBalance && <BalanceCard balance={player.balance} />}
      <AmountFields form={form} />

      <LastNoteNotice note={form.lastNote} />
      <NotesField
        id="movement-note"
        value={form.note}
        onChange={form.setNote}
      />

      {form.isValid ? (
        <SummaryRows
          tone={form.leavesOwing ? "destructive" : "default"}
          rows={[
            {
              label: unit.points ? "Puntos actuales" : "Saldo actual",
              value: unit.signed(player.balance),
            },
            {
              label: direction === "in" ? "Sumar" : "Restar",
              value: `${direction === "in" ? "+" : "-"}${unit.format(form.parsedAmount)}`,
            },
          ]}
          total={{
            label: unit.points ? "Puntos finales" : "Saldo final",
            value: unit.signed(form.balanceAfter),
          }}
        />
      ) : (
        <FormMessage>
          {unit.points ? "Ingresa los puntos." : "Ingresa el monto."}
        </FormMessage>
      )}
      {form.leavesOwing && (
        <FormMessage tone="destructive">
          {`La resta es mayor a ${unit.points ? "sus puntos" : "su saldo"} a favor: quedará en contra: ${unit.format(-form.balanceAfter)}.`}
        </FormMessage>
      )}

      <Button
        className="w-full rounded-xl"
        size="lg"
        loading={form.isPending}
        disabled={!form.isValid}
        onClick={form.openConfirm}
      >
        {direction === "in" ? "Sumar puntos" : "Restar puntos"}
      </Button>

      {form.confirmation}
    </PanelBody>
  )
}

/** "Nombre" / "Nickname" of the player: what they have is shown read-only;
 *  a missing one is an input (uppercase as typed) that fills the player. */
function PlayerNameField({
  id,
  label,
  known,
  value,
  maxLength,
  onChange,
}: {
  id: string
  label: string
  /** The player's value; "" when missing. */
  known: string
  value: string
  maxLength: number
  onChange: (value: string) => void
}) {
  return (
    <SelectField label={known ? label : `${label} (falta)`} htmlFor={id}>
      {known ? (
        <Input
          id={id}
          value={known}
          readOnly
          tabIndex={-1}
          className="bg-muted/60 text-muted-foreground"
        />
      ) : (
        <Input
          id={id}
          value={value}
          maxLength={maxLength}
          autoComplete="off"
          placeholder={`Escribe el ${label.toLowerCase()}`}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
        />
      )}
    </SelectField>
  )
}

// The settlement's "Sumar puntos" / "Restar puntos": a wide dialog (canvas
// "Opción B · Destinatario + Puntos"). Left, who: the balance, the player's
// name and nickname (read-only; a missing one is asked and saved to the
// player) and their last note. Right, the payment: amount and notes.
// A sticky footer shows before → after and confirms. Stacks on narrow screens.
export function AccountMovementDialog({
  open,
  onOpenChange,
  direction,
  player,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  direction: MovementDirection
  player: MovementPlayer
  /** Resolves true when saved; the dialog closes then. */
  onConfirm: (values: MovementValues) => Promise<boolean>
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:w-full sm:max-w-[860px]">
        <DialogHeader className="border-b border-dashed px-6 pt-5 pb-4">
          <DialogTitle className="text-lg">
            {direction === "in" ? "Sumar puntos" : "Restar puntos"} ·{" "}
            {player.name}
          </DialogTitle>
          <DialogDescription>
            {direction === "in"
              ? "El jugador entrega puntos."
              : "Se le entregan puntos al jugador."}
          </DialogDescription>
        </DialogHeader>
        {/* The settlement's dialog speaks in points ("20 PTS"). */}
        <AmountUnitProvider unit="points">
          <MovementDialogBody
            direction={direction}
            player={player}
            onConfirm={onConfirm}
            onDone={() => onOpenChange(false)}
          />
        </AmountUnitProvider>
      </DialogContent>
    </Dialog>
  )
}

function MovementDialogBody({
  direction,
  player,
  onConfirm,
  onDone,
}: {
  direction: MovementDirection
  player: MovementPlayer
  onConfirm: (values: MovementValues) => Promise<boolean>
  onDone: () => void
}) {
  const unit = useAmountFormat()
  const form = useMovementForm({
    direction,
    player,
    withTags: true,
    onConfirm,
    onDone,
  })
  const sign = direction === "in" ? "+" : "−"

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto sm:grid sm:grid-cols-[300px_minmax(0,1fr)]">
        <FieldSection
          title={direction === "out" ? "Destinatario" : "Jugador"}
          className="border-b px-5 py-4 sm:border-r sm:border-b-0 sm:px-6"
        >
          <BalanceCard balance={player.balance} compact />
          <PlayerNameField
            id="movement-player-name"
            label="Nombre"
            known={form.knownName}
            value={form.nameInput}
            maxLength={100}
            onChange={form.setNameInput}
          />
          <PlayerNameField
            id="movement-player-nickname"
            label="Nickname"
            known={form.knownNickname}
            value={form.nicknameInput}
            maxLength={50}
            onChange={form.setNicknameInput}
          />
          <LastNoteNotice note={form.lastNote} />
        </FieldSection>

        <FieldSection
          title={direction === "out" ? "Restar" : "Sumar"}
          className="px-5 py-4 sm:px-6"
        >
          <AmountFields form={form} />
          <NotesField
            id="movement-note"
            value={form.note}
            onChange={form.setNote}
          />
          <Warnings form={form} />
        </FieldSection>
      </div>

      <SummaryFooter
        tone={form.leavesOwing ? "destructive" : "default"}
        items={[
          {
            label: unit.points ? "Puntos actuales" : "Saldo actual",
            value: unit.signed(player.balance),
          },
          {
            label: direction === "in" ? "Sumar" : "Restar",
            value: form.isValid
              ? `${sign}${unit.format(form.parsedAmount)}`
              : "—",
          },
          {
            label: unit.points ? "Puntos finales" : "Saldo final",
            value: unit.signed(form.balanceAfter),
            strong: true,
          },
        ]}
        action={
          <Button
            size="lg"
            className="h-11 rounded-full px-8"
            loading={form.isPending}
        disabled={!form.isValid}
            onClick={form.openConfirm}
          >
            {direction === "in" ? "Sumar puntos" : "Restar puntos"}
          </Button>
        }
      />

      {form.confirmation}
    </>
  )
}
