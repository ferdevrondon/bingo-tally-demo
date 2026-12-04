"use client"

import * as React from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  HandIcon,
  PlayIcon,
  RepeatIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { toast } from "sonner"

import {
  GameSetupStepper,
  type GameSetupStep,
} from "@/components/game-setup-stepper"
import {
  newEditorBlock,
  RoundPatternEditor,
  type EditorBlock,
} from "@/components/round-pattern-editor"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { accountStatusText } from "@/lib/accounts"
import type { StartAlerts } from "@/lib/data/account-actions"
import { GAME_ACTION_ERROR_MESSAGES } from "@/lib/data/game-action-result"
import { startGameSession } from "@/lib/data/game-session-actions"
import { balanceLabel } from "@/lib/round-draft/balance"
import {
  applyShortcut,
  PATTERN_SHORTCUTS,
  type RoundMode,
} from "@/lib/round-pattern"
import { formatMoney, type Round } from "@/lib/rounds"
import { cn } from "@/lib/utils"

// /start-game: the first steps of "Iniciar jornada", on screen instead of in
// dialogs. ① Tipo de jornada (Manual / Automática) → ② Patrón de rondas (only
// in Automática) → ③ Cartones y jugadores, which is /new-game. The step is in
// `?step=` (pushed with the History API, so the browser's back button works);
// nothing is written until "Iniciar jornada".

const MODE_OPTIONS: {
  mode: RoundMode
  title: string
  description: string
  icon: typeof HandIcon
}[] = [
  {
    mode: "manual",
    title: "Manual",
    description: "Eliges la siguiente ronda al cerrar cada una, como siempre.",
    icon: HandIcon,
  },
  {
    mode: "auto",
    title: "Automática",
    description:
      "Armas un patrón de rondas que se repite hasta terminar la jornada. Al cerrar cada ronda solo confirmas la siguiente.",
    icon: RepeatIcon,
  },
]

/** The starting pattern: 1 Especial · 1 Regular when the catalog has both,
 *  else its first round once. */
function initialBlocks(templates: Round[]): EditorBlock[] {
  const shortcut = PATTERN_SHORTCUTS.find((s) => s.id === "1E1R")
  const blocks = shortcut ? applyShortcut(shortcut, templates) : null
  if (blocks) return blocks.map(newEditorBlock)
  return templates[0]
    ? [newEditorBlock({ roundTemplateId: templates[0].id, repeatCount: 1 })]
    : []
}

function SummaryTile({
  title,
  count,
  details,
  href,
  linkLabel,
}: {
  title: string
  count: number
  details: React.ReactNode
  href: string
  linkLabel: string
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-background p-3">
      <span className="text-sm font-medium">{title}</span>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-3xl font-semibold tabular-nums">{count}</span>
        <span className="flex flex-col text-sm text-muted-foreground">
          {details}
        </span>
      </div>
      <Link
        href={href}
        className="flex min-h-11 w-fit items-center text-sm text-primary underline-offset-4 hover:underline"
      >
        {linkLabel}
      </Link>
    </div>
  )
}

