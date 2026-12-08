import type { EncounterCondition, PokemonSource } from '../domain/types';
import { pokemonIdentity } from '../data/dataset';
import { activeLocale, translate } from '../i18n/runtime';

function conditionText(condition: EncounterCondition): string {
  const t = translate();
  const and = new Intl.ListFormat(activeLocale(), { type: 'conjunction' });
  const or = new Intl.ListFormat(activeLocale(), { type: 'disjunction' });
  const callers = new Intl.ListFormat(activeLocale(), { style: 'long', type: 'disjunction' });
  switch (condition.kind) {
    case 'sos': {
      const name = condition.callerIds.length ? callers.format(condition.callerIds.map(id => pokemonIdentity(id).name))
        : t('encounter.aWildPokemon');
      return t(condition.weather ? 'encounter.sosWithWeather' : 'encounter.sos', { caller: name, weather: condition.weather ? t(`words.weather.${condition.weather}`) : '' });
    }
    case 'time': return t('encounter.time', { periods: or.format(condition.periods.map(period => t(`words.periods.${period}`))) });
    case 'season': return t('encounter.season', { seasons: or.format(condition.seasons.map(season => t(`words.seasons.${season}`))) });
    case 'weekday': return t('encounter.weekday', { day: t(`words.weekdays.${condition.day}`) });
    case 'swarm': return t('encounter.swarm');
    case 'funfest': return t('encounter.funfest');
    case 'radio': return t(condition.sound === 'hoenn' ? 'encounter.radioHoenn' : 'encounter.radioSinnoh');
    case 'headbutt-tree': return condition.category === 'secret' ? t('encounter.headbuttSecret')
      : t('encounter.headbuttTree', { category: t(`words.treeCategories.${condition.category}`) });
    case 'safari-blocks': return t('encounter.safariBlocks', { blocks: and.format(condition.blocks.map(block => t('encounter.safariBlockPoints', { points: block.points, type: t(`words.safariBlocks.${block.type}`) }))) });
    case 'daily': return t(condition.system === 'great-marsh' ? 'encounter.greatMarsh'
      : condition.system === 'trophy-garden' ? 'encounter.trophyGarden' : 'encounter.mirageSpot');
    case 'feebas-tiles': return t('encounter.feebasTiles', { count: condition.tileCount, percent: condition.replacementPercent });
  }
}

export function encounterInstructions(source: PokemonSource): string[] {
  const t = translate();
  const instructions = (source.encounterConditions ?? []).map(conditionText);
  if (source.details.kind === 'hidden-grotto') {
    instructions.unshift(source.details.mode === 'first-visit' ? t('encounter.grottoFirstVisit')
      : source.details.mode === 'funfest' ? t(source.details.mission === 'noisy' ? 'encounter.grottoFunfestNoisy' : 'encounter.grottoFunfestQuiet')
      : t('encounter.grottoRegenerate', { percent: source.details.ratePercent }));
  }
  if (source.details.kind === 'white-forest') {
    instructions.unshift(t('encounter.whiteForestResident', { resident: source.details.residentName }),
      t(source.details.method === 'surf' ? 'encounter.whiteForestWater' : 'encounter.whiteForestGrass'));
  }
  if (source.details.kind === 'honey-tree') {
    instructions.unshift(t('encounter.honeyTree'));
    if (source.details.rareTreeOnly) instructions.push(t('encounter.rareHoneyTree'));
  }
  if (source.details.kind === 'berry-tree') {
    instructions.unshift(t('encounter.berryTree', { color: t(`words.berryColors.${source.details.color}`) }));
  }
  if (source.details.kind === 'dexnav') {
    const key = ({ grass: 'encounter.dexnavGrass', 'long-grass': 'encounter.dexnavLongGrass', cave: 'encounter.dexnavCave', surf: 'encounter.dexnavSurf' } as const)[source.details.habitat];
    instructions.unshift(t(key));
  }
  if (source.details.kind === 'wild' && source.details.method === 'poke-radar') {
    instructions.unshift(t('encounter.pokeRadar'));
  }
  return instructions;
}
