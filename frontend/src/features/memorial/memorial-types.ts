export type MemorialCount = { label: string; value: number };
export type MemorialSexSplit = { female: number; male: number; unknown: number };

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
  voters: { bySex: MemorialSexSplit; byCourse: MemorialCount[]; byInstitution: MemorialCount[]; byDay: MemorialCount[] };
};

export type MemorialPhoto = {
  key: string;
  url: string;
  caption: string;
  detail: string;
  moment: string;
  submissionId?: number;
  projectName: string | null;
  orientation: "portrait" | "landscape";
};

export type MemorialSpeaker = { id: number; name: string; specialty: string; talk: string; day: string; avatarUrl: string | null; initials: string };

export type Memorial = {
  event: { edition: string; title: string; shortTitle: string; lema: string; venue: string; days: { key: string; label: string; date: string }[] };
  totals: {
    projects: number; votes: number; voters: number; likes: number; comments: number; members: number;
    voterCourses: number; institutions: number; speakers: number; photos: number;
  };
  stats: {
    bySex: MemorialSexSplit;
    sexNote: string;
    byCourse: MemorialCount[];
    byInstitution: MemorialCount[];
    byDay: MemorialCount[];
    timeline: { day: string; hour: number; value: number }[];
  };
  projects: MemorialProject[];
  speakers: MemorialSpeaker[];
  photos: MemorialPhoto[];
  generatedAt: string;
};
