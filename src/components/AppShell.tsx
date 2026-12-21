"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  FileUp,
  LayoutGrid,
  Menu,
  Pencil,
  Search,
  Settings2,
  Target,
  UploadCloud,
  X,
} from "lucide-react";
import {
  getProfileInitials,
  getProfileSubtitle,
} from "@/lib/profile";
import { formatUnitCitation, formatUnitLabel } from "@/lib/schemas";
import { usePagewise } from "@/context/PagewiseContext";
import { NotificationPopover } from "@/components/NotificationPopover";
import { OnboardingGate } from "@/components/OnboardingGate";
import {
  AnimatedUploadButton,
  type AnimatedUploadButtonHandle,
} from "@/components/AnimatedUploadButton";

function PagewiseMark({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M13 3C7.477 3 3 7.477 3 13H13V3Z" fill="#d4f160" />
      <path d="M15 3V13H25C25 7.477 20.523 3 15 3Z" fill="#ffffff" />
      <path d="M3 15C3 20.523 7.477 25 13 25V15H3Z" fill="#d4f160" />
      <rect x="15" y="15" width="8" height="8" rx="4" fill="#b8b2f3" />
    </svg>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    studentProfile,
    setProfileEditorOpen,
    documents,
    mcqs,
    weakTopics,
    searchQuery,
    setSearchQuery,
    setPracticePreset,
    triggerUploadPrompt,
    uploadStudyFiles,
    isUploadingFiles,
    statusBanner,
    dismissBanner,
  } = usePagewise();

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [profilePopoverOpen, setProfilePopoverOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [globalDragActive, setGlobalDragActive] = useState(false);
  const [sidebarCardDragOver, setSidebarCardDragOver] = useState(false);
  const [sidebarUploadProgress, setSidebarUploadProgress] = useState<number>(0);

  const profilePopoverRef = useRef<HTMLDivElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const windowDragDepthRef = useRef(0);
  const sidebarDragDepthRef = useRef(0);
  const desktopSidebarUploadRef = useRef<AnimatedUploadButtonHandle>(null);
  const mobileSidebarUploadRef = useRef<AnimatedUploadButtonHandle>(null);

  useEffect(() => {
    setMobileDrawerOpen(false);
    setProfilePopoverOpen(false);
    windowDragDepthRef.current = 0;
    sidebarDragDepthRef.current = 0;
    setGlobalDragActive(false);
    setSidebarCardDragOver(false);
  }, [pathname]);

  useEffect(() => {
    if (isUploadingFiles) {
      windowDragDepthRef.current = 0;
      sidebarDragDepthRef.current = 0;
      setGlobalDragActive(false);
      setSidebarCardDragOver(false);
    }
  }, [isUploadingFiles]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node;
      if (profilePopoverRef.current && !profilePopoverRef.current.contains(target)) {
        setProfilePopoverOpen(false);
      }
      if (searchWrapRef.current && !searchWrapRef.current.contains(target)) {
        setSearchFocused(false);
      }
    }

    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMobileDrawerOpen(false);
        setProfilePopoverOpen(false);
        setSearchFocused(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    if (!statusBanner) return;
    const timer = window.setTimeout(() => dismissBanner(), 4800);
    return () => window.clearTimeout(timer);
  }, [statusBanner, dismissBanner]);

  // Global window-level file drag-and-drop handler across the entire app
  useEffect(() => {
    function hasFiles(e: DragEvent): boolean {
      const dt = e.dataTransfer;
      if (!dt) return false;
      if (dt.types && Array.from(dt.types).includes("Files")) return true;
      if (dt.items && Array.from(dt.items).some((item) => item.kind === "file")) {
        return true;
      }
      return false;
    }

    function resetWindowDrag() {
      windowDragDepthRef.current = 0;
      setGlobalDragActive(false);
    }

    function onWindowDragEnter(e: DragEvent) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      windowDragDepthRef.current += 1;
      setGlobalDragActive(true);
    }

    function onWindowDragOver(e: DragEvent) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = "copy";
      }
    }

    function onWindowDragLeave(e: DragEvent) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      windowDragDepthRef.current = Math.max(0, windowDragDepthRef.current - 1);
      if (windowDragDepthRef.current === 0 || e.relatedTarget === null) {
        resetWindowDrag();
      }
    }

    function onWindowDropCapture() {
      // Always clear the overlay on any drop, even when a child dropzone calls stopPropagation()
      resetWindowDrag();
    }

    function onWindowDrop(e: DragEvent) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      resetWindowDrag();

      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        const fileArray = Array.from(files);
        if (pathname !== "/library") {
          router.push("/library");
        }
        void uploadStudyFiles(fileArray);
      }
    }

    window.addEventListener("dragenter", onWindowDragEnter);
    window.addEventListener("dragover", onWindowDragOver);
    window.addEventListener("dragleave", onWindowDragLeave);
    window.addEventListener("drop", onWindowDropCapture, true);
    window.addEventListener("drop", onWindowDrop);
    window.addEventListener("dragend", resetWindowDrag);
    window.addEventListener("blur", resetWindowDrag);
    return () => {
      window.removeEventListener("dragenter", onWindowDragEnter);
      window.removeEventListener("dragover", onWindowDragOver);
      window.removeEventListener("dragleave", onWindowDragLeave);
      window.removeEventListener("drop", onWindowDropCapture, true);
      window.removeEventListener("drop", onWindowDrop);
      window.removeEventListener("dragend", resetWindowDrag);
      window.removeEventListener("blur", resetWindowDrag);
    };
  }, [pathname, router, uploadStudyFiles]);

  const docMap = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  const navItems = useMemo(
    () => [
      { label: "Dashboard", href: "/", icon: LayoutGrid, badge: null },
      {
        label: "Study Library",
        href: "/library",
        icon: BookOpen,
        badge: documents.length > 0 ? documents.length : null,
      },
      { label: "Practice", href: "/practice", icon: Target, badge: null },
      {
        label: "Results",
        href: "/results",
        icon: BarChart3,
        badge: weakTopics.length > 0 ? weakTopics.length : null,
      },
      { label: "Settings", href: "/settings", icon: Settings2, badge: null },
    ],
    [documents.length, weakTopics.length]
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { docs: [], questions: [] };
    const docs = documents
      .filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.fileName.toLowerCase().includes(q) ||
          d.fileType.toLowerCase().includes(q) ||
          (d.topics ?? []).some((t) => t.toLowerCase().includes(q))
      )
      .slice(0, 4);
    const questions = mcqs
      .filter(
        (m) =>
          m.question.toLowerCase().includes(q) ||
          m.topic.toLowerCase().includes(q)
      )
      .slice(0, 3);
    return { docs, questions };
  }, [documents, mcqs, searchQuery]);

  function handleQuickUploadClick() {
    setMobileDrawerOpen(false);
    triggerUploadPrompt();
    if (pathname !== "/library") {
      router.push("/library?upload=1");
    }
  }

  async function handleSidebarUpload(files: File[]) {
    if (files.length === 0) return;
    sidebarDragDepthRef.current = 0;
    windowDragDepthRef.current = 0;
    setSidebarCardDragOver(false);
    setGlobalDragActive(false);
    setSidebarUploadProgress(15);

    const result = await uploadStudyFiles(files, {
      onProgress: (percent) => {
        setSidebarUploadProgress(percent);
      },
    });

    if (result.succeeded.length > 0) {
      setSidebarUploadProgress(100);
      if (pathname !== "/library") {
        router.push("/library");
      }
    }

    if (result.errors.length > 0 && result.succeeded.length === 0) {
      setSidebarUploadProgress(0);
      throw new Error(result.errors[0].message);
    }
  }

  function handleSidebarCardDragEnter(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    const dt = e.dataTransfer;
    const hasFiles =
      Boolean(dt?.types && Array.from(dt.types).includes("Files")) ||
      Boolean(dt?.items && Array.from(dt.items).some((item) => item.kind === "file"));
    if (hasFiles) {
      sidebarDragDepthRef.current += 1;
      setSidebarCardDragOver(true);
      setGlobalDragActive(false);
    }
  }

  function handleSidebarCardDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
  }

  function handleSidebarCardDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    sidebarDragDepthRef.current = Math.max(0, sidebarDragDepthRef.current - 1);
    if (sidebarDragDepthRef.current === 0) {
      setSidebarCardDragOver(false);
    }
  }

  function handleSidebarCardDropCapture() {
    sidebarDragDepthRef.current = 0;
    windowDragDepthRef.current = 0;
    setSidebarCardDragOver(false);
    setGlobalDragActive(false);
  }

  function handleSidebarCardDrop(
    e: React.DragEvent<HTMLDivElement>,
    isMobile: boolean
  ) {
    e.preventDefault();
    e.stopPropagation();
    sidebarDragDepthRef.current = 0;
    windowDragDepthRef.current = 0;
    setSidebarCardDragOver(false);
    setGlobalDragActive(false);

    const dropped = Array.from(e.dataTransfer?.files ?? []);
    if (dropped.length > 0) {
      const targetRef = isMobile ? mobileSidebarUploadRef : desktopSidebarUploadRef;
      void targetRef.current?.submitFiles(dropped);
    }
  }

  function renderSidebarContent(isMobile = false) {
    return (
      <div className="flex h-full flex-col justify-between">
        <div>
          <div className="flex items-center justify-between px-3 pt-1 pb-7">
            <Link
              href="/"
              className="pw-focus-dark inline-flex items-center gap-2.5 rounded-full py-1 pr-2"
            >
              <PagewiseMark size={26} />
              <span
                translate="no"
                className="text-[20px] font-bold tracking-[-0.03em] text-white"
              >
                Pagewise
              </span>
            </Link>
            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation drawer"
                className="pw-focus-dark flex size-11 items-center justify-center rounded-full text-white/75 transition-colors duration-150 hover:bg-white/10 hover:text-white"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <nav
            aria-label={isMobile ? "Mobile Primary" : "Primary"}
            className="relative flex flex-col gap-1.5"
          >
            {(() => {
              const activeIndex = navItems.findIndex((item) =>
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`)
              );
              return activeIndex >= 0 ? (
                <motion.span
                  aria-hidden="true"
                  initial={false}
                  animate={{ y: activeIndex * 52 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute left-0 right-0 top-0 h-[46px] rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.16)]"
                />
              ) : null;
            })()}

            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`pw-focus-dark group relative z-10 flex h-[46px] items-center justify-between rounded-full px-4 text-[14px] transition-colors duration-200 ${
                    isActive
                      ? "font-semibold text-[#161618]"
                      : "font-medium text-[#a2a4ad] hover:bg-white/[0.07] hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`size-[18px] shrink-0 transition-colors duration-200 ${
                        isActive ? "text-[#161618]" : "text-[#9a9ca6] group-hover:text-white"
                      }`}
                      strokeWidth={isActive ? 2.1 : 1.75}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>

                  {item.badge !== null ? (
                    <span
                      className="pw-num flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#d4f160] px-1.5 text-[11.5px] font-bold text-[#161618]"
                      aria-label={`${item.badge} items`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Acid-Lime Local-First Study Quick-Action Card (Full Dropzone + AnimatedUploadButton) */}
        <div
          onDragEnter={handleSidebarCardDragEnter}
          onDragOver={handleSidebarCardDragOver}
          onDragLeave={handleSidebarCardDragLeave}
          onDropCapture={handleSidebarCardDropCapture}
          onDrop={(e) => handleSidebarCardDrop(e, isMobile)}
          className={`mt-6 rounded-[22px] border-2 bg-[#d4f160] p-4 text-[#161618] transition-all duration-150 ${
            sidebarCardDragOver
              ? "border-dashed border-[#161618] shadow-[0_0_0_4px_rgba(212,241,96,0.3)] brightness-105"
              : "border-transparent"
          }`}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#161618]/10">
              <FileUp className="size-4 text-[#161618]" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="rounded-full bg-[#161618]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#161618]">
              IndexedDB
            </span>
          </div>
          <h2 className="text-[15.5px] font-bold tracking-[-0.02em] text-[#161618]">
            Local-First Study
          </h2>
          <p className="mt-1 text-[12px] leading-[1.4] text-[#161618]/80">
            {sidebarCardDragOver
              ? "Drop PDF, PPTX, DOCX, TXT, or MD right here."
              : "Drop PDF, PPTX, DOCX, or MD notes—stored privately in your browser."}
          </p>
          <div className="mt-2">
            <AnimatedUploadButton
              ref={isMobile ? mobileSidebarUploadRef : desktopSidebarUploadRef}
              variant="sidebar"
              onFilesSelected={handleSidebarUpload}
              progress={sidebarUploadProgress}
              disabled={isUploadingFiles}
              externalDragOver={sidebarCardDragOver}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#161618]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#d4f160] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-[#161618]"
      >
        Skip to main content
      </a>

      {/* @arclux/arc-ui live polite announcement region */}
      <arc-announcement politeness="polite" message={statusBanner ?? ""} />

      {/* First-Time Preload / Onboarding & Edit Profile Modal */}
      <OnboardingGate />

      {/* Global Window Drag-and-Drop Overlay (shown on non-library routes unless hovering sidebar card) */}
      <AnimatePresence>
        {globalDragActive && !sidebarCardDragOver && pathname !== "/library" ? (
          <motion.div
            key="global-file-drop-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#161618]/80 p-6 backdrop-blur-[4px]"
          >
            <motion.div
              initial={{ scale: 0.94, y: 8 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, y: 4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex max-w-md flex-col items-center rounded-[28px] border-2 border-dashed border-[#d4f160] bg-[#19191b] px-8 py-10 text-center text-white shadow-[0_28px_70px_rgba(0,0,0,0.45)]"
            >
              <span className="flex size-16 items-center justify-center rounded-full bg-[#d4f160] text-[#161618]">
                <UploadCloud className="size-8" strokeWidth={2} aria-hidden="true" />
              </span>
              <p className="mt-5 text-[20px] font-bold tracking-[-0.025em] text-white">
                Drop PDF, PPTX, DOCX, TXT, or MD to upload
              </p>
              <p className="mt-2 text-[13px] text-white/70">
                Extracted 100% locally in your browser and saved privately to IndexedDB.
              </p>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="flex min-h-screen w-full flex-col bg-[#161618] lg:flex-row">
        {/* Mobile Top Header */}
        <header className="flex items-center justify-between bg-[#161618] px-4 py-3 text-white lg:hidden">
          <Link href="/" className="pw-focus-dark inline-flex items-center gap-2.5 rounded-full py-1">
            <PagewiseMark size={24} />
            <span translate="no" className="text-[18px] font-bold tracking-[-0.03em]">
              Pagewise
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleQuickUploadClick}
              className="pw-focus-dark inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#d4f160] px-3.5 py-2 text-[12.5px] font-bold text-[#161618] active:scale-95"
            >
              <FileUp className="size-3.5" aria-hidden="true" />
              <span>Upload</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-expanded={mobileDrawerOpen}
              aria-controls="mobile-nav-drawer"
              aria-label="Open navigation menu"
              className="pw-focus-dark flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors duration-150 hover:bg-white/15"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Mobile Slide-Over Navigation Drawer */}
        {mobileDrawerOpen ? (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            id="mobile-nav-drawer"
          >
            <button
              type="button"
              aria-label="Close menu backdrop"
              onClick={() => setMobileDrawerOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            />
            <aside className="relative z-10 flex h-full w-[276px] max-w-[84vw] flex-col overflow-y-auto overscroll-contain bg-[#161618] px-4 py-5 text-white shadow-2xl">
              {renderSidebarContent(true)}
            </aside>
          </div>
        ) : null}

        {/* Desktop Left Sidebar — docked flush to top, left, and bottom edges */}
        <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[244px] lg:shrink-0 lg:flex-col lg:px-4 lg:py-6">
          {renderSidebarContent(false)}
        </aside>

        {/* Main Content Canvas (#e6e7e9) filling remaining viewport edge-to-edge */}
        <div className="flex min-h-screen min-w-0 flex-1 flex-col rounded-t-[24px] bg-[#e6e7e9] px-4 py-5 sm:px-6 sm:py-6 lg:rounded-none lg:rounded-tl-[24px] lg:rounded-bl-[24px] lg:px-8 lg:py-7">
          {/* Top Bar inside #e6e7e9 canvas */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Left: Student Profile */}
            <div ref={profilePopoverRef} className="relative order-1">
              <button
                type="button"
                onClick={() => setProfilePopoverOpen((v) => !v)}
                aria-expanded={profilePopoverOpen}
                aria-haspopup="dialog"
                className="pw-focus group inline-flex min-h-[44px] items-center gap-3 rounded-full py-1 pr-2.5 text-left transition-colors duration-150 hover:bg-white/60"
              >
                <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-[#161618] text-[13px] font-bold tracking-tight text-[#d4f160] ring-2 ring-white">
                  {getProfileInitials(studentProfile?.name ?? "PW")}
                  <span
                    className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-[#e6e7e9] bg-[#b8b2f3]"
                    aria-hidden="true"
                  />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[14.5px] font-bold text-[#161618]">
                      {studentProfile?.name ?? "Set Up Profile"}
                    </span>
                    <ChevronDown
                      className={`size-3.5 text-[#666870] transition-transform duration-150 ${
                        profilePopoverOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="block truncate text-[12px] font-medium text-[#61636b]">
                    {getProfileSubtitle(studentProfile)}
                  </span>
                </span>
              </button>

              {profilePopoverOpen ? (
                <div
                  role="dialog"
                  aria-label="Local student study profile"
                  className="absolute left-0 top-[calc(100%+8px)] z-40 w-[282px] rounded-[22px] bg-white p-4 shadow-[0_18px_44px_rgba(0,0,0,0.12)] ring-1 ring-black/5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#666870]">
                      Local Learner Profile
                    </span>
                    <span className="shrink-0 rounded-full bg-[#d4f160] px-2.5 py-0.5 text-[11px] font-bold text-[#161618]">
                      {studentProfile?.inUniversity ? "University" : "Self-Study"}
                    </span>
                  </div>
                  <p className="mt-2 text-[14px] font-bold text-[#161618]">
                    {studentProfile?.name ?? "Guest Learner"}
                  </p>
                  <p className="text-[12px] text-[#666870]">
                    {getProfileSubtitle(studentProfile)}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-[16px] bg-[#f4f5f7] p-2.5 text-center">
                    <div>
                      <p className="pw-num text-[16px] font-bold text-[#161618]">
                        {documents.length}
                      </p>
                      <p className="text-[11px] text-[#666870]">Local Decks</p>
                    </div>
                    <div>
                      <p className="pw-num text-[16px] font-bold text-[#161618]">
                        {weakTopics.length}
                      </p>
                      <p className="text-[11px] text-[#666870]">Weak Topics</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setProfilePopoverOpen(false);
                        setProfileEditorOpen(true);
                      }}
                      className="pw-focus inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full bg-[#161618] py-2 text-[12.5px] font-semibold text-white hover:bg-[#27272b]"
                    >
                      <Pencil className="size-3.5 text-[#d4f160]" aria-hidden="true" />
                      <span>Edit Profile</span>
                    </button>
                    <div className="flex gap-2">
                      <Link
                        href="/practice"
                        onClick={() => setProfilePopoverOpen(false)}
                        className="pw-focus flex-1 rounded-full bg-[#e6e7e9] py-2 text-center text-[12px] font-semibold text-[#161618] hover:bg-[#dadce0]"
                      >
                        Practice
                      </Link>
                      <Link
                        href="/results"
                        onClick={() => setProfilePopoverOpen(false)}
                        className="pw-focus flex-1 rounded-full bg-[#e6e7e9] py-2 text-center text-[12px] font-semibold text-[#161618] hover:bg-[#dadce0]"
                      >
                        Results
                      </Link>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Search Pill */}
            <div
              ref={searchWrapRef}
              className="relative order-3 w-full sm:order-2 sm:ml-auto sm:w-[265px] md:w-[300px]"
            >
              <label htmlFor="pagewise-global-search" className="sr-only">
                Search notes and topics
              </label>
              <div className="flex h-11 items-center gap-2 rounded-full bg-white px-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.03] focus-within:ring-2 focus-within:ring-[#161618]">
                <Search className="size-4 shrink-0 text-[#666870]" strokeWidth={1.9} aria-hidden="true" />
                <input
                  id="pagewise-global-search"
                  name="search"
                  type="search"
                  autoComplete="off"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search notes, topics..."
                  className="w-full min-w-0 bg-transparent text-[13.5px] font-medium text-[#161618] placeholder:text-[#84868e] focus:outline-none"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search query"
                    className="pw-focus flex size-6 shrink-0 items-center justify-center rounded-full bg-[#f1f2f4] text-[#161618] hover:bg-[#e2e4e8]"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              {searchFocused && searchQuery.trim().length > 0 ? (
                <div
                  role="region"
                  aria-label="Search suggestions"
                  className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-[22px] bg-white p-3 shadow-[0_18px_44px_rgba(0,0,0,0.14)] ring-1 ring-black/5 sm:left-auto sm:w-[350px]"
                >
                  {searchMatches.docs.length === 0 && searchMatches.questions.length === 0 ? (
                    <div className="px-2 py-4 text-center">
                      <p className="text-[13px] font-semibold text-[#161618]">
                        No matching notes or questions
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#666870]">
                        Upload a PDF, PPTX, DOCX, TXT, or MD file in Study Library to index it locally.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {searchMatches.docs.length > 0 ? (
                        <div>
                          <p className="px-2 text-[11px] font-semibold text-[#666870]">
                            Study Documents ({searchMatches.docs.length})
                          </p>
                          <div className="mt-1 space-y-1">
                            {searchMatches.docs.map((doc) => (
                              <button
                                key={doc.id}
                                type="button"
                                onClick={() => {
                                  setSearchFocused(false);
                                  router.push("/library");
                                }}
                                className="pw-focus flex w-full items-center justify-between rounded-[14px] px-2.5 py-2 text-left transition-colors hover:bg-[#f3f4f6]"
                              >
                                <span className="min-w-0 pr-2">
                                  <span className="block truncate text-[13px] font-semibold text-[#161618]">
                                    {doc.title}
                                  </span>
                                  <span className="block truncate text-[11.5px] text-[#666870]">
                                    {doc.unitCount} {formatUnitLabel(doc.unitLabel, doc.unitCount)}
                                  </span>
                                </span>
                                <span className="shrink-0 rounded-full bg-[#161618] px-2 py-0.5 text-[10.5px] font-bold uppercase text-white">
                                  {doc.fileType}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {searchMatches.questions.length > 0 ? (
                        <div className="border-t border-black/5 pt-2.5">
                          <p className="px-2 text-[11px] font-semibold text-[#666870]">
                            Practice MCQs ({searchMatches.questions.length})
                          </p>
                          <div className="mt-1 space-y-1">
                            {searchMatches.questions.map((q) => {
                              const parentDoc = docMap.get(q.documentId);
                              return (
                                <button
                                  key={q.id}
                                  type="button"
                                  onClick={() => {
                                    setPracticePreset({
                                      docId: q.documentId,
                                      difficulty: q.difficulty,
                                      targetedQuestionIds: undefined,
                                      autoStart: false,
                                    });
                                    setSearchFocused(false);
                                    router.push("/practice");
                                  }}
                                  className="pw-focus flex w-full items-start justify-between gap-2 rounded-[14px] px-2.5 py-2 text-left transition-colors hover:bg-[#f3f4f6]"
                                >
                                  <span className="line-clamp-2 text-[12.5px] font-medium text-[#161618]">
                                    {q.question}
                                  </span>
                                  <span className="shrink-0 whitespace-nowrap rounded-full bg-[#b8b2f3]/35 px-2 py-0.5 text-[10.5px] font-bold text-[#161618]">
                                    {formatUnitCitation(
                                      parentDoc?.unitLabel ?? "page",
                                      q.sourcePage
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* Animated Framer Motion Notification Popover */}
            <NotificationPopover />
          </div>

          {/* Live Action Feedback Pill */}
          {statusBanner ? (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 flex items-center justify-between gap-3 rounded-full bg-[#161618] px-4 py-2.5 text-[12.5px] font-medium text-white shadow-md"
            >
              <span className="flex min-w-0 items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0 text-[#d4f160]" aria-hidden="true" />
                <span className="truncate">{statusBanner}</span>
              </span>
              <button
                type="button"
                onClick={dismissBanner}
                aria-label="Dismiss notification"
                className="pw-focus-dark shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#d4f160] hover:bg-white/10"
              >
                Dismiss
              </button>
            </div>
          ) : null}

          {/* Active Route Main Content */}
          <main id="main-content" className="mt-5 flex-1">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
