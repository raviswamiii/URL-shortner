// Copied from frontend/src/components/forms/listbox.tsx. Keep the two copies in sync (ADR-014).
"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { CheckIcon } from "@/components/ui/icons";

/** Gap between the control and its list, and the margin kept from the window edge, in px. */
const GAP = 6;
const EDGE = 8;
const MAX_HEIGHT = 288;

/**
 * Shows `popover` in the browser's top layer, pinned under `anchor` (or above it when there is
 * more room there). The top layer keeps the popup above dialogs and outside any parent's
 * `overflow` clipping. The position follows scrolling and resizing while open.
 *
 * `fit: "anchor"` gives a list the control's width and caps its height; `fit: "content"` keeps
 * the popup's own size (a calendar) and only shifts it left to stay inside the window.
 */
export function useAnchoredPopover(
  open: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  popoverRef: RefObject<HTMLElement | null>,
  fit: "anchor" | "content" = "anchor",
) {
  useLayoutEffect(() => {
    const popover = popoverRef.current;
    const anchor = anchorRef.current;
    if (!open || !popover || !anchor) return;

    popover.showPopover();
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - GAP - EDGE;
      const spaceAbove = rect.top - GAP - EDGE;
      const flip = popover.scrollHeight > spaceBelow && spaceAbove > spaceBelow;
      const space = flip ? spaceAbove : spaceBelow;

      if (fit === "anchor") {
        popover.style.left = `${rect.left}px`;
        popover.style.width = `${rect.width}px`;
        popover.style.maxHeight = `${Math.min(MAX_HEIGHT, space)}px`;
      } else {
        const maxLeft = window.innerWidth - popover.offsetWidth - EDGE;
        popover.style.left = `${Math.max(EDGE, Math.min(rect.left, maxLeft))}px`;
        popover.style.maxHeight = `${space}px`;
      }
      popover.style.top = flip ? "auto" : `${rect.bottom + GAP}px`;
      popover.style.bottom = flip ? `${window.innerHeight - rect.top + GAP}px` : "auto";
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);

    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      if (popover.isConnected && popover.matches(":popover-open")) popover.hidePopover();
    };
  }, [open, anchorRef, popoverRef, fit]);
}

export type ListboxOption = { value: string; label: string };

/** Id of one option, for `aria-activedescendant` on the control that owns the list. */
export function listboxOptionId(listId: string, index: number): string {
  return `${listId}-option-${index}`;
}

type ListboxPopupProps = {
  id: string;
  /** Id of the visible label, which also names the list. */
  labelledBy: string;
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  options: readonly ListboxOption[];
  /** Highlighted option (keyboard or pointer); -1 for none. */
  activeIndex: number;
  /** The chosen option, marked with a check. Leave out for suggestion lists. */
  selectedIndex?: number;
  onActiveChange: (index: number) => void;
  onSelect: (index: number) => void;
};

/**
 * The styled option list shared by `SelectField` and the tag suggestions. Focus stays on the
 * owning control (it tracks the highlighted option with `aria-activedescendant`), so pressing
 * the list must not move focus: mousedown is cancelled.
 */
export function ListboxPopup({
  id,
  labelledBy,
  open,
  anchorRef,
  options,
  activeIndex,
  selectedIndex,
  onActiveChange,
  onSelect,
}: ListboxPopupProps) {
  const listRef = useRef<HTMLUListElement>(null);
  useAnchoredPopover(open, anchorRef, listRef);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    listRef.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  return (
    <ul
      ref={listRef}
      id={id}
      popover="manual"
      role="listbox"
      aria-labelledby={labelledBy}
      tabIndex={-1}
      onMouseDown={(event) => event.preventDefault()}
      className="m-0 inset-auto overflow-y-auto overscroll-contain rounded-xl border-2 border-line bg-surface p-1.5 text-foreground shadow-hard"
    >
      {options.map((option, index) => {
        const isActive = index === activeIndex;
        const isSelected = selectedIndex === undefined ? isActive : index === selectedIndex;
        return (
          <li
            key={option.value}
            id={listboxOptionId(id, index)}
            role="option"
            aria-selected={isSelected}
            onPointerMove={() => {
              if (!isActive) onActiveChange(index);
            }}
            onClick={() => onSelect(index)}
            className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-base ${
              isActive ? "bg-lavender" : ""
            } ${selectedIndex !== undefined && isSelected ? "font-semibold" : ""}`}
          >
            <span className="min-w-0 wrap-anywhere">{option.label}</span>
            {selectedIndex !== undefined && isSelected ? (
              <CheckIcon width={16} height={16} aria-hidden="true" className="shrink-0" />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
