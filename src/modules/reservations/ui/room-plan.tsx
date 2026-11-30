'use client';

import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Input } from '@/components/ui/input';
import { t, tDynamic } from '@/lib/i18n';
import { formatCents } from '@/lib/money';
import { formatDay } from '@/lib/time';
import { addDaysTo, daysBetween, weekdayIndex } from '@/lib/time/days';
import type { PlanData, PlanStay } from '../index';
import { moveStayAction, planDataAction, resizeStayAction, type CommandResult } from './actions';
import { ReservationDialog, type DialogInitial, type DialogOptions } from './reservation-dialog';

/** Zoomstufen: Tage im Fenster → Breite einer Tageszelle in Pixeln. */
const ZOOMS = [
  { days: 7, cell: 120, key: 'week' },
  { days: 14, cell: 64, key: 'twoWeeks' },
  { days: 31, cell: 36, key: 'month' },
  { days: 92, cell: 14, key: 'quarter' },
] as const;

const ROW_H = 32;
const LABEL_W = 72;
const EDITABLE = ['inquiry', 'option', 'confirmed'];

const STATUS_CLASS: Record<string, string> = {
  inquiry: 'border border-dashed border-muted bg-white text-foreground',
  option: 'bg-warning-soft text-warning border border-warning/40',
  confirmed: 'bg-[#dfe7ec] text-accent border border-accent/30',
  checked_in: 'bg-success-soft text-success border border-success/40',
  checked_out: 'bg-surface text-muted border border-border',
};

interface Row {
  key: string;
  roomId: string | null;
  label: string;
  active: boolean;
}

/** Nicht zugeteilte Aufenthalte auf möglichst wenige Zeilen verteilen. */
function laneUnassigned(stays: PlanStay[]): PlanStay[][] {
  const lanes: PlanStay[][] = [];
  for (const s of [...stays].sort((a, b) => a.arrival.localeCompare(b.arrival))) {
    const lane = lanes.find((l) => l.every((o) => o.departure <= s.arrival || o.arrival >= s.departure));
    if (lane) lane.push(s);
    else lanes.push([s]);
  }
  return lanes.length ? lanes : [[]];
}

export interface RoomPlanProps {
  initial: PlanData;
  options: DialogOptions;
  canWrite: boolean;
  openNew: boolean;
}

export function RoomPlan(props: RoomPlanProps) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: true } } }));
  return (
    <QueryClientProvider client={client}>
      <Plan {...props} />
    </QueryClientProvider>
  );
}

