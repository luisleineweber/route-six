import game from '../../../data/games/legends-arceus/game.json';
import profiles from '../../../data/games/legends-arceus/pokemon.json';
import typeChart from '../../../data/games/shared/generation-seven/type-chart.json';
import milestones from '../../../data/games/legends-arceus/progression.json';
import bosses from '../../../data/games/legends-arceus/bosses.json';
import capabilities from '../../../data/games/legends-arceus/capabilities.json';
import locations from '../../../data/games/legends-arceus/locations.json';
import items from '../../../data/games/legends-arceus/items.json';
import choices from '../../../data/games/legends-arceus/choices.json';
import sources from '../../../data/games/legends-arceus/sources.json';
import breedingRules from '../../../data/games/legends-arceus/breeding-rules.json';
import evolutions from '../../../data/games/legends-arceus/evolutions.json';
import exclusions from '../../../data/games/legends-arceus/exclusions.json';
import formChanges from '../../../data/games/legends-arceus/form-changes.json';

export const rawGame: unknown = {
  game, profiles, typeChart, milestones, bosses, locations, capabilities,
  items, choices, sources, breedingRules, evolutions, exclusions, formChanges,
};
