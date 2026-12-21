"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, GraduationCap, Sparkles, UserRound, X } from "lucide-react";
import {
  SEMESTER_OPTIONS,
  getFirstName,
  type StudentProfile,
} from "@/lib/profile";
import { usePagewise } from "@/context/PagewiseContext";

const INTRO_WORDS = ["Ready", "to", "lock", "in", "your", "prep?"];

function KineticPagewiseMark() {
  return (
    <motion.svg
      width={52}
      height={52}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      initial={{ scale: 0.72, rotate: -18, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
    >
      <motion.path
        d="M13 3C7.477 3 3 7.477 3 13H13V3Z"
        fill="#d4f160"
        initial={{ opacity: 0, x: -4, y: -4 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ delay: 0.08, duration: 0.4 }}
      />
      <motion.path
        d="M15 3V13H25C25 7.477 20.523 3 15 3Z"
        fill="#ffffff"
        initial={{ opacity: 0, x: 4, y: -4 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ delay: 0.16, duration: 0.4 }}
      />
      <motion.path
        d="M3 15C3 20.523 7.477 25 13 25V15H3Z"
        fill="#d4f160"
        initial={{ opacity: 0, x: -4, y: 4 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ delay: 0.24, duration: 0.4 }}
      />
      <motion.rect
        x="15"
        y="15"
        width="8"
        height="8"
        rx="4"
        fill="#b8b2f3"
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.32, duration: 0.35 }}
      />
    </motion.svg>
  );
}

interface ProfileFormCardProps {
  initialProfile: StudentProfile | null;
  submitLabel: string;
  heading: string;
  subtitle: string;
  onCancel?: () => void;
  onSave: (profile: StudentProfile) => void;
}

