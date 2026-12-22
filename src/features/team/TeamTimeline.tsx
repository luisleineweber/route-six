import { useMemo, useState } from 'react';
import { ChevronDown, CircleMinus, Clock3, Route, Signpost } from 'lucide-react';
import { pokemonIdentity } from '../../data/dataset';
import { PokemonSprite, TypeIcon, typeTint } from '../../components/PokemonIdentity';
import { LoadingNote } from '../../components/Loading';
import type { AvailabilitySnapshot } from '../../domain/types';
import { useGameData } from '../planner/GameContext';
import { buildTeamTimeline, type TeamTimelineModel, type TimelineEvent, type TimelineStep } from './team-timeline';

/** Phones start with a closed panel, so the catalogue stays near the team. */
const narrowScreen = '(max-width: 40rem)';
/** More steps than this do not fit in one row. */
const maxRowSteps = 10;

function summaryText({ steps, members, missing }: TeamTimelineModel) {
  const placed = members - missing.length;
  if (!placed) return 'No member has a route yet';
  const full = steps.find(step => step.teamSize === placed)!;
  const point = full.id === 'after-route' ? `a${full.title.slice(1)}` : `by ${full.title}`;
  if (members === 1) return `Joins ${point}`;
  return missing.length ? `${placed} of ${members} join, the last ${point}` : `All ${members} join, the last ${point}`;
}

export function TeamTimeline({ snapshot, team, onDetails }: {
  snapshot: AvailabilitySnapshot | null; team: (string | null)[]; onDetails: (id: string) => void;
}) {
  const game = useGameData();
  const [startsOpen] = useState(() => typeof window === 'undefined' || !window.matchMedia(narrowScreen).matches);
  const timeline = useMemo(() => snapshot && buildTeamTimeline(game, snapshot, team), [game, snapshot, team]);
  if (!team.some(id => id !== null)) return null;
  return <details className="team-timeline" open={startsOpen}>
    <summary>
      <h2>Team timeline</h2>
      {timeline && <span className="timeline-summary">{summaryText(timeline)}</span>}
      <ChevronDown className="chevron" size={20} aria-hidden="true" />
    </summary>
    {!timeline ? <LoadingNote title="Building the team timeline…" /> : <>
      <ol className={`timeline-steps ${timeline.steps.length > maxRowSteps ? 'timeline-long' : 'timeline-row'}`}>
        {timeline.steps.map(step => <Step key={step.id} step={step} members={timeline.members} onDetails={onDetails} />)}
      </ol>
      {timeline.missing.length > 0 && <div className="timeline-missing">
        <h3>Not on this timeline</h3>
        <ul>{timeline.missing.map(({ slot, memberId, reason }) => <li key={slot}>
          <button type="button" className="timeline-member" aria-haspopup="dialog" onClick={() => onDetails(memberId)}>
            <Sprite id={memberId} />
            <span className="timeline-copy"><strong>{pokemonIdentity(memberId).name}</strong>
              <span className="timeline-flag timeline-blocked"><CircleMinus size={14} aria-hidden="true" />{reason}</span></span>
          </button>
        </li>)}</ul>
      </div>}
      <p className="timeline-note">Each member appears at its earliest proven point.{timeline.steps.some(step => step.events.some(event => event.kind === 'joins' && event.optional)) && ' A detour is a stop that the main route does not require.'}</p>
    </>}
  </details>;
}

function Step({ step, members, onDetails }: { step: TimelineStep; members: number; onDetails: (id: string) => void }) {
  return <li className={`timeline-step${step.events.length ? '' : ' timeline-quiet'}${step.selected ? ' timeline-selected' : ''}`} aria-current={step.selected ? 'step' : undefined}>
    <span className="timeline-node" aria-hidden="true">{step.typeId ? <TypeIcon type={step.typeId} size={28} /> : <Route size={16} />}</span>
    <div className="timeline-head">
      <h3 title={step.label}>{step.title}</h3>
      {step.selected && <span className="timeline-here">Your point</span>}
      <span className="timeline-size">
        <span className="timeline-pips" aria-hidden="true">{Array.from({ length: members }, (_, index) => <span key={index} className={index < step.teamSize ? 'filled' : undefined} />)}</span>
        <span aria-hidden="true">{step.teamSize}/{members}</span>
        <span className="sr-only">Team size: {step.teamSize} of {members}</span>
      </span>
    </div>
    {step.events.length > 0 && <ul className="timeline-events">
      {step.events.map(event => <li key={`${event.slot}-${event.kind}`}><Member event={event} onDetails={onDetails} /></li>)}
    </ul>}
  </li>;
}

function Member({ event, onDetails }: { event: TimelineEvent; onDetails: (id: string) => void }) {
  return <button type="button" className="timeline-member" aria-haspopup="dialog" onClick={() => onDetails(event.memberId)}>
    <Sprite id={event.shownId} />
    <span className="timeline-copy">
      <strong>{pokemonIdentity(event.shownId).name}</strong>
      <span>{event.fromId ? [`From ${pokemonIdentity(event.fromId).name}`, event.requirement?.replace('Lv. ', 'Lv.\u00a0')].filter(Boolean).join(' · ') : event.milestone.name}</span>
      {event.late && <span className="timeline-flag timeline-late"><Clock3 size={14} aria-hidden="true" />Joins late</span>}
      {event.kind === 'joins' && event.optional && <span className="timeline-flag"><Signpost size={14} aria-hidden="true" />Detour</span>}
    </span>
  </button>;
}

function Sprite({ id }: { id: string }) {
  return <span className="sprite-well timeline-sprite" style={typeTint(useGameData(), id)}><PokemonSprite id={id} /></span>;
}