function Plan({ initial, options, canWrite, openNew }: RoomPlanProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [zoomIndex, setZoomIndex] = useState(1);
  const zoom = ZOOMS[zoomIndex]!;
  const [from, setFrom] = useState(initial.from);
  const to = addDaysTo(from, zoom.days - 1);
  const queryKey = useMemo(() => ['plan', from, to] as const, [from, to]);
  const { data = initial, isFetching } = useQuery({
    queryKey,
    queryFn: () => planDataAction(from, to),
    initialData: from === initial.from && to === initial.to ? initial : undefined,
    placeholderData: (prev) => prev,
  });

  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [dialog, setDialog] = useState<{ open: boolean; initial: DialogInitial }>({
    open: openNew && canWrite,
    initial: { roomId: null, arrival: initial.hotelDate, departure: addDaysTo(initial.hotelDate, 1) },
  });

  const days = useMemo(() => Array.from({ length: zoom.days }, (_, i) => addDaysTo(from, i)), [from, zoom.days]);
  const cell = zoom.cell;
  const width = days.length * cell;

  const unassigned = data.stays.filter((s) => !s.roomId);
  const lanes = laneUnassigned(unassigned);
  const rows: Row[] = [
    ...lanes.map((_, i) => ({ key: `u${i}`, roomId: null, label: i === 0 ? t('reservations.plan.unassigned') : '', active: true })),
    ...data.rooms.map((r) => ({ key: r.id, roomId: r.id, label: r.number, active: r.active })),
  ];
  const rowIndexOfStay = (s: PlanStay) => (s.roomId ? lanes.length + data.rooms.findIndex((r) => r.id === s.roomId) : lanes.findIndex((l) => l.includes(s)));

  const report = useCallback(
    (result: CommandResult) => {
      if (result.ok) setMessage({ tone: 'ok', text: [result.message, ...result.warnings].join(' ') });
      else setMessage({ tone: 'error', text: result.message });
      void queryClient.invalidateQueries({ queryKey: ['plan'] });
    },
    [queryClient],
  );

  /** Optimistisch ändern, Server fragen, bei Fehler zurücknehmen. */
  const applyChange = useCallback(
    async (stayId: string, patch: Partial<PlanStay>, call: () => Promise<CommandResult>) => {
      const previous = queryClient.getQueryData<PlanData>(queryKey);
      if (previous) queryClient.setQueryData<PlanData>(queryKey, { ...previous, stays: previous.stays.map((s) => (s.id === stayId ? { ...s, ...patch } : s)) });
      const result = await call();
      if (!result.ok && previous) queryClient.setQueryData(queryKey, previous);
      report(result);
    },
    [queryClient, queryKey, report],
  );

  // Verschieben per Maus oder Tastatur (dnd-kit)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor));
  // Nach dem Ziehen kein zusätzlicher Klick (sonst öffnete sich die Reservierung).
  const justDragged = useRef(false);
  function onDragEnd(event: DragEndEvent) {
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 100);
    const stay = data.stays.find((s) => s.id === event.active.id);
    if (!stay) return;
    const dayShift = Math.round(event.delta.x / cell);
    const rowShift = Math.round(event.delta.y / ROW_H);
    if (dayShift === 0 && rowShift === 0) return;
    const target = rows[Math.min(rows.length - 1, Math.max(0, rowIndexOfStay(stay) + rowShift))]!;
    const arrival = addDaysTo(stay.arrival, dayShift);
    const length = daysBetween(stay.arrival, stay.departure);
    if (target.roomId === stay.roomId && dayShift === 0) return;
    void applyChange(stay.id, { roomId: target.roomId, arrival, departure: addDaysTo(arrival, length) }, () => moveStayAction(stay.id, { roomId: target.roomId, arrival }));
  }

  // Ziehen am Rand: verlängern/verkürzen
  const [resize, setResize] = useState<{ stayId: string; edge: 'start' | 'end'; startX: number; delta: number } | null>(null);
  function startResize(e: ReactPointerEvent, stay: PlanStay, edge: 'start' | 'end') {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    setResize({ stayId: stay.id, edge, startX, delta: 0 });
    const move = (ev: PointerEvent) => setResize((r) => (r ? { ...r, delta: Math.round((ev.clientX - startX) / cell) } : r));
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const delta = Math.round((ev.clientX - startX) / cell);
      setResize(null);
      if (!delta) return;
      const arrival = edge === 'start' ? addDaysTo(stay.arrival, delta) : stay.arrival;
      const departure = edge === 'end' ? addDaysTo(stay.departure, delta) : stay.departure;
      if (departure <= arrival) return;
      void applyChange(stay.id, { arrival, departure }, () => resizeStayAction(stay.id, { arrival, departure }));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // Zeitraum in freien Zellen markieren → Schnellanlage
  const [selection, setSelection] = useState<{ row: number; start: number; end: number } | null>(null);
  function dayAt(e: ReactPointerEvent | PointerEvent, rowEl: HTMLElement): number {
    const rect = rowEl.getBoundingClientRect();
    return Math.max(0, Math.min(days.length - 1, Math.floor((e.clientX - rect.left) / cell)));
  }
  function startSelect(e: ReactPointerEvent<HTMLDivElement>, rowIndex: number) {
    if (!canWrite || e.button !== 0 || !rows[rowIndex]?.active) return;
    const rowEl = e.currentTarget;
    const start = dayAt(e, rowEl);
    if (days[start]! < data.hotelDate) return;
    const minIndex = Math.max(0, days.indexOf(data.hotelDate));
    let current = { row: rowIndex, start, end: start };
    setSelection(current);
    const move = (ev: PointerEvent) => {
      current = { ...current, end: Math.max(dayAt(ev, rowEl), minIndex) };
      setSelection(current);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const s = current;
      setSelection(null);
      const a = Math.min(s.start, s.end);
      const b = Math.max(s.start, s.end);
      setDialog({ open: true, initial: { roomId: rows[s.row]!.roomId, arrival: days[a]!, departure: addDaysTo(days[b]!, 1) } });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  const shiftBy = zoom.days <= 14 ? 7 : Math.round(zoom.days / 2);
  const monthLabel = (d: string) => new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
  const hotelIndex = days.indexOf(data.hotelDate);

  return (
    <div className="flex flex-col gap-3">
      {/* Werkzeugleiste */}
      <div className="no-print flex flex-wrap items-center gap-2" role="toolbar" aria-label={t('reservations.plan.toolbar')}>
        <Button variant="secondary" size="sm" onClick={() => setFrom(addDaysTo(from, -shiftBy))} aria-label={t('reservations.plan.back')}>
          {'←'}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setFrom(addDaysTo(data.hotelDate, -1))}>
          {t('reservations.plan.today')}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setFrom(addDaysTo(from, shiftBy))} aria-label={t('reservations.plan.forward')}>
          {'→'}
        </Button>
        <Input type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} aria-label={t('reservations.plan.jump')} className="h-8 w-[160px]" />
        <div className="ml-2 flex overflow-hidden rounded-md border border-border" role="group" aria-label={t('reservations.plan.zoom')}>
          {ZOOMS.map((z, i) => (
            <button
              key={z.key}
              type="button"
              onClick={() => setZoomIndex(i)}
              aria-pressed={i === zoomIndex}
              className={cn('h-8 px-3 text-xs', i === zoomIndex ? 'bg-accent text-accent-foreground' : 'bg-white hover:bg-surface')}
            >
              {tDynamic(`reservations.plan.zooms.${z.key}`)}
            </button>
          ))}
        </div>
        {canWrite ? (
          <Button size="sm" className="ml-auto" onClick={() => setDialog({ open: true, initial: { roomId: null, arrival: data.hotelDate, departure: addDaysTo(data.hotelDate, 1) } })} data-testid="plan-new">
            {t('reservations.new')}
          </Button>
        ) : null}
        <span className="text-xs text-muted" aria-live="polite">
          {isFetching ? t('reservations.plan.loading') : ''}
        </span>
      </div>

      <p role="status" aria-live="polite" data-testid="plan-message" className={cn('min-h-[20px] text-sm', message?.tone === 'error' ? 'text-danger' : 'text-success')}>
        {message?.text}
      </p>

      {/* Plan */}
      <div className="overflow-x-auto rounded-md border border-border bg-white" data-testid="room-plan">
        <div style={{ width: LABEL_W + width }} className="relative select-none">
          {/* Kopf: Monate und Tage */}
          <div className="sticky top-0 z-20 flex border-b border-border bg-surface">
            <div style={{ width: LABEL_W }} className="sticky left-0 z-30 shrink-0 border-r border-border bg-surface" />
            <div className="relative" style={{ width }}>
              <div className="flex h-5 border-b border-border text-[11px] text-muted">
                {days.map((d, i) =>
                  i === 0 || d.endsWith('-01') ? (
                    <div key={`m-${d}`} className="absolute truncate px-1" style={{ left: i * cell }}>
                      {monthLabel(d)}
                    </div>
                  ) : null,
                )}
              </div>
              <div className="flex h-8">
                {days.map((d, i) => {
                  const weekend = weekdayIndex(d) >= 5;
                  const holiday = data.holidays[d];
                  return (
                    <div
                      key={d}
                      title={holiday ? `${formatDay(d)} · ${holiday}` : formatDay(d)}
                      className={cn('flex shrink-0 flex-col items-center justify-center border-r border-border text-[11px] leading-tight', (weekend || holiday) && 'bg-zebra', holiday && 'text-danger', i === hotelIndex && 'bg-accent text-accent-foreground')}
                      style={{ width: cell }}
                      data-day={d}
                    >
                      {cell >= 28 ? <span>{tDynamic(`weekdays.short.${(['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'] as const)[weekdayIndex(d)]}`)}</span> : null}
                      <span className="font-semibold">{Number(d.slice(8))}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <DndContext sensors={sensors} onDragEnd={onDragEnd}>
            {rows.map((row, rowIndex) => {
              const rowStays = row.roomId ? data.stays.filter((s) => s.roomId === row.roomId) : (lanes[rowIndex] ?? []);
              const rowBlocks = row.roomId ? data.blocks.filter((b) => b.roomId === row.roomId) : [];
              const separator = rowIndex === lanes.length - 1;
              return (
                <div key={row.key} className={cn('flex', separator ? 'border-b-2 border-border' : 'border-b border-border')} style={{ height: ROW_H }} data-testid={row.roomId ? `row-${row.label}` : `row-unassigned-${rowIndex}`}>
                  <div
                    style={{ width: LABEL_W }}
                    className={cn('sticky left-0 z-10 flex shrink-0 items-center border-r border-border bg-white px-2 text-sm', row.roomId ? 'font-semibold tabular-nums' : 'text-xs text-muted', !row.active && 'text-muted line-through')}
                  >
                    {row.label}
                  </div>
                  <div className="relative" style={{ width }} onPointerDown={(e) => startSelect(e, rowIndex)} data-row={rowIndex}>
                    {/* Hintergrund: Wochenende, Feiertag, Hoteldatum, Vergangenheit */}
                    {days.map((d, i) =>
                      weekdayIndex(d) >= 5 || data.holidays[d] || i === hotelIndex || d < data.hotelDate ? (
                        <div
                          key={d}
                          className={cn('pointer-events-none absolute inset-y-0', d < data.hotelDate ? 'bg-surface/70' : 'bg-zebra', i === hotelIndex && 'border-x border-accent/40 bg-transparent')}
                          style={{ left: i * cell, width: cell }}
                        />
                      ) : null,
                    )}
                    {/* Tagesraster */}
                    <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent ${cell - 1}px, var(--color-border) ${cell - 1}px, var(--color-border) ${cell}px)` }} />
                    {/* Sperren */}
                    {rowBlocks.map((b) => {
                      const start = Math.max(0, daysBetween(from, b.from));
                      const end = Math.min(days.length, daysBetween(from, b.to) + 1);
                      if (end <= 0 || start >= days.length) return null;
                      return (
                        <div
                          key={b.id}
                          title={`${b.type.toUpperCase()} · ${b.reason}`}
                          className="pointer-events-none absolute inset-y-0 border-x border-danger/30"
                          style={{
                            left: start * cell,
                            width: (end - start) * cell,
                            backgroundImage: `repeating-linear-gradient(45deg, ${b.type === 'ooo' ? 'rgba(154,47,47,0.18)' : 'rgba(133,101,26,0.14)'} 0 4px, transparent 4px 8px)`,
                          }}
                          data-testid={`block-${row.label}`}
                        />
                      );
                    })}
                    {/* Markierung */}
                    {selection && selection.row === rowIndex ? (
                      <div
                        className="pointer-events-none absolute inset-y-1 rounded bg-accent/15 ring-1 ring-accent"
                        style={{ left: Math.min(selection.start, selection.end) * cell, width: (Math.abs(selection.end - selection.start) + 1) * cell }}
                      />
                    ) : null}
                    {/* Aufenthalte */}
                    {rowStays.map((s) => (
                      <StayBar key={s.id} stay={s} from={from} cell={cell} days={days.length} canWrite={canWrite && EDITABLE.includes(s.status)} resize={resize?.stayId === s.id ? resize : null} onOpen={() => {
                          if (!justDragged.current && !resize) router.push(`/reservations/${s.reservationId}`);
                        }} onResizeStart={startResize} />
                    ))}
                  </div>
                </div>
              );
            })}
          </DndContext>
        </div>
      </div>

      {/* Legende */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted" aria-label={t('reservations.plan.legend')}>
        {(['inquiry', 'option', 'confirmed', 'checked_in', 'checked_out'] as const).map((s) => (
          <span key={s} className="flex items-center gap-1">
            <span className={cn('inline-block h-3 w-6 rounded-sm', STATUS_CLASS[s])} />
            {tDynamic(`reservationStatus.${s}`)}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-6 rounded-sm" style={{ backgroundImage: 'repeating-linear-gradient(45deg, rgba(154,47,47,0.3) 0 4px, transparent 4px 8px)' }} />
          {t('rooms.blockTypes.ooo')}
        </span>
        <span>{t('reservations.plan.help')}</span>
      </div>

      <ReservationDialog
        open={dialog.open}
        initial={dialog.initial}
        options={options}
        onClose={() => setDialog((d) => ({ ...d, open: false }))}
        onCreated={(result) => {
          setDialog((d) => ({ ...d, open: false }));
          report(result);
        }}
      />
    </div>
  );
}

function StayBar({
  stay,
  from,
  cell,
  days,
  canWrite,
  resize,
  onOpen,
  onResizeStart,
}: {
  stay: PlanStay;
  from: string;
  cell: number;
  days: number;
  canWrite: boolean;
  resize: { edge: 'start' | 'end'; delta: number } | null;
  onOpen: () => void;
  onResizeStart: (e: ReactPointerEvent, stay: PlanStay, edge: 'start' | 'end') => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: stay.id, disabled: !canWrite });
  let startOffset = daysBetween(from, stay.arrival) + 0.5;
  let endOffset = daysBetween(from, stay.departure) + 0.5;
  if (resize?.edge === 'start') startOffset += resize.delta;
  if (resize?.edge === 'end') endOffset += resize.delta;
  const left = Math.max(0, startOffset) * cell;
  const right = Math.min(days, endOffset) * cell;
  if (right <= left) return null;
  const nights = daysBetween(stay.arrival, stay.departure);
  const label = `${stay.code} · ${stay.guestName} · ${stay.categoryCode} · ${t('reservations.plan.nights', { n: nights })} · ${formatCents(stay.totalCents)}${stay.notes ? ` · ${stay.notes}` : ''}`;
  return (
    <div
      ref={setNodeRef}
      className={cn('absolute top-1 bottom-1 flex items-center overflow-hidden rounded text-xs', STATUS_CLASS[stay.status], isDragging && 'z-30 opacity-80 shadow-md', canWrite ? 'cursor-grab' : 'cursor-pointer')}
      style={{ left, width: right - left, transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined }}
      data-testid={`stay-${stay.code}`}
      data-room={stay.roomId ?? ''}
      data-arrival={stay.arrival}
      data-departure={stay.departure}
    >
      {canWrite ? <span onPointerDown={(e) => onResizeStart(e, stay, 'start')} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize" aria-hidden data-testid={`resize-start-${stay.code}`} /> : null}
      <button
        type="button"
        // Nur mit Schreibrecht ziehbar; sonst ein normaler Knopf zum Öffnen (kein aria-disabled).
        {...(canWrite ? listeners : {})}
        {...(canWrite ? attributes : {})}
        onClick={onOpen}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (canWrite) listeners?.onPointerDown?.(e);
        }}
        title={label}
        aria-label={label}
        className="h-full w-full truncate px-2 text-left focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span className="font-semibold">{stay.guestName}</span>
        {cell >= 36 ? <span className="ml-1 opacity-70">{stay.code}</span> : null}
        {stay.nightsWithoutPrice ? <span className="ml-1 text-danger">{'!'}</span> : null}
      </button>
      {canWrite ? <span onPointerDown={(e) => onResizeStart(e, stay, 'end')} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize" aria-hidden data-testid={`resize-end-${stay.code}`} /> : null}
    </div>
  );
}
