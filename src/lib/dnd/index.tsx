/**
 * Drag-and-drop adapter (spec section 2). Question components import ONLY from here,
 * never from @dnd-kit/* directly, so the library can be swapped
 * (fallback: @atlaskit/pragmatic-drag-and-drop) by rewriting this one file.
 *
 * Library: @dnd-kit/react 0.5.3 (pinned exact; pre-1.0 API).
 *
 * Every drag interaction also has a non-drag alternative in the component itself
 * (select menu or buttons), per WCAG 2.2 SC 2.5.7 Dragging Movements.
 */
import type { ReactNode } from 'react';
import { DragDropProvider, KeyboardSensor, PointerSensor, useDraggable, useDroppable } from '@dnd-kit/react';
import { isSortable, useSortable } from '@dnd-kit/react/sortable';
import { PointerActivationConstraints } from '@dnd-kit/dom';

/**
 * Pointer: mouse starts after 5 px of movement; touch needs a ~250 ms press so that
 * swiping still scrolls the page. Keyboard: Space/Enter on the drag handle, arrows to move.
 */
const sensors = [
  PointerSensor.configure({
    activationConstraints(event) {
      if (event.pointerType === 'touch') {
        return [new PointerActivationConstraints.Delay({ value: 250, tolerance: 8 })];
      }
      return [new PointerActivationConstraints.Distance({ value: 5 })];
    },
  }),
  KeyboardSensor,
];

interface DndAreaProps {
  children: ReactNode;
  /** A draggable item was dropped on a drop zone. */
  onDrop?: (itemId: string, zoneId: string) => void;
  /** A sortable item moved from one index to another. */
  onReorder?: (from: number, to: number) => void;
  disabled?: boolean;
}

export function DndArea({ children, onDrop, onReorder, disabled = false }: DndAreaProps) {
  if (disabled) return <>{children}</>;
  return (
    <DragDropProvider
      sensors={sensors}
      onDragEnd={(event) => {
        if (event.canceled) return;
        const { source, target } = event.operation;
        if (!source) return;
        if (isSortable(source)) {
          if (source.initialIndex !== source.index) onReorder?.(source.initialIndex, source.index);
          return;
        }
        if (target) onDrop?.(String(source.id), String(target.id));
      }}
    >
      {children}
    </DragDropProvider>
  );
}

/** Make an element draggable. Attach `ref` to the item and `handleRef` to its grip. */
export function useDragItem(id: string, disabled = false) {
  const { ref, handleRef, isDragging } = useDraggable({ id, disabled });
  return { ref, handleRef, isDragging };
}

/** Make an element a drop target. */
export function useDropZone(id: string, disabled = false) {
  const { ref, isDropTarget } = useDroppable({ id, disabled });
  return { ref, isOver: isDropTarget };
}

/** One row of a sortable list. */
export function useSortableItem(id: string, index: number, disabled = false) {
  const { ref, handleRef, isDragging } = useSortable({ id, index, disabled });
  return { ref, handleRef, isDragging };
}
