import { prisma } from "../../../shared/prisma";
import { countBySex, type SexSplit } from "../domain/estimated-sex";
import { memorialPhotos, type MemorialPhoto } from "../domain/photo-catalog";

export const MEMORIAL_EVENT = {
  edition: "3.ª Edição",
  title: "3.ª Edição do Workshop Alusivo ao Dia das Telecomunicações e da Sociedade da Informação",
  shortTitle: "Workshop das Telecomunicações",
  lema: "Da sala de aula ao mercado de trabalho",
  venue: "Universidade Óscar Ribas",
  days: [
    { key: "D1", label: "Dia 1", date: "2026-05-18" },
    { key: "D2", label: "Dia 2", date: "2026-05-19" },
  ],
} as const;

/** Luanda is UTC+1 all year. */
const LUANDA_OFFSET_MS = 60 * 60 * 1000;
const CACHE_TTL_MS = 5 * 60 * 1000;

type Count = { label: string; value: number };

export type MemorialProjectMember = { name: string; initials: string; isLeader: boolean; course: string | null; avatarUrl: string | null };

export type MemorialProject = {
  id: number;
  rank: number;
  name: string;
  type: "PROJECT" | "BUSINESS" | "PRODUCT";
  typeLabel: string;
  area: string;
  course: string | null;
  stage: string | null;
  summary: string;
  description: string;
  votes: number;
  voteShare: number;
  likes: number;
  comments: number;
  isWinner: boolean;
  coverUrl: string | null;
  primaryColor: string;
  links: { label: string; url: string }[];
  teamSize: number;
  members: MemorialProjectMember[];
  photos: string[];
  voters: {
    bySex: SexSplit;
    byCourse: Count[];
    byInstitution: Count[];
    byDay: Count[];
  };
};

export type MemorialSpeaker = { id: number; name: string; specialty: string; talk: string; day: string; avatarUrl: string | null; initials: string };

export type Memorial = {
  event: typeof MEMORIAL_EVENT;
  totals: {
    projects: number;
    votes: number;
    voters: number;
    likes: number;
    comments: number;
    members: number;
    voterCourses: number;
    institutions: number;
    speakers: number;
    photos: number;
  };
  stats: {
    bySex: SexSplit;
    sexNote: string;
    byCourse: Count[];
    byInstitution: Count[];
    byDay: Count[];
    timeline: { day: string; hour: number; value: number }[];
  };
  projects: MemorialProject[];
  speakers: MemorialSpeaker[];
  photos: (MemorialPhoto & { url: string; projectName: string | null })[];
  generatedAt: string;
};

const TYPE_LABELS = { PROJECT: "Projeto", BUSINESS: "Negócio", PRODUCT: "Produto" } as const;

export function initialsOf(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toLocaleUpperCase("pt")).join("");
}

