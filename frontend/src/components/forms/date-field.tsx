"use client";

import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";
import { iconButtonClass } from "@/components/ui/styles";
import { toDateInputValue } from "@/lib/expiry";
import { controlClass, FieldMessages, labelClass, useFieldIds } from "./fields";
import { useAnchoredPopover } from "./listbox";

/** Six weeks always, so the calendar keeps its height from month to month. */
const GRID_DAYS = 42;

/** Local midnight of a yyyy-mm-dd value, or null when it is empty or malformed. */
function parseDay(value: string | undefined): Date | null {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function addDays(day: Date, amount: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + amount);
}

/** Same day of another month, or that month's last day when it is shorter (Jan 31 + 1 = Feb 28). */
function addMonths(day: Date, amount: number): Date {
  const lastDay = new Date(day.getFullYear(), day.getMonth() + amount + 1, 0).getDate();
  return new Date(day.getFullYear(), day.getMonth() + amount, Math.min(day.getDate(), lastDay));
}

function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

const WEEKDAYS = Array.from({ length: 7 }, (_, index) => new Date(2023, 0, 1 + index)); // Sunday first

type DateFieldProps = {
  label: string;
  name: string;
  /** The chosen day as yyyy-mm-dd, or "" for none. */
  value: string;
  onChange: (value: string) => void;
  /** First and last days that can be picked, as yyyy-mm-dd. */
  min?: string;
  max?: string;
  placeholder?: string;
  hint?: string;
  error?: string;
  className?: string;
};

/**
 * Date picker styled like the other fields, replacing the browser's native date input.
 * The button opens a calendar in the top layer (so dialogs can't clip it), following the
 * WAI-ARIA "date picker dialog" pattern: focus moves to the chosen day; the arrow keys move by
 * day and week, Home and End to the week's ends, Page Up and Page Down by month (with Shift, by
 * year); Enter or Space picks the day and Escape closes. A hidden input carries the value.
 */
