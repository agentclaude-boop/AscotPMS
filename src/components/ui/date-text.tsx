import { formatDay } from '@/lib/time';

/** Kalendertag als TT.MM.JJJJ. */
export function DayText({ day }: { day: string | null | undefined }) {
  return <span className="whitespace-nowrap tabular-nums">{day ? formatDay(day) : '–'}</span>;
}
