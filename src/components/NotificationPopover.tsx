"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCheck,
  KeyRound,
  Sparkles,
} from "lucide-react";
import { usePagewise } from "@/context/PagewiseContext";
import { formatRelativeTime } from "@/lib/schemas";

interface NotificationItem {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  href: string;
  icon: "key" | "weak" | "library" | "sparkle" | "error";
  unread: boolean;
}

export function NotificationPopover() {
  const {
    activeProvider,
    geminiApiKey,
    ollamaModel,
    ollamaEndpoint,
    weakTopics,
    documents,
    mcqs,
    recentEvents,
  } = usePagewise();
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  const hasAiConfigured =
    activeProvider === "ollama"
      ? ollamaEndpoint.trim().length > 0 && ollamaModel.trim().length > 0
      : geminiApiKey.trim().length > 0;

  const items: NotificationItem[] = useMemo(() => {
    const list: NotificationItem[] = [];

    // 1. Live AI provider status
    list.push({
      id: hasAiConfigured ? `notif-ai-ready-${activeProvider}` : "notif-ai-missing",
      title:
        activeProvider === "ollama"
          ? `Local Ollama Active (${ollamaModel})`
          : hasAiConfigured
            ? "Gemini AI Ready"
            : "No AI key configured",
      description:
        activeProvider === "ollama"
          ? `Using local Ollama at ${ollamaEndpoint} to generate grounded MCQs.`
          : hasAiConfigured
            ? "Gemini API key is saved locally in this browser on your device."
            : "Add a Gemini API key or select Local Ollama in Settings to generate MCQs.",
      timestamp: "Live",
      href: "/settings",
      icon: "key",
      unread: !readIds.includes(
        hasAiConfigured ? `notif-ai-ready-${activeProvider}` : "notif-ai-missing"
      ),
    });

    // 2. Real session events (extractions, extraction errors, MCQ generation)
    for (const evt of recentEvents.slice(0, 3)) {
      list.push({
        id: evt.id,
        title: evt.title,
        description: evt.description,
        timestamp: formatRelativeTime(evt.timestampMs),
        href: evt.href,
        icon:
          evt.kind === "error"
            ? "error"
            : evt.kind === "generated"
              ? "sparkle"
              : "library",
        unread: !readIds.includes(evt.id),
      });
    }

    // 3. Real weak topics detected from IndexedDB attempts
    if (weakTopics.length > 0) {
      const topWeak = weakTopics[0];
      const weakId = `notif-weak-${weakTopics.length}-${topWeak.topic}`;
      list.push({
        id: weakId,
        title: `${weakTopics.length} weak ${weakTopics.length === 1 ? "topic" : "topics"} below 75%`,
        description: `${topWeak.topic} is at ${topWeak.accuracy}% accuracy. Launch Retry Incorrect in Results.`,
        timestamp: "IndexedDB",
        href: "/results",
        icon: "weak",
        unread: !readIds.includes(weakId),
      });
    }

    // 4. Local library status
    const libId = `notif-lib-${documents.length}-${mcqs.length}`;
    if (documents.length === 0) {
      list.push({
        id: libId,
        title: "Local Study Library is empty",
        description:
          "Upload a PDF, PPTX, DOCX, TXT, or MD file to extract chunks and start practicing.",
        timestamp: "Ready",
        href: "/library",
        icon: "library",
        unread: !readIds.includes(libId),
      });
    } else if (recentEvents.length === 0) {
      list.push({
        id: libId,
        title: `${documents.length} local ${documents.length === 1 ? "deck" : "decks"} persisted`,
        description: `${mcqs.length} source-grounded MCQs stored privately in browser IndexedDB.`,
        timestamp: "Synced",
        href: "/library",
        icon: "library",
        unread: !readIds.includes(libId),
      });
    }

    return list.slice(0, 5);
  }, [
    activeProvider,
    documents.length,
    hasAiConfigured,
    mcqs.length,
    ollamaEndpoint,
    ollamaModel,
    readIds,
    recentEvents,
    weakTopics,
  ]);

  const unreadCount = items.filter((item) => item.unread).length;

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function markAllRead() {
    setReadIds((prev) => Array.from(new Set([...prev, ...items.map((i) => i.id)])));
  }

  function markSingleRead(id: string) {
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function renderIcon(kind: NotificationItem["icon"]) {
    switch (kind) {
      case "key":
        return <KeyRound className="size-4" aria-hidden="true" />;
      case "weak":
        return <AlertTriangle className="size-4" aria-hidden="true" />;
      case "library":
        return <BookOpen className="size-4" aria-hidden="true" />;
      case "sparkle":
        return <Sparkles className="size-4" aria-hidden="true" />;
      case "error":
        return <AlertCircle className="size-4" aria-hidden="true" />;
    }
  }

  return (
    <div ref={containerRef} className="relative order-2 sm:order-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications (all read)"
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        className="pw-focus relative flex size-11 items-center justify-center rounded-full bg-white text-[#161618] shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-transform duration-150 hover:bg-[#fafafa] active:scale-95"
      >
        <Bell className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
        <AnimatePresence>
          {unreadCount > 0 ? (
            <motion.span
              key="unread-badge"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ type: "spring", stiffness: 450, damping: 24 }}
              className="pw-num absolute -right-0.5 -top-0.5 flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-[#d4f160] px-1 text-[10px] font-extrabold text-[#161618] ring-2 ring-[#e6e7e9]"
            >
              {unreadCount}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            key="notification-popover"
            role="dialog"
            aria-label="Notifications"
            initial={{ opacity: 0, scale: 0.94, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-0 top-[calc(100%+10px)] z-50 w-[336px] max-w-[calc(100vw-32px)] origin-top-right overflow-hidden rounded-[24px] bg-[#19191b] p-4 text-white shadow-[0_24px_54px_rgba(0,0,0,0.32)] ring-1 ring-white/10"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-[14.5px] font-bold tracking-[-0.01em] text-white">
                  Notifications
                </h2>
                {unreadCount > 0 ? (
                  <span className="pw-num shrink-0 whitespace-nowrap rounded-full bg-[#d4f160] px-2 py-0.5 text-[10.5px] font-extrabold text-[#161618]">
                    {unreadCount} new
                  </span>
                ) : null}
              </div>

              <button
                type="button"
                disabled={unreadCount === 0}
                onClick={markAllRead}
                className="pw-focus-dark inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-[#d4f160] transition-colors hover:bg-white/10 disabled:cursor-default disabled:opacity-40"
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                <span>Mark all as read</span>
              </button>
            </div>

            {/* Staggered Notification List */}
            <div className="mt-2.5 space-y-1.5">
              {items.map((item, idx) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, x: 20, filter: "blur(10px)" }}
                  animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                  transition={{
                    delay: idx * 0.055,
                    duration: 0.3,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                >
                  <Link
                    href={item.href}
                    onClick={() => {
                      markSingleRead(item.id);
                      setOpen(false);
                    }}
                    className={`pw-focus-dark group flex items-start gap-3 rounded-[16px] p-2.5 transition-colors ${
                      item.unread
                        ? "bg-white/[0.07] hover:bg-white/[0.11]"
                        : "bg-transparent hover:bg-white/[0.05]"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${
                        item.icon === "error"
                          ? "bg-[#f97316] text-white"
                          : item.unread
                            ? "bg-[#d4f160] text-[#161618]"
                            : "bg-white/10 text-white/70"
                      }`}
                    >
                      {renderIcon(item.icon)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[12.5px] font-bold text-white">
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[10.5px] font-medium text-white/45">
                          {item.timestamp}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-[1.42] text-white/70">
                        {item.description}
                      </p>
                    </div>

                    {item.unread ? (
                      <span
                        className="mt-2 size-2 shrink-0 rounded-full bg-[#d4f160]"
                        aria-label="Unread"
                      />
                    ) : null}
                  </Link>
                </motion.div>
              ))}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