function StartAlertsNotice({ alerts }: { alerts: StartAlerts }) {
  const [open, setOpen] = React.useState(false)
  const detailId = React.useId()
  const { players, openSettlements } = alerts
  if (players.length === 0 && openSettlements.length === 0) return null

  const unresolved = openSettlements.reduce((sum, s) => sum + s.unresolved, 0)
  const owed = players.reduce((sum, p) => sum + Math.min(p.balance, 0), 0)
  const inFavor = players.reduce((sum, p) => sum + Math.max(p.balance, 0), 0)
  // Debts first (largest first), then the positive balances (largest first).
  const sortedPlayers = [...players].sort((a, b) => {
    if (a.balance < 0 !== b.balance < 0) return a.balance < 0 ? -1 : 1
    return Math.abs(b.balance) - Math.abs(a.balance)
  })

  return (
    <section
      aria-labelledby={`${detailId}-title`}
      className="flex flex-col gap-3 rounded-xl border bg-background p-4"
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <TriangleAlertIcon
          aria-hidden
          className="size-4 shrink-0 text-warning"
        />
        <span id={`${detailId}-title`} className="font-semibold">
          Antes de empezar
        </span>
        <span className="text-muted-foreground">
          Hay pendientes de jornadas anteriores. Puedes iniciar igual.
        </span>
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {openSettlements.length > 0 && (
          <SummaryTile
            title="Liquidaciones abiertas"
            count={openSettlements.length}
            details={
              <span>
                {openSettlements.length === 1 ? "jornada" : "jornadas"} ·{" "}
                <span className="tabular-nums">{unresolved}</span> por resolver
              </span>
            }
            href="/settlement"
            linkLabel="Ir a liquidaciones"
          />
        )}
        {players.length > 0 && (
          <SummaryTile
            title="Jugadores con puntos pendientes"
            count={players.length}
            details={
              <>
                {owed < 0 && (
                  <span className="font-medium text-destructive tabular-nums">
                    En contra {formatMoney(-owed)}
                  </span>
                )}
                {inFavor > 0 && (
                  <span className="font-medium text-success tabular-nums">
                    A favor {formatMoney(inFavor)}
                  </span>
                )}
              </>
            }
            href="/players"
            linkLabel="Ver jugadores"
          />
        )}
      </div>

      <Button
        type="button"
        variant="outline"
        className="min-h-11 w-full gap-2"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Ocultar detalle" : "Ver detalle"}
        <ChevronDownIcon
          aria-hidden
          className={cn("size-4 transition-transform", open && "rotate-180")}
        />
      </Button>

      <div id={detailId} hidden={!open} className="grid gap-4 sm:grid-cols-2">
        {openSettlements.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Liquidaciones</span>
            <ul className="flex flex-wrap gap-1.5">
              {openSettlements.map((s) => (
                <li key={s.gameSessionId}>
                  <Link
                    href={`/games/${s.gameSessionId}/settlement`}
                    aria-label={`Jornada #${s.number}, ${s.unresolved} por resolver`}
                    className="inline-flex rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground tabular-nums hover:bg-accent/80"
                  >
                    #{s.number} · {s.unresolved}
                  </Link>
                </li>
              ))}
            </ul>
            <span className="text-xs text-muted-foreground">
              #jornada · jugadores por resolver
            </span>
          </div>
        )}
        {players.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Jugadores</span>
            <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border">
              {sortedPlayers.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <span className="min-w-0 truncate">{p.name}</span>
                  <span className="flex shrink-0 flex-col items-end text-right">
                    <span
                      className={cn(
                        "font-medium tabular-nums",
                        p.balance < 0 ? "text-destructive" : "text-success"
                      )}
                    >
                      {balanceLabel(p.balance)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {accountStatusText(p)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}

function ModeOption({
  option,
  selected,
  onSelect,
}: {
  option: (typeof MODE_OPTIONS)[number]
  selected: boolean
  onSelect: () => void
}) {
  const Icon = option.icon
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "relative flex flex-1 flex-col gap-2 rounded-xl border bg-card p-4 text-left transition-colors outline-none hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50",
        selected && "border-primary bg-primary/5 ring-1 ring-primary"
      )}
    >
      <span className="flex items-center gap-2">
        <span
          className={cn(
            "flex size-9 items-center justify-center rounded-lg",
            selected
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground"
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="text-base font-semibold">{option.title}</span>
        {selected && (
          <CheckIcon
            className="ml-auto size-5 text-primary"
            aria-hidden="true"
          />
        )}
      </span>
      <span className="text-sm text-muted-foreground">
        {option.description}
      </span>
    </button>
  )
}

export function StartGamePage({
  templates,
  alerts,
}: {
  templates: Round[]
  alerts: StartAlerts
}) {
  const searchParams = useSearchParams()
  const step: GameSetupStep =
    searchParams.get("step") === "pattern" ? "pattern" : "mode"
  const [mode, setMode] = React.useState<RoundMode | null>(
    step === "pattern" ? "auto" : null
  )
  const [blocks, setBlocks] = React.useState<EditorBlock[]>(() =>
    initialBlocks(templates)
  )
  const [isPending, startTransition] = React.useTransition()
  // Whether this page pushed `?step=pattern` (then "Atrás" is the browser's back).
  const pushedRef = React.useRef(false)

  // Landing on ?step=pattern means the automatic mode.
  const effectiveMode: RoundMode | null = step === "pattern" ? "auto" : mode

  function goToPattern() {
    pushedRef.current = true
    window.history.pushState(null, "", "?step=pattern")
  }

  function goBack() {
    setMode("auto")
    if (pushedRef.current) {
      pushedRef.current = false
      window.history.back()
    } else {
      window.history.replaceState(null, "", window.location.pathname)
    }
  }

  function start(chosen: RoundMode) {
    startTransition(async () => {
      const result = await startGameSession(
        crypto.randomUUID(),
        chosen === "auto"
          ? {
              mode: "auto",
              pattern: blocks.map(({ roundTemplateId, repeatCount }) => ({
                roundTemplateId,
                repeatCount,
              })),
            }
          : { mode: "manual" }
      )
      // On success the Server Action redirects to /new-game.
      if (!result.ok) toast.error(GAME_ACTION_ERROR_MESSAGES[result.error])
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 lg:px-6">
      <GameSetupStepper mode={effectiveMode} current={step} />

      {step === "mode" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              ¿Cómo quieres jugar esta jornada?
            </CardTitle>
            <CardDescription>
              El tipo de jornada se elige al iniciar y no se cambia después.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div
              role="radiogroup"
              aria-label="Tipo de jornada"
              className="flex flex-col gap-3 sm:flex-row"
            >
              {MODE_OPTIONS.map((option) => (
                <ModeOption
                  key={option.mode}
                  option={option}
                  selected={mode === option.mode}
                  onSelect={() => setMode(option.mode)}
                />
              ))}
            </div>
            <StartAlertsNotice alerts={alerts} />
          </CardContent>
          <CardFooter className="flex justify-between gap-2">
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/" />}
            >
              Cancelar
            </Button>
            {mode === "auto" ? (
              <Button className="gap-2" onClick={goToPattern}>
                Siguiente: patrón de rondas
                <ArrowRightIcon className="size-4" />
              </Button>
            ) : (
              <Button
                className="gap-2"
                loading={isPending}
                disabled={mode === null}
                onClick={() => start("manual")}
              >
                <PlayIcon className="size-4" />
                Iniciar jornada
              </Button>
            )}
          </CardFooter>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Patrón de rondas</CardTitle>
            <CardDescription>
              Arma un ciclo: cada bloque es una ronda y cuántas veces se juega
              seguida. El ciclo se repite hasta terminar la jornada.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {templates.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No hay rondas configuradas.{" "}
                <Link
                  href="/rounds"
                  className="text-primary underline-offset-4 hover:underline"
                >
                  Crea una ronda en Rondas
                </Link>{" "}
                para armar el patrón.
              </p>
            ) : (
              <RoundPatternEditor
                templates={templates}
                blocks={blocks}
                onChange={setBlocks}
              />
            )}
          </CardContent>
          <CardFooter className="flex justify-between gap-2">
            <Button
              variant="outline"
              className="gap-2"
              onClick={goBack}
              disabled={isPending}
            >
              <ArrowLeftIcon className="size-4" />
              Atrás
            </Button>
            <Button
              className="gap-2"
              loading={isPending}
              disabled={blocks.length === 0}
              onClick={() => start("auto")}
            >
              <PlayIcon className="size-4" />
              Iniciar jornada
            </Button>
          </CardFooter>
        </Card>
      )}
    </div>
  )
}
