import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { AvailabilitySnapshot } from '../../domain/types';
import { focusTeamSlot } from './focus-team-slot';
import type { SlotIssue } from './slot-issues';
import { TeamSlots } from './TeamSlots';
import { TeamStrip } from './TeamStrip';

const insideDialog = (target: Node) => target instanceof Element && target.closest('dialog') !== null;

/**
 * The six team slots. Wide screens show them in the page. Phones show a sticky strip of circles,
 * and the same slots open below it. The markup is the same at every width; CSS selects the layout.
 */
export function TeamEditor({ team, teamRef, issues, snapshot, progressPage, activeSlot, onChoose, onRemove, onDetails, children }: {
  team: (string | null)[]; teamRef: RefObject<HTMLDivElement | null>; issues: (SlotIssue | null)[];
  snapshot: AvailabilitySnapshot | null; progressPage: boolean; activeSlot: number | null;
  onChoose: (slot: number) => void; onRemove: (slot: number) => void; onDetails: (id: string) => void;
  /** Team access results that belong to the slots. */
  children?: ReactNode;
}) {
  const section = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [focusSlot, setFocusSlot] = useState<number | null>(null);
  const editorId = useId();

  useEffect(() => {
    if (!open || focusSlot === null) return;
    focusTeamSlot(section.current, focusSlot);
    setFocusSlot(null);
  }, [open, focusSlot]);

  useEffect(() => {
    if (!open) return;
    // The strip moves until it sticks, so the space below it changes with the scroll position.
    const fit = () => {
      const top = section.current!.getBoundingClientRect().bottom;
      panel.current!.style.setProperty('--team-panel-height', `${Math.max(0, window.innerHeight - top - 16)}px`);
    };
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !section.current?.contains(event.target) && !insideDialog(event.target)) setOpen(false);
    };
    fit();
    document.addEventListener('pointerdown', closeOutside);
    window.addEventListener('scroll', fit, { passive: true });
    window.addEventListener('resize', fit);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('scroll', fit);
      window.removeEventListener('resize', fit);
    };
  }, [open]);

  const choose = (slot: number) => { setOpen(false); onChoose(slot); };
  return <section ref={section} className={`team-section${open ? ' editor-open' : ''}`} aria-labelledby="team-title"
    onKeyDown={event => {
      if (event.key !== 'Escape' || !open) return;
      setOpen(false);
      section.current?.querySelector<HTMLElement>('.strip-toggle')?.focus();
    }}
    onBlur={event => {
      const next = event.relatedTarget;
      if (next instanceof Node && !event.currentTarget.contains(next) && !insideDialog(next)) setOpen(false);
    }}>
    <h2 id="team-title" className="sr-only">Your team</h2>
    <TeamStrip team={team} issues={issues} activeSlot={activeSlot} open={open} editorId={editorId}
      onToggle={() => setOpen(value => !value)} onEdit={slot => { setOpen(true); setFocusSlot(slot); }} onChoose={choose} />
    <div ref={panel} id={editorId} className="team-editor">
      <div ref={teamRef}><TeamSlots team={team} issues={issues} snapshot={snapshot} progressPage={progressPage} activeSlot={activeSlot} onChoose={choose} onDetails={onDetails} onRemove={onRemove} /></div>
      {children}
    </div>
  </section>;
}
