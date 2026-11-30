import type { ComponentProps } from 'react';
import { cn } from './cn';

/** Tabellen mit Zebra-Zeilen und rechtsbündigen Beträgen (Klasse num). */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="overflow-x-auto rounded-md border border-border bg-white">
      <table className={cn('w-full border-collapse text-sm', className)} {...props} />
    </div>
  );
}

export function THead(props: ComponentProps<'thead'>) {
  return <thead className="border-b border-border bg-surface text-left text-xs font-semibold text-muted" {...props} />;
}

export function TBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody className={cn('[&>tr:nth-child(even)]:bg-zebra', className)} {...props} />;
}

export function TR({ className, ...props }: ComponentProps<'tr'>) {
  return <tr className={cn('border-b border-border last:border-0', className)} {...props} />;
}

export function TH({ className, ...props }: ComponentProps<'th'>) {
  return <th className={cn('h-9 px-3 align-middle font-semibold', className)} {...props} />;
}

export function TD({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('h-9 px-3 py-1.5 align-middle', className)} {...props} />;
}
