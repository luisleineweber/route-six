interface Progress { count: number; access: string | number; limit: number }
let contexts = 0;

/**
 * Remembers which rule already ran on which proof. A repeated attempt gives a known proof or fails for the
 * same reason, so the solver can skip it. A larger context reuses the attempts with the proofs of the smaller one.
 *
 * The proofs of one Pokémon only grow at the end, and a larger context starts with the same list. So one
 * count describes every proof that a rule already tried.
 */
export class Attempts {
  private readonly progress: Map<string, Progress>;
  private readonly context = contexts++;
  /** This context and the smaller contexts whose proofs it contains. */
  private readonly lineage: Set<number>;

  constructor(earlier?: Attempts) {
    this.progress = new Map(earlier?.progress);
    this.lineage = new Set([...(earlier?.lineage ?? []), this.context]);
  }

  /** How many leading proofs already ran with the same access and at least this level limit. */
  done(rule: string, access: string | number, limit: number): number {
    const previous = this.progress.get(rule);
    return previous && previous.access === access && limit <= previous.limit ? previous.count : 0;
  }

  finish(rule: string, count: number, access: string | number, limit: number): void {
    this.progress.set(rule, { count, access, limit });
  }

  /** True when neither this context nor a smaller one inside it is in the list yet. Adds this context. */
  first(tried: Set<number>): boolean {
    for (const context of this.lineage) if (tried.has(context)) return false;
    tried.add(this.context);
    return true;
  }
}
