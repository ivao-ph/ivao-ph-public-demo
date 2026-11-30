interface DeckState<T> {
  current: T | '';
  remaining: T[];
}

/**
 * Deals values in a shuffled order: each comes up once per round, and the same one never comes up twice in a row. The
 * order is kept in this browser, so it carries on after a reload.
 */
export class ShuffledDeck<T extends string> {
  /** Kept in memory as well, so the order still holds when the browser's storage cannot be used. */
  private memory: DeckState<T> = { current: '', remaining: [] };

  constructor(
    private readonly values: readonly T[],
    private readonly storageKey: string,
  ) {}

  /** Deals the next value. */
  next(): T {
    const state = this.read();
    const [current, ...remaining] = state.remaining.length ? state.remaining : this.shuffledRound(state.current);
    this.save({ current, remaining });
    return current;
  }

  /** The value dealt last; deals one when there is none yet. */
  current(): T {
    return this.read().current || this.next();
  }

  private shuffledRound(previous: T | ''): T[] {
    const round = [...this.values];
    for (let index = round.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [round[index], round[other]] = [round[other], round[index]];
    }

    // A new round never opens with the value that closed the last one.
    if (round[0] === previous) {
      round.reverse();
    }
    return round;
  }

  private read(): DeckState<T> {
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) || 'null') as Partial<DeckState<T>> | null;
      if (saved) {
        const isValue = (value: unknown): value is T => this.values.includes(value as T);
        return {
          current: isValue(saved.current) ? saved.current : '',
          remaining: Array.isArray(saved.remaining) ? saved.remaining.filter(isValue) : [],
        };
      }
    } catch {
      // Storage blocked or unreadable: the copy in memory is used.
    }
    return this.memory;
  }

  private save(state: DeckState<T>): void {
    this.memory = state;
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(state));
    } catch {
      // Storage blocked or full: the copy in memory is enough.
    }
  }
}
