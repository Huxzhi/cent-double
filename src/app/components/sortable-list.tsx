import type { ReactNode } from "react";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useIntl } from "@/app/locale";

interface Item {
  id: string;
  label: string;
  action?: ReactNode;
}

interface Props {
  items: readonly Item[];
  disabled?: boolean;
  onChange: (order: string[]) => void;
}

const iconButton = "button size-11 border-transparent p-0 text-soft";

function SortableRow({ item, disabled, onUp, onDown }: {
  item: Item;
  disabled: boolean;
  onUp?: () => void;
  onDown?: () => void;
}) {
  const { t } = useIntl();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      data-dragging={isDragging || undefined}
      className="relative flex min-w-0 items-center rounded-lg border border-line bg-panel data-[dragging]:z-10 data-[dragging]:shadow-md">
      <button {...attributes} {...listeners} ref={setActivatorNodeRef} type="button"
        className={`${iconButton} touch-none! enabled:cursor-grab! enabled:active:cursor-grabbing!`}
        aria-label={`${t("dragToSort")} · ${item.label}`} disabled={disabled}>
        <GripVertical size={16} className="pointer-events-none" aria-hidden="true" />
      </button>
      <span className="min-w-0 flex-1 py-1 pr-1 text-sm wrap-anywhere">{item.label}</span>
      <button type="button" className={iconButton} aria-label={`${t("moveUp")} · ${item.label}`}
        disabled={disabled || !onUp} onClick={onUp}>
        <ArrowUp size={15} aria-hidden="true" />
      </button>
      <button type="button" className={iconButton} aria-label={`${t("moveDown")} · ${item.label}`}
        disabled={disabled || !onDown} onClick={onDown}>
        <ArrowDown size={15} aria-hidden="true" />
      </button>
      {item.action}
    </li>
  );
}

export function SortableList({ items, disabled = false, onChange }: Props) {
  const { t } = useIntl();
  const ids = items.map(({ id }) => id);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const blocked = disabled || items.length < 2;

  function move(from: number, to: number) {
    if (!blocked && from >= 0 && to >= 0 && from !== to) onChange(arrayMove(ids, from, to));
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter}
      accessibility={{ screenReaderInstructions: { draggable: t("sortKeyboardInstructions") } }}
      onDragEnd={({ active, over }) => { if (over) move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id))); }}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="grid gap-1.5">
          {items.map((item, index) => (
            <SortableRow key={item.id} item={item} disabled={blocked}
              onUp={index > 0 ? () => move(index, index - 1) : undefined}
              onDown={index < items.length - 1 ? () => move(index, index + 1) : undefined} />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
