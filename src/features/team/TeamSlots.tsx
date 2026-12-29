import { useLayoutEffect, useRef } from 'react';
import { Plus, TriangleAlert, X } from 'lucide-react';
import { pokemonIdentity } from '../../data/dataset';
import { PokemonSprite, PokemonTypes, typeTint } from '../../components/PokemonIdentity';
import { StatusLabel } from '../../components/StatusLabel';
import { SkeletonLine } from '../../components/Loading';
import type { AvailabilitySnapshot } from '../../domain/types';
import { useGameData } from '../planner/GameContext';
import { slotIssueNames, type SlotIssue } from './slot-issues';

export function TeamSlots({ team, issues, snapshot, progressPage, activeSlot, onChoose, onRemove, onDetails }: {
  team: (string | null)[]; issues: (SlotIssue | null)[]; snapshot: AvailabilitySnapshot | null; progressPage: boolean; activeSlot: number | null;
  onChoose: (slot: number) => void; onRemove: (slot: number) => void; onDetails: (id: string) => void;
}) {
  const emptyControls = useRef<(HTMLButtonElement | null)[]>([]);
  const removedSlot = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (removedSlot.current === null) return;
    emptyControls.current[removedSlot.current]?.focus({ preventScroll: true });
    removedSlot.current = null;
  }, [team]);
  return <div className={`team-slots${progressPage ? ' with-status' : ''}`}>{team.map((id, index) => {
    const name = id ? pokemonIdentity(id).name : null;
    const issue = issues[index];
    return <article key={index} className={`team-slot ${id ? 'filled' : 'empty'} ${activeSlot === index ? 'active-slot' : ''}${issue ? ` issue-${issue}` : ''}`} aria-label={`Team slot ${index + 1}${name ? ': ' + name : ': empty'}${issue ? `, ${slotIssueNames[issue]}` : ''}`}>
      <span className="slot-number" aria-hidden="true">{index + 1}</span>
      {id ? <>
        <button className="icon-button card-action remove-button" aria-label={`Remove ${name} from slot ${index + 1}`} onClick={() => {
          removedSlot.current = index;
          onRemove(index);
        }}><X size={16} aria-hidden="true" /></button>
        <SpriteWell id={id} />
        <h3><button className="card-link" aria-label={`View ${name} details`} onClick={() => onDetails(id)}>{name}</button></h3>
        <PokemonTypes id={id} compact />
        {progressPage && <div className="slot-status">
          {issue === 'conflict' && <span className="status-label status-conflict"><TriangleAlert size={16} aria-hidden="true" />{slotIssueNames.conflict}</span>}
          {/* "Available now" beside a conflict reads as a contradiction, so the conflict replaces it. */}
          {!snapshot ? <span className="status-label status-pending"><SkeletonLine /><span className="sr-only">Checking access…</span></span>
            : !(issue === 'conflict' && snapshot.entries[id].status === 'available') && <StatusLabel status={snapshot.entries[id].status} />}
        </div>}
      </> : <button ref={element => { emptyControls.current[index] = element; }} className="empty-slot-button" onClick={() => onChoose(index)}><span className="empty-plus"><Plus size={20} aria-hidden="true" /></span>Add Pokémon<span className="sr-only"> to slot {index + 1}</span></button>}
    </article>;
  })}</div>;
}

function SpriteWell({ id }: { id: string }) {
  const game = useGameData();
  return <span className="sprite-well" style={typeTint(game, id)}><PokemonSprite id={id} /></span>;
}
