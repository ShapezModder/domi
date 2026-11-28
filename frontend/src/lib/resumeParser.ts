import type { ResumeJSON } from "./types";
export const EMPTY_RESUME: ResumeJSON = {
  summary: "",
  skills: [],
  projects: [],
  experience: [],
  interests_and_hobbies: [],
  education: "",
};
const SECTION_HEADINGS: Array<{ key: keyof ResumeJSON | "other"; patterns: RegExp[] }> = [
  { key: "skills", patterns: [/^(?:technical\s+)?skills\b/i, /^technologies\b/i, /^tools\b/i] },
  { key: "projects", patterns: [/^projects?\b/i, /^key\s+projects\b/i, /^academic\s+projects\b/i] },
  { key: "experience", patterns: [/^(?:work\s+)?experience\b/i, /^internships?\b/i, /^employment\b/i] },
  { key: "education", patterns: [/^education\b/i, /^academic\s+background\b/i] },
  {
    key: "interests_and_hobbies",
    patterns: [/^(?:interests|hobbies|extracurriculars?|activities)(?:\s*(?:&|and)\s*(?:interests|hobbies))?\b/i],
  },
  { key: "summary", patterns: [/^(?:summary|profile|objective|about)\b/i] },
];
function matchSectionHeading(line: string): keyof ResumeJSON | null {
  const cleaned = line.replace(/^[#*\s]+|[:\s]+$/g, "");
  if (cleaned.length > 48) {
    return null;
  }
  for (const entry of SECTION_HEADINGS) {
    if (entry.key === "other") continue;
    if (entry.patterns.some((re) => re.test(cleaned))) {
      return entry.key;
    }
  }
  return null;
}
function splitCsvTokens(block: string): string[] {
  return block
    .split(/[,|•·/\n]+/)
    .map((item) => item.replace(/^[-*•\s]+/, "").trim())
    .filter((item) => item.length >= 2 && item.length <= 42);
}
export function heuristicParseResumeText(rawText: string): ResumeJSON {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const buckets: Record<string, string[]> = {
    header: [],
    summary: [],
    skills: [],
    projects: [],
    experience: [],
    education: [],
    interests_and_hobbies: [],
  };
  let current = "header";
  for (const line of lines) {
    const matched = matchSectionHeading(line);
    if (matched) {
      current = matched;
      continue;
    }
    buckets[current].push(line);
  }
  const summaryLines = buckets.summary.length > 0 ? buckets.summary : buckets.header.slice(0, 3);
  const skills = Array.from(new Set(splitCsvTokens(buckets.skills.join("\n")))).slice(0, 24);
  const hobbies = Array.from(new Set(splitCsvTokens(buckets.interests_and_hobbies.join("\n")))).slice(0, 12);
  const projects = buckets.projects
    .join("\n")
    .split(/\n(?=[A-Z0-9•*-])/)
    .map((chunk) => chunk.replace(/^[-*•\s]+/, "").trim())
    .filter((chunk) => chunk.length > 8)
    .slice(0, 5)
    .map((chunk) => {
      const [firstLine, ...rest] = chunk.split("\n");
      return {
        name: firstLine.slice(0, 90),
        tech: [],
        highlights: rest.join(" ").slice(0, 280) || firstLine.slice(0, 280),
      };
    });
  const experience = buckets.experience
    .join("\n")
    .split(/\n(?=[A-Z0-9•*-])/)
    .map((chunk) => chunk.replace(/^[-*•\s]+/, "").trim())
    .filter((chunk) => chunk.length > 8)
    .slice(0, 4)
    .map((chunk) => {
      const [firstLine, ...rest] = chunk.split("\n");
      return {
        role: firstLine.slice(0, 90),
        org: "",
        highlights: rest.join(" ").slice(0, 280) || firstLine.slice(0, 280),
      };
    });
  return {
    summary: summaryLines.join(" ").slice(0, 420),
    skills,
    projects,
    experience,
    interests_and_hobbies: hobbies,
    education: buckets.education.join(" ").slice(0, 180),
  };
}
