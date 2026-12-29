import { ChevronDown, Clock3, Plus, TriangleAlert } from 'lucide-react';
import { pokemonIdentity } from '../../data/dataset';
import { PokemonSprite, typeTint } from '../../components/PokemonIdentity';
import { useGameData } from '../planner/GameContext';
import { slotIssueNames, type SlotIssue } from './slot-issues';

/** Phones only: the six slots as circles in one row. Filled circles and the last button open the full editor. */
export function TeamStrip({ team, issues, activeSlot, open, editorId, onToggle, onEdit, onChoose }: {
  team: (string | null)[]; issues: (SlotIssue | null)[]; activeSlot: number | null; open: boolean; editorId: string;
  onToggle: () => void; onEdit: (slot: number) => void; onChoose: (slot: number) => void;
}) {
  const game = useGameData();
  const affected = issues.flatMap((issue, slot) => issue === 'conflict' || issue === 'unavailable' ? [slot + 1] : []);
  return <div className="team-strip">
    <ul className="team-strip-slots">{team.map((id, index) => {
      const issue = issues[index];
      const IssueIcon = issue === 'later' ? Clock3 : TriangleAlert;
      return <li key={index}>
        <button type="button" className={`strip-slot ${id ? 'filled' : 'empty'}${issue ? ` issue-${issue}` : ''}${activeSlot === index ? ' active-slot' : ''}`}
          style={id ? typeTint(game, id) : undefined}
          aria-label={id ? `Edit slot ${index + 1}: ${pokemonIdentity(id).name}${issue ? `, ${slotIssueNames[issue]}` : ''}` : `Choose Pokémon for slot ${index + 1}`}
          onClick={() => id ? onEdit(index) : onChoose(index)}>
          {id ? <PokemonSprite id={id} /> : <Plus size={20} aria-hidden="true" />}
          {issue && <span className="strip-issue"><IssueIcon size={16} aria-hidden="true" /></span>}
        </button>
      </li>;
    })}</ul>
    <button type="button" className="icon-button strip-toggle" aria-label="Edit team" aria-expanded={open} aria-controls={editorId} onClick={onToggle}>
      <ChevronDown className="chevron" size={20} aria-hidden="true" />
    </button>
    <p className="sr-only" role="status">{affected.length > 0 && `Team ${affected.length === 1 ? 'slot' : 'slots'} ${affected.join(', ')} ${affected.length === 1 ? 'needs' : 'need'} a change.`}</p>
  </div>;
}
