"use client";

import { Check, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

type DeleteState = "idle" | "holding" | "deleted";

const HOLD_MS = 1600;
const RESET_MS = 1800;

function ButtonContent({
  deleted,
  label = "Hold to delete",
  deletedLabel = "Deleted",
  iconSize = 18,
}: {
  deleted: boolean;
  label?: string;
  deletedLabel?: string;
  iconSize?: number;
}) {
  return (
    <span className="inline-flex items-center gap-[8px]">
      <span className="grid shrink-0" aria-hidden="true">
        <Trash2
          className="[grid-area:1/1] [transition:opacity_.24s_ease,transform_.32s_cubic-bezier(.16,1,.3,1)] data-[active=false]:opacity-0 data-[active=false]:[transform:scale(.5)] motion-reduce:transition-none"
          data-active={!deleted}
          size={iconSize}
          strokeWidth={2}
        />
        <Check
          className="[grid-area:1/1] [transition:opacity_.24s_ease,transform_.32s_cubic-bezier(.16,1,.3,1)] data-[active=false]:opacity-0 data-[active=false]:[transform:scale(.5)] motion-reduce:transition-none"
          data-active={deleted}
          size={iconSize}
          strokeWidth={2.4}
        />
      </span>
      <span className="grid">
        <span
          className="justify-self-start whitespace-nowrap [grid-area:1/1] [transition:opacity_.24s_ease,transform_.32s_cubic-bezier(.16,1,.3,1),filter_.24s_ease,visibility_.24s] data-[active=false]:invisible data-[active=false]:opacity-0 data-[active=false]:[transform:translateY(6px)] data-[active=false]:[filter:blur(2px)] motion-reduce:transition-none"
          data-active={!deleted}
        >
          {label}
        </span>
        <span
          className="justify-self-start whitespace-nowrap [grid-area:1/1] [transition:opacity_.24s_ease,transform_.32s_cubic-bezier(.16,1,.3,1),filter_.24s_ease,visibility_.24s] data-[active=false]:invisible data-[active=false]:opacity-0 data-[active=false]:[transform:translateY(6px)] data-[active=false]:[filter:blur(2px)] motion-reduce:transition-none"
          data-active={deleted}
        >
          {deletedLabel}
        </span>
      </span>
    </span>
  );
}

export interface HoldToDeleteButtonProps {
  onDelete?: () => void;
  label?: string;
  deletedLabel?: string;
  size?: "default" | "sm";
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function HoldToDeleteButton({
  onDelete,
  label = "Hold to delete",
  deletedLabel = "Deleted",
  size = "default",
  disabled = false,
  ariaLabel,
  className = "",
}: HoldToDeleteButtonProps) {
  const [state, setState] = useState<DeleteState>("idle");
  const onDeleteRef = useRef(onDelete);
  onDeleteRef.current = onDelete;

  useEffect(() => {
    if (state === "idle") return;
    const timeout = window.setTimeout(
      () => {
        if (state === "holding") {
          setState("deleted");
          onDeleteRef.current?.();
        } else {
          setState("idle");
        }
      },
      state === "holding" ? HOLD_MS : RESET_MS
    );
    return () => window.clearTimeout(timeout);
  }, [state]);

  const start = () => {
    if (disabled) return;
    setState((current) => (current === "idle" ? "holding" : current));
  };

  const cancel = () =>
    setState((current) => (current === "holding" ? "idle" : current));

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button === 0) start();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) start();
  };

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === " " || event.key === "Enter") cancel();
  };

  const sizeClasses =
    size === "sm"
      ? "h-[38px] px-3.5 text-[12.5px]"
      : "h-[48px] px-[22px] text-[15px]";
  const iconSize = size === "sm" ? 15 : 18;
  const isDeleted = state === "deleted";

  return (
    <button
      type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        className={`group relative inline-flex cursor-pointer appearance-none items-center justify-center overflow-hidden rounded-full border-0 bg-[#121418] [font-family:inherit] font-medium leading-none tracking-[-.01em] text-[#f2f4f6] [box-shadow:inset_0_0_0_1px_#2b2f36,0_8px_20px_rgba(0,0,0,.22),0_8px_28px_rgba(249,115,22,0)] data-[state=holding]:[box-shadow:inset_0_0_0_1px_#2b2f36,0_10px_24px_rgba(0,0,0,.3),0_8px_28px_rgba(249,115,22,.55)] data-[state=deleted]:[box-shadow:inset_0_0_0_1px_#2b2f36,0_10px_24px_rgba(0,0,0,.3),0_8px_28px_rgba(249,115,22,.55)] select-none [-webkit-touch-callout:none] touch-manipulation [transition:transform_.25s_cubic-bezier(.16,1,.3,1),background-color_.2s_ease,box-shadow_.5s_cubic-bezier(.16,1,.3,1)] data-[state=holding]:[transition:transform_.25s_cubic-bezier(.16,1,.3,1),background-color_.2s_ease,box-shadow_1.6s_linear] hover:data-[state=idle]:bg-[#1b1e23] motion-safe:data-[state=holding]:[transform:scale(.97)] data-[state=deleted]:cursor-default motion-safe:data-[state=deleted]:[animation:hold-delete-pulse_.8s_cubic-bezier(.16,1,.3,1)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f97316] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:data-[state=idle]:[transition:none] motion-reduce:data-[state=deleted]:[transition:none] motion-reduce:data-[state=holding]:[transition:box-shadow_1.6s_linear] ${sizeClasses} ${className}`}
        data-state={state}
        onPointerDown={handlePointerDown}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBlur={cancel}
        onContextMenu={(event) => event.preventDefault()}
      >
        <ButtonContent
          deleted={isDeleted}
          deletedLabel={deletedLabel}
          label={label}
          iconSize={iconSize}
        />
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#f97316] text-white [clip-path:inset(0_100%_0_0)] [transition:clip-path_.5s_cubic-bezier(.16,1,.3,1)] group-data-[state=holding]:[clip-path:inset(0)] group-data-[state=holding]:[transition:clip-path_1.6s_linear] group-data-[state=deleted]:[clip-path:inset(0)] motion-reduce:group-data-[state=idle]:[transition:none] motion-reduce:group-data-[state=deleted]:[transition:none]"
          aria-hidden="true"
        >
          <ButtonContent
            deleted={isDeleted}
            deletedLabel={deletedLabel}
            label={label}
            iconSize={iconSize}
          />
        </span>
      </button>
  );
}
