import type { PathInfo } from './path-info';

interface Progress { count: number; witnesses: string; limit: number }
interface Pairing { witnesses: string; partners: Map<PathInfo, number[]> }
/** Contexts that grow from the same first context share one table. Each entry names the contexts that tried the pair. */
interface Pairings { contexts: number; rules: Map<string, Map<PathInfo, Pairing>> }

/**
 * Remembers which rule already ran on which proof. A repeated attempt gives a known proof or fails for the
 * same reason, so the solver can skip it. A larger context reuses the attempts with the proofs of the smaller one.
 *
 * The proofs of one Pokémon only grow at the end, and a larger context starts with the same list. So one
 * count describes every proof that a rule already tried.
 */
export class Attempts {
  private readonly progress: Map<string, Progress>;
  private readonly pairings: Pairings;
  private readonly context: number;
  /** This context and the smaller contexts whose proofs it contains. */
  private readonly lineage: Set<number>;

  constructor(earlier?: Attempts) {
    this.progress = new Map(earlier?.progress);
    this.pairings = earlier?.pairings ?? { contexts: 0, rules: new Map() };
    this.context = this.pairings.contexts++;
    this.lineage = new Set([...(earlier?.lineage ?? []), this.context]);
  }

  /** How many leading proofs already ran with the same access and at least this level limit. */
  done(rule: string, witnesses: string, limit: number): number {
    const previous = this.progress.get(rule);
    return previous && previous.witnesses === witnesses && limit <= previous.limit ? previous.count : 0;
  }

  finish(rule: string, count: number, witnesses: string, limit: number): void {
    this.progress.set(rule, { count, witnesses, limit });
  }

  /** The result is true when these breeding parents are new. The level of an egg never depends on its parents. */
  pair(rule: string, parent: PathInfo, partner: PathInfo, witnesses: string): boolean {
    let parents = this.pairings.rules.get(rule);
    if (!parents) { parents = new Map(); this.pairings.rules.set(rule, parents); }
    let pairing = parents.get(parent);
    if (pairing?.witnesses !== witnesses) { pairing = { witnesses, partners: new Map() }; parents.set(parent, pairing); }
    const contexts = pairing.partners.get(partner);
    if (contexts?.some(context => this.lineage.has(context))) return false;
    if (contexts) contexts.push(this.context); else pairing.partners.set(partner, [this.context]);
    return true;
  }
}
