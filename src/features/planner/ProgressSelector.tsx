import * as Select from '@radix-ui/react-select';
import { useRef } from 'react';
import { Check, ChevronDown, Route } from 'lucide-react';
import { TypeIcon } from '../../components/PokemonIdentity';
import type { ProgressCheckpointOption } from './progress-checkpoints';

function ProgressIdentity({ point }: { point: ProgressCheckpointOption }) {
  return <span className="progress-identity" aria-hidden="true">
    <span className="progress-symbol">{point.typeId ? <TypeIcon type={point.typeId} size={32} />
      : <Route size={22} className="progress-road-icon" />}</span>
    <span className="progress-copy"><strong>{point.title}</strong><span>{point.detail}</span></span>
  </span>;
}

export function ProgressSelector({ value, options, onChange }: {
  value: string; options: ProgressCheckpointOption[]; onChange: (id: string) => void;
}) {
  // Radix closes the open list on pointerdown outside it, which includes the trigger. On touch, the
  // trigger opens on the click that follows, so a tap on the trigger closed the list and opened it again.
  const trigger = useRef<HTMLButtonElement>(null);
  const ignoreNextClick = useRef(false);
  function rememberTriggerTap(event: CustomEvent<{ originalEvent: PointerEvent }>) {
    // The open list sets pointer-events: none on the body, so the event target is not the trigger.
    const { clientX, clientY } = event.detail.originalEvent;
    const box = trigger.current?.getBoundingClientRect();
    ignoreNextClick.current = !!box && clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
  }
  const selected = options.find(point => point.id === value);
  if (!selected) throw new Error(`Unknown progress selection: ${value}`);
  return <Select.Root value={value} onValueChange={onChange}>
    <Select.Trigger ref={trigger} id="milestone" className="progress-trigger" aria-labelledby="milestone-label" aria-describedby="milestone-hint"
      onPointerDown={() => { ignoreNextClick.current = false; }}
      onClick={event => { if (ignoreNextClick.current) { ignoreNextClick.current = false; event.preventDefault(); } }}>
      <Select.Value><ProgressIdentity point={selected} /><span className="sr-only">{selected.label}</span></Select.Value>
      <Select.Icon className="progress-chevron"><ChevronDown size={18} aria-hidden="true" /></Select.Icon>
    </Select.Trigger>
    <Select.Portal>
      <Select.Content className="progress-dropdown" aria-labelledby="milestone-label" position="popper" align="start" sideOffset={8} collisionPadding={12} onPointerDownOutside={rememberTriggerTap}>
        {/* No Radix scroll buttons: they scroll the focused item back into view while the list scrolls, so the list jittered on touch. */}
        <Select.Viewport className="progress-viewport">
          {options.map(point => <Select.Item key={point.id} value={point.id} textValue={point.label} className="progress-option">
            <ProgressIdentity point={point} />
            <Select.ItemText asChild><span className="sr-only">{point.label}</span></Select.ItemText>
            <Select.ItemIndicator className="progress-selected"><Check size={18} aria-hidden="true" /></Select.ItemIndicator>
          </Select.Item>)}
        </Select.Viewport>
      </Select.Content>
    </Select.Portal>
  </Select.Root>;
}