function ProfileFormCard({
  initialProfile,
  submitLabel,
  heading,
  subtitle,
  onCancel,
  onSave,
}: ProfileFormCardProps) {
  const [name, setName] = useState(initialProfile?.name ?? "");
  const [inUniversity, setInUniversity] = useState<boolean>(
    initialProfile?.inUniversity ?? true
  );
  const [semester, setSemester] = useState(initialProfile?.semester ?? "");
  const [major, setMajor] = useState(initialProfile?.major ?? "");
  const [nameError, setNameError] = useState<string | null>(null);
  const [semesterError, setSemesterError] = useState<string | null>(null);

  const needsSemester = inUniversity && semester.trim().length === 0;
  const canSubmit = name.trim().length > 0 && !needsSemester;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) {
      setNameError("Enter your name to personalize your study workspace.");
      return;
    }
    if (inUniversity && !semester.trim()) {
      setSemesterError("Select your current semester to continue.");
      return;
    }
    setNameError(null);
    setSemesterError(null);
    onSave({
      name: cleaned,
      inUniversity,
      semester: inUniversity ? semester : undefined,
      major: inUniversity ? major.trim() || undefined : undefined,
    });
  }

  return (
    <motion.div
      key="onboarding-form-card"
      initial={{ opacity: 0, y: 20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, scale: 0.97 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="relative w-full max-w-[460px] rounded-[28px] bg-white p-6 text-[#161618] shadow-[0_32px_90px_rgba(0,0,0,0.45)] sm:p-8"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d4f160] px-3 py-1 text-[11px] font-extrabold text-[#161618]">
            <Sparkles className="size-3" aria-hidden="true" />
            <span>Pagewise Local Profile</span>
          </span>
          <h1 className="mt-3 text-[24px] font-bold leading-[1.15] tracking-[-0.03em] text-[#161618]">
            {heading}
          </h1>
          <p className="mt-1 text-[13px] leading-[1.45] text-[#63656d]">{subtitle}</p>
        </div>

        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close profile editor"
            className="pw-focus flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618] hover:bg-[#e5e7eb]"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        {/* Name (Required) */}
        <div>
          <label
            htmlFor="onboarding-name-input"
            className="block text-[13px] font-bold text-[#161618]"
          >
            Your Name <span className="text-[#dc2626]">*</span>
          </label>
          <input
            id="onboarding-name-input"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (nameError) setNameError(null);
            }}
            placeholder="e.g., Mustufa Khan"
            className="pw-focus mt-1.5 h-12 w-full rounded-[16px] bg-[#f4f5f7] px-4 text-[14px] font-semibold text-[#161618] placeholder:text-[#8b8d96]"
          />
          {nameError ? (
            <p role="alert" className="mt-1.5 text-[12px] font-semibold text-[#dc2626]">
              {nameError}
            </p>
          ) : null}
        </div>

        {/* Are you currently in university? */}
        <fieldset>
          <legend className="text-[13px] font-bold text-[#161618]">
            Are you currently in university?
          </legend>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setInUniversity(true)}
              aria-pressed={inUniversity}
              className={`pw-focus flex min-h-[46px] items-center justify-center gap-2 rounded-full px-4 text-[13.5px] font-bold transition-colors ${
                inUniversity
                  ? "bg-[#161618] text-white"
                  : "bg-[#f3f4f6] text-[#161618] hover:bg-[#e6e8ec]"
              }`}
            >
              <GraduationCap
                className={`size-4 ${inUniversity ? "text-[#d4f160]" : "text-[#666870]"}`}
                aria-hidden="true"
              />
              <span>Yes</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setInUniversity(false);
                setSemesterError(null);
              }}
              aria-pressed={!inUniversity}
              className={`pw-focus flex min-h-[46px] items-center justify-center gap-2 rounded-full px-4 text-[13.5px] font-bold transition-colors ${
                !inUniversity
                  ? "bg-[#161618] text-white"
                  : "bg-[#f3f4f6] text-[#161618] hover:bg-[#e6e8ec]"
              }`}
            >
              <UserRound
                className={`size-4 ${!inUniversity ? "text-[#b8b2f3]" : "text-[#666870]"}`}
                aria-hidden="true"
              />
              <span>No</span>
            </button>
          </div>
        </fieldset>

        {/* Conditional University Fields (Semester + Optional Major) */}
        <AnimatePresence initial={false}>
          {inUniversity ? (
            <motion.div
              key="uni-fields"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-4 rounded-[20px] bg-[#f5f6f8] p-4"
            >
              <div>
                <label
                  htmlFor="onboarding-semester-select"
                  className="block text-[12.5px] font-bold text-[#161618]"
                >
                  Current Semester <span className="text-[#dc2626]">*</span>
                </label>
                <select
                  id="onboarding-semester-select"
                  required={inUniversity}
                  value={semester}
                  onChange={(e) => {
                    setSemester(e.target.value);
                    if (semesterError) setSemesterError(null);
                  }}
                  className={`pw-focus mt-1.5 h-11 w-full rounded-[14px] bg-white px-3.5 text-[13.5px] font-semibold ${
                    semester === "" ? "text-[#8b8d96]" : "text-[#161618]"
                  }`}
                >
                  <option value="" disabled>
                    Select semester
                  </option>
                  {SEMESTER_OPTIONS.map((sem) => (
                    <option key={sem} value={sem} className="text-[#161618]">
                      {sem}
                    </option>
                  ))}
                </select>
                {semesterError ? (
                  <p
                    role="alert"
                    className="mt-1.5 text-[12px] font-semibold text-[#dc2626]"
                  >
                    {semesterError}
                  </p>
                ) : needsSemester ? (
                  <p className="mt-1 text-[11.5px] text-[#666870]">
                    Please choose your current semester to continue.
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="onboarding-major-input"
                  className="block text-[12.5px] font-bold text-[#161618]"
                >
                  Program / Major <span className="font-medium text-[#666870]">(Optional)</span>
                </label>
                <input
                  id="onboarding-major-input"
                  type="text"
                  value={major}
                  onChange={(e) => setMajor(e.target.value)}
                  placeholder="e.g., Software Engineering"
                  className="pw-focus mt-1.5 h-11 w-full rounded-[14px] bg-white px-3.5 text-[13.5px] font-medium text-[#161618] placeholder:text-[#8b8d96]"
                />
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <button
          type="submit"
          disabled={!canSubmit}
          className="pw-focus flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#161618] px-6 py-3 text-[14.5px] font-bold text-white transition-transform duration-150 hover:bg-[#26262a] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span>{submitLabel}</span>
          <ArrowRight className="size-4 text-[#d4f160]" aria-hidden="true" />
        </button>

        <p className="text-center text-[11.5px] text-[#666870]">
          Saved locally on this device to calibrate your AI-generated MCQs.
        </p>
      </form>
    </motion.div>
  );
}

export function OnboardingGate() {
  const {
    profileHydrated,
    studentProfile,
    saveStudentProfile,
    profileEditorOpen,
    setProfileEditorOpen,
    notify,
  } = usePagewise();

  // "intro" -> first-time preload intro; "form" -> onboarding card; "splash" -> quick returning splash; "done" -> hidden
  const [stage, setStage] = useState<"waiting" | "intro" | "form" | "splash" | "done">(
    "waiting"
  );

  useEffect(() => {
    if (!profileHydrated) return;
    if (stage !== "waiting") return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!studentProfile) {
      setStage(reducedMotion ? "form" : "intro");
    } else {
      setStage(reducedMotion ? "done" : "splash");
    }
  }, [profileHydrated, stage, studentProfile]);

  useEffect(() => {
    if (stage === "intro") {
      const t = window.setTimeout(() => setStage("form"), 1750);
      return () => window.clearTimeout(t);
    }
    if (stage === "splash") {
      const t = window.setTimeout(() => setStage("done"), 680);
      return () => window.clearTimeout(t);
    }
  }, [stage]);

  useEffect(() => {
    if (!profileEditorOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setProfileEditorOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [profileEditorOpen, setProfileEditorOpen]);

  const showOnboardingOverlay =
    stage === "intro" || stage === "form" || stage === "splash";

  return (
    <>
      {/* Full-Screen First-Time Preload + Onboarding / Quick Returning Splash */}
      <AnimatePresence>
        {showOnboardingOverlay ? (
          <motion.div
            key="pagewise-onboarding-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Pagewise Welcome"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            onClick={stage === "splash" ? () => setStage("done") : undefined}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-[#161618] px-4 py-8 text-white"
          >
            {/* Subtle top-right skip control during intro or quick splash */}
            {stage === "intro" || stage === "splash" ? (
              <button
                type="button"
                onClick={() => setStage(stage === "intro" ? "form" : "done")}
                className="pw-focus-dark fixed right-5 top-5 rounded-full bg-white/10 px-3.5 py-1.5 text-[12px] font-semibold text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              >
                Skip
              </button>
            ) : null}

            <AnimatePresence mode="wait">
              {stage === "intro" ? (
                <motion.div
                  key="intro-kinetic"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, y: -14, filter: "blur(6px)" }}
                  transition={{ duration: 0.32 }}
                  className="flex max-w-xl flex-col items-center text-center"
                >
                  <KineticPagewiseMark />

                  <p className="mt-5 text-[12.5px] font-semibold tracking-[0.06em] text-[#b8b2f3] uppercase">
                    Pagewise
                  </p>

                  <h1 className="mt-3 flex flex-wrap justify-center gap-x-2.5 gap-y-1 text-[34px] font-bold leading-[1.1] tracking-[-0.035em] sm:text-[46px]">
                    {INTRO_WORDS.map((word, idx) => {
                      const isAccent = word === "lock" || word === "in";
                      return (
                        <motion.span
                          key={word}
                          initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
                          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                          transition={{
                            delay: 0.18 + idx * 0.09,
                            duration: 0.42,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className={isAccent ? "text-[#d4f160]" : "text-white"}
                        >
                          {word}
                        </motion.span>
                      );
                    })}
                  </h1>

                  {/* Smooth page-flip / progress sweep bar */}
                  <div className="mt-8 h-1.5 w-56 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 1.45, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full origin-left rounded-full bg-gradient-to-r from-[#b8b2f3] to-[#d4f160]"
                    />
                  </div>
                </motion.div>
              ) : stage === "splash" && studentProfile ? (
                <motion.div
                  key="returning-splash"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.02 }}
                  transition={{ duration: 0.24 }}
                  className="flex flex-col items-center text-center"
                >
                  <KineticPagewiseMark />
                  <p className="mt-4 text-[22px] font-bold tracking-[-0.025em] text-white">
                    Welcome back,{" "}
                    <span className="text-[#d4f160]">
                      {getFirstName(studentProfile.name)}
                    </span>
                  </p>
                  <div className="mt-4 h-1 w-40 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full origin-left rounded-full bg-[#d4f160]"
                    />
                  </div>
                </motion.div>
              ) : stage === "form" ? (
                <ProfileFormCard
                  initialProfile={studentProfile}
                  heading="Personalize Your Prep"
                  subtitle="Tell Pagewise how you study so AI-generated MCQs match your level."
                  submitLabel="Enter Pagewise"
                  onSave={(profile) => {
                    saveStudentProfile(profile);
                    setStage("done");
                    notify(`Welcome, ${getFirstName(profile.name)}! Profile saved locally.`);
                  }}
                />
              ) : null}
            </AnimatePresence>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Edit Profile Modal (opened anytime from Top Bar profile chip) */}
      <AnimatePresence>
        {profileEditorOpen ? (
          <motion.div
            key="edit-profile-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Edit learner profile"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <button
              type="button"
              aria-label="Close profile editor backdrop"
              onClick={() => setProfileEditorOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            />
            <div className="relative z-10 w-full max-w-[460px]">
              <ProfileFormCard
                initialProfile={studentProfile}
                heading="Edit Learner Profile"
                subtitle="Changes save locally on this device and calibrate future MCQ generations."
                submitLabel="Save Profile"
                onCancel={() => setProfileEditorOpen(false)}
                onSave={(profile) => {
                  saveStudentProfile(profile);
                  setProfileEditorOpen(false);
                  notify("Updated your local learner profile.");
                }}
              />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