function normalizeText(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function normalizeInstitution(value?: string | null) {
  const text = normalizeText(value ?? "");
  if (!text || text === "uor" || text.includes("oscar ribas") || text === "uor connect") return "UOR";
  if (text.includes("isptec")) return "ISPTEC";
  if (text.includes("catolica")) return "UCAN";
  return value!.trim();
}

function normalizeCourse(value?: string | null) {
  const course = value?.trim();
  return course ? course : "Curso não indicado";
}

/** A name that is only a keyboard run ("rtfghjk") is a test entry, not a project. */
function looksLikeRealName(name: string) {
  const clean = name.trim();
  if (clean.length < 2) return false;
  return /[aeiouáéíóúâêôãõ0-9]/i.test(clean) || clean.length < 5;
}

function summarize(text: string, max = 140) {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentence = clean.split(/(?<=[.!?])\s/)[0] ?? clean;
  const base = sentence.length >= 40 && sentence.length <= max ? sentence : clean;
  return base.length <= max ? base : `${base.slice(0, max - 1).trimEnd()}…`;
}

function eventDayOf(date: Date) {
  const local = new Date(date.getTime() + LUANDA_OFFSET_MS).toISOString().slice(0, 10);
  return MEMORIAL_EVENT.days.find((day) => day.date === local)?.label ?? "Depois do evento";
}

function localHourOf(date: Date) {
  return new Date(date.getTime() + LUANDA_OFFSET_MS).getUTCHours();
}

function tally(values: Iterable<string>, limit?: number): Count[] {
  const map = new Map<string, number>();
  for (const value of values) map.set(value, (map.get(value) ?? 0) + 1);
  const sorted = [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pt"));
  if (!limit || sorted.length <= limit) return sorted;
  const head = sorted.slice(0, limit);
  const rest = sorted.slice(limit).reduce((sum, item) => sum + item.value, 0);
  return [...head, { label: "Outros", value: rest }];
}

function projectLinks(submission: { websiteUrl: string | null; repoUrl: string | null; instagramUrl: string | null; linkedinUrl: string | null; facebookUrl: string | null; githubUrl: string | null }) {
  const entries: [string, string | null][] = [
    ["Website", submission.websiteUrl], ["Repositório", submission.repoUrl ?? submission.githubUrl],
    ["Instagram", submission.instagramUrl], ["LinkedIn", submission.linkedinUrl], ["Facebook", submission.facebookUrl],
  ];
  return entries.filter((entry): entry is [string, string] => Boolean(entry[1] && /^https?:\/\//i.test(entry[1].trim())))
    .map(([label, url]) => ({ label, url: url.trim() }));
}

export type MemorialOptions = {
  /** Media whose file is gone (the archive came from a database dump without its uploads) is left out. */
  mediaExists?: (url: string) => Promise<boolean>;
};

async function keepExisting(urls: (string | null | undefined)[], mediaExists?: MemorialOptions["mediaExists"]) {
  const unique = [...new Set(urls.filter((url): url is string => Boolean(url)))];
  const checks = await Promise.all(unique.map(async (url) => [url, mediaExists ? await mediaExists(url).catch(() => false) : true] as const));
  const ok = new Set(checks.filter(([, exists]) => exists).map(([url]) => url));
  return (url: string | null | undefined) => (url && ok.has(url) ? url : null);
}

async function buildMemorial(options: MemorialOptions = {}): Promise<Memorial> {
  const [submissions, votes, likes, comments, speakers] = await Promise.all([
    prisma.submission.findMany({
      where: { status: "APPROVED", deletedAt: null },
      select: {
        id: true, name: true, type: true, area: true, course: true, stage: true, description: true, teamSize: true,
        leaderName: true, isWinner: true, bannerUrl: true, primaryColor: true,
        websiteUrl: true, repoUrl: true, instagramUrl: true, linkedinUrl: true, facebookUrl: true, githubUrl: true,
        memberConfirmations: {
          select: { name: true, studentName: true, studentCourse: true, isExternal: true, student: { select: { name: true, course: true, avatarUrl: true } } },
          orderBy: { id: "asc" },
        },
      },
    }),
    prisma.studentVote.findMany({
      select: { submissionId: true, createdAt: true, student: { select: { id: true, name: true, course: true, university: true, institutionCode: true } } },
    }),
    prisma.studentLike.groupBy({ by: ["submissionId"], _count: { _all: true } }),
    prisma.studentComment.groupBy({ by: ["submissionId"], _count: { _all: true } }),
    prisma.speaker.findMany({ orderBy: [{ day: "asc" }, { name: "asc" }] }),
  ]);

  const projectsSource = submissions.filter((item) => looksLikeRealName(item.name));
  const media = await keepExisting([
    ...projectsSource.flatMap((item) => [item.bannerUrl, ...item.memberConfirmations.map((member) => member.student?.avatarUrl)]),
    ...speakers.map((speaker) => speaker.avatarUrl),
  ], options.mediaExists);
  const projectIds = new Set(projectsSource.map((item) => item.id));
  const eventVotes = votes.filter((vote) => projectIds.has(vote.submissionId));
  const likesBy = new Map(likes.map((row) => [row.submissionId, row._count._all]));
  const commentsBy = new Map(comments.map((row) => [row.submissionId, row._count._all]));
  const votesBy = new Map<number, typeof eventVotes>();
  for (const vote of eventVotes) {
    const list = votesBy.get(vote.submissionId) ?? [];
    list.push(vote);
    votesBy.set(vote.submissionId, list);
  }

  const totalVotes = eventVotes.length;
  const photosBy = new Map<number, string[]>();
  for (const photo of memorialPhotos) {
    if (!photo.submissionId) continue;
    const keys = photosBy.get(photo.submissionId) ?? [];
    photosBy.set(photo.submissionId, photo.cover ? [photo.key, ...keys] : [...keys, photo.key]);
  }

  const ranked = projectsSource
    .map((submission) => ({ submission, votes: votesBy.get(submission.id) ?? [] }))
    .sort((a, b) => b.votes.length - a.votes.length || (likesBy.get(b.submission.id) ?? 0) - (likesBy.get(a.submission.id) ?? 0) || a.submission.name.localeCompare(b.submission.name, "pt"));

  const projects: MemorialProject[] = ranked.map(({ submission, votes: projectVotes }, index) => {
    const leaderKey = submission.leaderName ? normalizeText(submission.leaderName) : null;
    const members = submission.memberConfirmations.map((member) => {
      const name = (member.student?.name ?? member.studentName ?? member.name).trim();
      return {
        name,
        initials: initialsOf(name),
        isLeader: Boolean(leaderKey && (normalizeText(name) === leaderKey || normalizeText(member.name) === leaderKey)),
        course: member.student?.course ?? member.studentCourse ?? null,
        avatarUrl: media(member.student?.avatarUrl),
      };
    });
    if (submission.leaderName?.trim() && !members.some((member) => member.isLeader)) {
      const name = submission.leaderName.trim();
      members.unshift({ name, initials: initialsOf(name), isLeader: true, course: submission.course, avatarUrl: null });
    }
    members.sort((a, b) => Number(b.isLeader) - Number(a.isLeader));

    return {
      id: submission.id,
      rank: index + 1,
      name: submission.name.trim(),
      type: submission.type,
      typeLabel: TYPE_LABELS[submission.type],
      area: submission.area,
      course: submission.course,
      stage: submission.stage,
      summary: summarize(submission.description),
      description: submission.description.trim(),
      votes: projectVotes.length,
      voteShare: totalVotes ? projectVotes.length / totalVotes : 0,
      likes: likesBy.get(submission.id) ?? 0,
      comments: commentsBy.get(submission.id) ?? 0,
      isWinner: submission.isWinner,
      coverUrl: media(submission.bannerUrl),
      primaryColor: submission.primaryColor,
      links: projectLinks(submission),
      teamSize: Math.max(submission.teamSize, members.length),
      members,
      photos: photosBy.get(submission.id) ?? [],
      voters: {
        bySex: countBySex(projectVotes.map((vote) => vote.student.name)),
        byCourse: tally(projectVotes.map((vote) => normalizeCourse(vote.student.course)), 4),
        byInstitution: tally(projectVotes.map((vote) => normalizeInstitution(vote.student.university ?? vote.student.institutionCode))),
        byDay: tally(projectVotes.map((vote) => eventDayOf(vote.createdAt))),
      },
    };
  });

  const voters = new Map<number, (typeof eventVotes)[number]["student"]>();
  for (const vote of eventVotes) voters.set(vote.student.id, vote.student);
  const voterList = [...voters.values()];

  const timelineMap = new Map<string, number>();
  for (const vote of eventVotes) {
    const day = eventDayOf(vote.createdAt);
    if (!day.startsWith("Dia")) continue;
    const key = `${day}|${localHourOf(vote.createdAt)}`;
    timelineMap.set(key, (timelineMap.get(key) ?? 0) + 1);
  }
  const timeline = MEMORIAL_EVENT.days.flatMap((day) => Array.from({ length: 24 }, (_, hour) => ({
    day: day.label, hour, value: timelineMap.get(`${day.label}|${hour}`) ?? 0,
  })));

  const byCourse = tally(voterList.map((student) => normalizeCourse(student.course)), 6);
  const byInstitution = tally(voterList.map((student) => normalizeInstitution(student.university ?? student.institutionCode)), 3);
  const projectNames = new Map(projects.map((project) => [project.id, project.name]));

  return {
    event: MEMORIAL_EVENT,
    totals: {
      projects: projects.length,
      votes: totalVotes,
      voters: voterList.length,
      likes: projects.reduce((sum, project) => sum + project.likes, 0),
      comments: projects.reduce((sum, project) => sum + project.comments, 0),
      members: projects.reduce((sum, project) => sum + project.members.length, 0),
      voterCourses: new Set(voterList.map((student) => normalizeCourse(student.course)).filter((course) => course !== "Curso não indicado")).size,
      institutions: new Set(voterList.map((student) => normalizeInstitution(student.university ?? student.institutionCode))).size,
      speakers: speakers.length,
      photos: memorialPhotos.length,
    },
    stats: {
      bySex: countBySex(voterList.map((student) => student.name)),
      sexNote: "Estimativa pelo primeiro nome: o registo de estudante não guarda o sexo.",
      byCourse,
      byInstitution,
      byDay: tally(eventVotes.map((vote) => eventDayOf(vote.createdAt))),
      timeline,
    },
    projects,
    speakers: speakers.map((speaker) => ({
      id: speaker.id, name: speaker.name, specialty: speaker.specialty, talk: speaker.talk, day: speaker.day,
      avatarUrl: media(speaker.avatarUrl), initials: initialsOf(speaker.name),
    })),
    photos: memorialPhotos.map((photo) => ({
      ...photo,
      url: `/memorial/${photo.key}.jpeg`,
      projectName: photo.submissionId ? projectNames.get(photo.submissionId) ?? null : null,
    })),
    generatedAt: new Date().toISOString(),
  };
}

let cache: { value: Memorial; expiresAt: number } | null = null;
let pending: Promise<Memorial> | null = null;

export async function getMemorial(now = Date.now(), options: MemorialOptions = {}): Promise<Memorial> {
  if (cache && cache.expiresAt > now) return cache.value;
  if (!pending) {
    pending = buildMemorial(options)
      .then((value) => { cache = { value, expiresAt: Date.now() + CACHE_TTL_MS }; return value; })
      .finally(() => { pending = null; });
  }
  return pending;
}

export function clearMemorialCache() {
  cache = null;
}
