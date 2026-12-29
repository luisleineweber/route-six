import type { Dataset, Requirement, Review, ValidationIssue } from '../domain/types';
import { validateAcquisition } from './validate-acquisition';
import { leaves } from '../domain/requirements';
import { validateRegionalDex } from './validate-regional-dex';
import { evolutionRequirements } from '../domain/availability/evolution-actions';
import { formChangeRequirements } from '../domain/availability/form-changes';
import { pokemonSelections, selectionId } from '../domain/pokemon-selection';
import { validateForms } from './validate-forms';
import { validateCrossGameProfiles } from './validate-cross-game-profiles';

export function validateSemantics(data: Dataset): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const issue = (recordId: string | null, fieldPath: string, message: string) => issues.push({ recordId, fieldPath, message });
  const unique = <T>(rows: T[], key: (r: T) => string | number, file: string) => {
    const seen = new Set<string | number>();
    for (const row of rows) {
      const value = key(row);
      if (seen.has(value)) issue(String(value), file, `Duplicate ID or value: ${value}`);
      seen.add(value);
    }
  };
  unique(data.references, r => r.id, 'data/references.json');
  unique(data.pokemon, p => p.id, 'data/pokemon.json');
  unique(data.pokemon, p => p.nationalDex, 'data/pokemon.json');
  unique(data.games, g => g.game.id, 'data/games');
  const references = new Set(data.references.map(r => r.id));
  const review = (r: Review, id: string, file: string) => {
    for (const ref of r.referenceIds) if (!references.has(ref)) issue(id, file, `Unknown review reference: ${ref}`);
  };
  const pokemon = new Map(data.pokemon.map(p => [p.id, p]));
  for (const p of data.pokemon) review(p.review, p.id, 'data/pokemon.json');
  issues.push(...validateForms(data));
  for (const g of data.games) {
    issues.push(...validateForms(data, g));
    const base = `data/games/${g.game.id}/`;
    const collections = { pokemon: g.profiles, progression: g.milestones, bosses: g.bosses,
      locations: g.locations, capabilities: g.capabilities, items: g.items, choices: g.choices,
      sources: g.sources, 'breeding-rules': g.breedingRules, evolutions: g.evolutions, exclusions: g.exclusions,
      'form-changes': g.formChanges ?? [] };
    for (const [file, rows] of Object.entries(collections)) {
      unique(rows as { id?: string; pokemonId?: string; formId?: string | null }[], r => r.id ?? selectionId(r.pokemonId!, r.formId), base + file + '.json');
      for (const row of rows) review(row.review, 'id' in row ? row.id : row.pokemonId, base + file + '.json');
    }
    review(g.game.review, g.game.id, base + 'game.json');
    review(g.typeChart.review, g.game.id, base + 'type-chart.json');
    const milestones = new Map(g.milestones.map(m => [m.id, m]));
    const locations = new Set(g.locations.map(l => l.id));
    const bosses = new Set(g.bosses.map(b => b.id));
    const types = new Set(g.typeChart.typeIds);
    const gyms = g.bosses.filter(boss => boss.kind === 'gym');
    unique(gyms, gym => gym.badgeNumber, base+'bosses.json/badgeNumber');
    if (gyms.some(gym => gym.badgeNumber > gyms.length)) {
      issue(g.game.id, base+'bosses.json/badgeNumber', 'Gym badge numbers must be contiguous from 1.');
    }
    for (const gym of gyms) {
      if (gym.specialtyTypeId !== null && !types.has(gym.specialtyTypeId)) issue(gym.id, base+'bosses.json/specialtyTypeId', `Unknown Gym type: ${gym.specialtyTypeId}`);
    }
    const count = types.size;
    if (g.typeChart.matrix.length !== count || g.typeChart.matrix.some(row => row.length !== count)) issue(g.game.id, base+'type-chart.json', 'Type chart must be square and complete.');
    for (const profile of g.profiles) {
      const p = pokemon.get(profile.pokemonId);
      if (!p || p.introducedGeneration > g.game.generation) issue(profile.pokemonId, base+'pokemon.json', 'Species is missing or does not exist in this generation.');
      for (const t of profile.types) if (!types.has(t)) issue(profile.pokemonId, base+'pokemon.json', `Unknown game type: ${t}`);
    }
    for (const profile of g.profiles) {
      if ((profile.breeding !== null) !== (g.game.breeding !== null)) {
        issue(profile.pokemonId, base+'pokemon.json/breeding', 'Breeding profile must match the game breeding setting.');
      }
      if (profile.genders.includes('not-applicable') && (g.game.breeding !== null || profile.genders.length !== 1)) {
        issue(profile.pokemonId, base+'pokemon.json/genders', 'An absent gender must stand alone in a game without breeding.');
      }
    }
    if (g.game.breeding === null && g.breedingRules.length) issue(g.game.id, base+'breeding-rules.json', 'Breeding is not supported in this game.');
    unique(g.milestones, m => m.displayOrder, base+'progression.json');
    issues.push(...validateRegionalDex(g, base));
    if (g.game.planner === null) {
      if (g.game.firstMilestoneId !== null) issue(g.game.id, base+'game.json/firstMilestoneId', 'A team-only game must have no first milestone.');
      for (const [file, rows] of Object.entries(collections)) {
        if (file !== 'pokemon' && file !== 'bosses' && rows.length) {
          issue(g.game.id, base+file+'.json', 'Progress records require a reviewed planner.');
        }
      }
      continue;
    }
    const checkpoints = g.game.planner.checkpoints;
    unique(checkpoints, point => point.milestoneId, base+'game.json/planner/checkpoints');
    for (const point of checkpoints) {
      if (!milestones.has(point.milestoneId)) issue(point.milestoneId, base+'game.json/planner/checkpoints', 'Unknown checkpoint milestone.');
      if (point.typeId !== null && !types.has(point.typeId)) issue(point.milestoneId, base+'game.json/planner/checkpoints', 'Unknown checkpoint type.');
    }
    if (!checkpoints.some(point => point.milestoneId === g.game.planner!.defaultMilestoneId)) {
      issue(g.game.id, base+'game.json/planner/defaultMilestoneId', 'Default progress must be a declared checkpoint.');
    }
    if (g.game.firstMilestoneId === null || !milestones.has(g.game.firstMilestoneId)) issue(g.game.id, base+'game.json', 'Unknown first milestone.');
    const visiting = new Set<string>(); const visited = new Set<string>();
    const walk = (id: string): boolean => {
      if (visiting.has(id)) { issue(id, base+'progression.json', 'Milestone dependency cycle.'); return false; }
      if (visited.has(id)) return true;
      const m = milestones.get(id);
      if (!m) { issue(id, base+'progression.json', 'Unknown previous milestone.'); return false; }
      visiting.add(id);
      if (id !== g.game.firstMilestoneId && !m.previousIds.length) issue(id, base+'progression.json', 'Milestone is not rooted at game start.');
      for (const parent of m.previousIds) walk(parent);
      visiting.delete(id); visited.add(id); return true;
    };
    for (const m of g.milestones) {
      walk(m.id);
      if (m.locationId && !locations.has(m.locationId)) issue(m.id, base+'progression.json', 'Unknown location.');
      if (m.nextBossId && !bosses.has(m.nextBossId)) issue(m.id, base+'progression.json', 'Unknown next boss.');
      if (m.nextBossId === null && m.phase === 'main-story' && !m.noNextBossReason) {
        issue(m.id, base+'progression.json/nextBossId', 'Main-story milestone has no level limit. Set nextBossId, or give a noNextBossReason when no boss follows.');
      }
      if (m.nextBossId !== null && m.noNextBossReason) issue(m.id, base+'progression.json/noNextBossReason', 'Only a milestone without a next boss can have a noNextBossReason.');
      // A milestone without a limit would lift the limit of every later milestone that requires it.
      for (const id of m.nextBossId === null ? [] : m.previousIds) {
        if (milestones.get(id)?.nextBossId === null) issue(id, base+'progression.json/nextBossId', `Milestone has no next boss, but ${m.id} requires it and has one.`);
      }
    }
    const expansions = new Set((g.game.expansions ?? []).map(expansion => expansion.id));
    unique(g.game.expansions ?? [], expansion => expansion.id, base+'game.json/expansions');
    for (const id of expansions) {
      if (!g.capabilities.some(capability => capability.id === id)) issue(id, base+'capabilities.json', 'Expansion has no ownership capability.');
    }
    for (const m of g.milestones) {
      if (m.expansionId && !expansions.has(m.expansionId)) issue(m.id, base+'progression.json', `Unknown expansion: ${m.expansionId}`);
    }
    const ceilings = g.game.catchLevelCeilings ?? [];
    ceilings.forEach((ceiling, index) => {
      if (ceiling.milestoneId !== null && !milestones.has(ceiling.milestoneId)) issue(ceiling.milestoneId, base+'game.json/catchLevelCeilings', 'Unknown catch ceiling milestone.');
      if (index > 0 && ceiling.level <= ceilings[index - 1]!.level) issue(g.game.id, base+'game.json/catchLevelCeilings', 'Catch ceilings must rise in order.');
    });
    if (ceilings.length && ceilings[0]!.milestoneId !== null) issue(g.game.id, base+'game.json/catchLevelCeilings', 'The first catch ceiling must apply from game start.');
    for (const location of g.locations.filter(l => /^route-\d+$/.test(l.id))) {
      if (!g.milestones.some(m => m.locationId === location.id && m.kind === 'route')) issue(location.id, base+'progression.json', 'Route has no initial-access milestone.');
    }
    const sets = { milestone: new Set(milestones.keys()), location: locations, capability: new Set(g.capabilities.map(c => c.id)), item: new Set(g.items.map(i => i.id)), pokemon: new Set(pokemonSelections(g).map(p => selectionId(p.pokemonId, p.formId))) };
    const checkRequirements = (requirements: Requirement, id: string, file: string) => {
      for (const leaf of leaves(requirements)) if (!sets[leaf.kind].has(leaf.id)) issue(id, base+file+'.json', `Unknown ${leaf.kind}: ${leaf.id}`);
    };
    for (const l of g.locations) checkRequirements(l.requirements, l.id, 'locations');
    for (const c of g.capabilities) checkRequirements(c.requirements, c.id, 'capabilities');
    for (const item of g.items) for (const source of item.sources) {
      checkRequirements(source.requirements, source.id, 'items');
      if (!locations.has(source.locationId)) issue(source.id, base+'items.json', 'Unknown item source location.');
      review(source.review, source.id, base+'items.json');
    }
    for (const s of g.sources) checkRequirements(s.requirements, s.id, 'sources');
    for (const change of g.formChanges ?? []) checkRequirements(formChangeRequirements(change), change.id, 'form-changes');
    for (const e of g.evolutions) {
      checkRequirements(evolutionRequirements(e, g), e.id, 'evolutions');
      for (const condition of e.conditions) if (condition.kind === 'known-move') {
        for (const route of condition.learning) if (route.kind === 'teach') checkRequirements(route.requirements, e.id, 'evolutions');
      }
    }
    issues.push(...validateAcquisition(g, base));
  }
  issues.push(...validateCrossGameProfiles(data.games));
  return issues;
}