export function DateField({
  label,
  name,
  value,
  onChange,
  min,
  max,
  placeholder = "Pick a date",
  hint,
  error,
  className,
}: DateFieldProps) {
  const { id, hintId, errorId, describedBy } = useFieldIds(name, hint, error);
  const labelId = `${id}-label`;
  const calendarId = `${id}-calendar`;
  const headingId = `${id}-heading`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLTableElement>(null);
  /** Set when the focused day should take keyboard focus after the next render. */
  const focusDayOnRenderRef = useRef(false);

  const selected = parseDay(value);
  const minDay = parseDay(min);
  const maxDay = parseDay(max);
  const [open, setOpen] = useState(false);
  const [focusDay, setFocusDay] = useState(() => selected ?? startOfToday());

  useAnchoredPopover(open, buttonRef, popoverRef, "content");

  useEffect(() => {
    if (!open || !focusDayOnRenderRef.current) return;
    focusDayOnRenderRef.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${toDateInputValue(focusDay)}"]`)?.focus();
  }, [open, focusDay]);

  function isOutOfRange(day: Date): boolean {
    return (minDay !== null && day < minDay) || (maxDay !== null && day > maxDay);
  }

  function clampToRange(day: Date): Date {
    if (minDay && day < minDay) return minDay;
    if (maxDay && day > maxDay) return maxDay;
    return day;
  }

  function moveFocus(day: Date) {
    focusDayOnRenderRef.current = true;
    setFocusDay(clampToRange(day));
  }

  function openCalendar() {
    moveFocus(selected ?? startOfToday());
    setOpen(true);
  }

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  function choose(day: Date) {
    if (isOutOfRange(day)) return;
    onChange(toDateInputValue(day));
    close(true);
  }

  function handleDayKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focusDay, -1),
      ArrowRight: () => addDays(focusDay, 1),
      ArrowUp: () => addDays(focusDay, -7),
      ArrowDown: () => addDays(focusDay, 7),
      Home: () => addDays(focusDay, -focusDay.getDay()),
      End: () => addDays(focusDay, 6 - focusDay.getDay()),
      PageUp: () => addMonths(focusDay, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focusDay, event.shiftKey ? 12 : 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    moveFocus(move());
  }

  function handleCalendarKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape") return;
    // Close only the calendar, not a dialog the field sits in.
    event.preventDefault();
    event.stopPropagation();
    close(true);
  }

  /** Closes when focus leaves for anything but the calendar or its own button (which toggles it). */
  function handleCalendarBlur(event: FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget;
    if (next && (popoverRef.current?.contains(next) || next === buttonRef.current)) return;
    setOpen(false);
  }

  const monthStart = new Date(focusDay.getFullYear(), focusDay.getMonth(), 1);
  const gridStart = addDays(monthStart, -monthStart.getDay());
  const days = Array.from({ length: GRID_DAYS }, (_, index) => addDays(gridStart, index));
  const weeks = Array.from({ length: GRID_DAYS / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));
  const todayValue = toDateInputValue(startOfToday());
  const focusValue = toDateInputValue(focusDay);
  const previousMonthDisabled = minDay !== null && addDays(monthStart, -1) < minDay;
  const nextMonthDisabled =
    maxDay !== null && new Date(focusDay.getFullYear(), focusDay.getMonth() + 1, 1) > maxDay;

  return (
    <div className={className}>
      {/* Not `htmlFor`: a label "clicks" the button it points to, which would open the calendar. */}
      <span id={labelId} onClick={() => buttonRef.current?.focus()} className={labelClass}>
        {label}
      </span>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={calendarId}
        aria-labelledby={`${labelId} ${id}`}
        aria-describedby={describedBy}
        // `aria-invalid` isn't allowed on a button; the error is read through `aria-describedby`.
        data-invalid={Boolean(error)}
        onClick={() => (open ? close(false) : openCalendar())}
        onKeyDown={(event) => {
          if (open || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
          event.preventDefault();
          openCalendar();
        }}
        className={`${controlClass} flex items-center justify-between gap-3 text-left data-[invalid=true]:bg-pink/20`}
      >
        <span className={`min-w-0 truncate ${selected ? "" : "text-muted"}`}>
          {selected
            ? selected.toLocaleDateString(undefined, {
                weekday: "short",
                year: "numeric",
                month: "short",
                day: "numeric",
              })
            : placeholder}
        </span>
        <CalendarIcon width={18} height={18} aria-hidden="true" className="shrink-0" />
      </button>
      <input type="hidden" name={name} value={value} />
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />

      <div
        ref={popoverRef}
        id={calendarId}
        popover="manual"
        role="dialog"
        aria-labelledby={headingId}
        tabIndex={-1}
        onKeyDown={handleCalendarKeyDown}
        onBlur={handleCalendarBlur}
        className="m-0 inset-auto w-max max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-2xl border-2 border-line bg-surface p-3 text-foreground shadow-hard"
      >
        {open ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Previous month"
                title="Previous month"
                aria-disabled={previousMonthDisabled}
                onClick={() => !previousMonthDisabled && setFocusDay(clampToRange(addMonths(focusDay, -1)))}
                className={`${iconButtonClass} aria-disabled:pointer-events-none aria-disabled:opacity-40`}
              >
                <ChevronLeftIcon width={18} height={18} />
              </button>
              <h2 id={headingId} aria-live="polite" className="font-display text-base font-semibold">
                {focusDay.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
              </h2>
              <button
                type="button"
                aria-label="Next month"
                title="Next month"
                aria-disabled={nextMonthDisabled}
                onClick={() => !nextMonthDisabled && setFocusDay(clampToRange(addMonths(focusDay, 1)))}
                className={`${iconButtonClass} aria-disabled:pointer-events-none aria-disabled:opacity-40`}
              >
                <ChevronRightIcon width={18} height={18} />
              </button>
            </div>

            <table ref={gridRef} role="grid" aria-labelledby={headingId} className="mt-3 w-full border-collapse">
              <thead>
                <tr>
                  {WEEKDAYS.map((weekday) => (
                    <th
                      key={weekday.getDay()}
                      scope="col"
                      abbr={weekday.toLocaleDateString(undefined, { weekday: "long" })}
                      className="pb-1 text-center font-mono text-xs font-medium text-muted"
                    >
                      {weekday.toLocaleDateString(undefined, { weekday: "narrow" })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/*
                  Rows and cells are keyed by position, not date: a month change then reuses the
                  focused button instead of removing it, which would blur and close the calendar.
                */}
                {weeks.map((week, weekIndex) => (
                  <tr key={weekIndex}>
                    {week.map((day, dayIndex) => {
                      const dayValue = toDateInputValue(day);
                      const isSelected = dayValue === value;
                      const isToday = dayValue === todayValue;
                      const isOtherMonth = day.getMonth() !== focusDay.getMonth();
                      const disabled = isOutOfRange(day);
                      const tone = isSelected
                        ? "border-line bg-accent font-semibold text-accent-contrast shadow-hard-sm"
                        : isToday
                          ? "border-dashed border-line font-semibold"
                          : "border-transparent";
                      const state = disabled
                        ? "cursor-not-allowed text-muted/50 line-through"
                        : `cursor-pointer ${isSelected ? "" : "hover:bg-lavender"} ${isOtherMonth ? "text-muted" : ""}`;
                      return (
                        <td key={dayIndex} role="gridcell" aria-selected={isSelected} className="p-0.5 text-center">
                          <button
                            type="button"
                            data-day={dayValue}
                            tabIndex={dayValue === focusValue ? 0 : -1}
                            aria-label={day.toLocaleDateString(undefined, {
                              weekday: "long",
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                            })}
                            aria-current={isToday ? "date" : undefined}
                            aria-disabled={disabled}
                            onClick={() => choose(day)}
                            // Keeps the arrow keys moving from the day actually focused. Not for days of
                            // the next or previous month: switching month on mousedown would put a
                            // different day under the pointer before the click lands.
                            onFocus={() => !isOtherMonth && dayValue !== focusValue && setFocusDay(day)}
                            onKeyDown={handleDayKeyDown}
                            className={`size-9 rounded-lg border-2 text-sm tabular-nums focus-visible:outline-offset-1 ${tone} ${state}`}
                          >
                            {day.getDate()}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </div>
    </div>
  );
}
