import { describe, expect, it } from 'vitest';
import { EventBus } from '@/lib/events';
import { systemActor } from '@/lib/service/context';
import { createTestDb, run } from '@/test/helpers';

describe('Ereignisbus', () => {
  it('stellt Ereignisse erst nach dem Commit zu', () => {
    const db = createTestDb({ testUsers: false });
    const bus = new EventBus();
    const received: string[] = [];
    bus.subscribe('settings.changed', (p) => received.push(p.key));
    run(
      db,
      systemActor('test'),
      (ctx) => {
        ctx.events.emit('settings.changed', { key: 'a' });
        expect(received).toEqual([]);
      },
      { bus },
    );
    expect(received).toEqual(['a']);
  });

  it('stellt nach einem Rollback nichts zu', () => {
    const db = createTestDb({ testUsers: false });
    const bus = new EventBus();
    const received: string[] = [];
    bus.subscribe('settings.changed', (p) => received.push(p.key));
    expect(() =>
      run(
        db,
        systemActor('test'),
        (ctx) => {
          ctx.events.emit('settings.changed', { key: 'b' });
          throw new Error('Abbruch');
        },
        { bus },
      ),
    ).toThrow('Abbruch');
    expect(received).toEqual([]);
  });

  it('ein fehlerhafter Empfänger stört die übrigen nicht', () => {
    const errors: unknown[] = [];
    const bus = new EventBus((e) => errors.push(e));
    const received: string[] = [];
    bus.subscribe('settings.changed', () => {
      throw new Error('kaputt');
    });
    bus.subscribe('settings.changed', (p) => received.push(p.key));
    bus.publish('settings.changed', { key: 'c' });
    expect(received).toEqual(['c']);
    expect(errors).toHaveLength(1);
  });
});
