import { useRef } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useDetailsMenu } from '../../components/use-details-menu';
import type { LocalTeam } from './local-teams';

/** Shows the name of the current team. Its menu opens another saved team or saves this one under a new name. */
export function TeamMenu({ teams, selectedName, onOpen, onSave }: {
  teams: LocalTeam[]; selectedName: string; onOpen: (team: LocalTeam) => void;
  /** Returns false when the browser could not save. A shared preview has its own save form and passes nothing. */
  onSave?: (name: string) => boolean;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const { close, ...dismiss } = useDetailsMenu(details);
  return <details className="team-menu" ref={details} {...dismiss}>
    <summary className="secondary-button">
      <span className="sr-only">Saved teams: </span><span className="team-menu-name">{selectedName || (onSave ? 'Not saved yet' : 'Saved teams')}</span>
      <ChevronDown size={18} className="chevron" aria-hidden="true" />
    </summary>
    <div className="team-menu-panel" role="region" aria-label="Saved teams">
      {teams.length > 0 && <ul>{teams.map(team => <li key={team.name}>
        <button type="button" className="team-menu-option" aria-pressed={team.name === selectedName} onClick={() => {
          if (team.name !== selectedName) onOpen(team);
          close();
        }}><span>{team.name}</span>{team.name === selectedName && <Check size={18} aria-hidden="true" />}</button>
      </li>)}</ul>}
      {onSave && <SaveTeamForm label="Save as new team" fallbackName="My team" placeholder="New team name" onSave={name => { const saved = onSave(name); if (saved) close(); return saved; }} />}
    </div>
  </details>;
}

export function SaveTeamForm({ label, fallbackName, placeholder, primary = false, onSave }: {
  label: string; fallbackName: string; placeholder: string; primary?: boolean; onSave: (name: string) => boolean;
}) {
  return <form className="save-team" onSubmit={event => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get('name') ?? '').trim();
    if (onSave(name || fallbackName)) form.reset();
  }}>
    <input name="name" aria-label="Team name" placeholder={placeholder} maxLength={60} autoComplete="off" />
    <button type="submit" className={primary ? 'primary-button' : 'secondary-button'}>{label}</button>
  </form>;
}
