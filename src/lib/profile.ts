import { z } from "zod";

export const PROFILE_STORAGE_KEY = "pagewise_student_profile";

export const SEMESTER_OPTIONS = [
  "1st Semester",
  "2nd Semester",
  "3rd Semester",
  "4th Semester",
  "5th Semester",
  "6th Semester",
  "7th Semester",
  "8th Semester",
] as const;

export const StudentProfileSchema = z.object({
  name: z.string().trim().min(1),
  inUniversity: z.boolean(),
  semester: z.string().trim().optional(),
  major: z.string().trim().optional(),
});

export type StudentProfile = z.infer<typeof StudentProfileSchema>;

export function getProfileInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PW";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatShortSemester(semester?: string): string {
  if (!semester) return "";
  const match = semester.match(/(\d+)/);
  return match ? `Sem ${match[1]}` : semester;
}

export function getProfileSubtitle(profile: StudentProfile | null): string {
  if (!profile) return "Local-First Prep";
  if (!profile.inUniversity) return "Independent Learner";

  const major = profile.major?.trim();
  const shortSem = formatShortSemester(profile.semester);

  if (major && shortSem) return `${major} • ${shortSem}`;
  if (major) return major;
  if (profile.semester?.trim()) return profile.semester.trim();
  return "University Student";
}

export function getFirstName(name: string): string {
  return name.trim().split(/\s+/)[0] || "there";
}
