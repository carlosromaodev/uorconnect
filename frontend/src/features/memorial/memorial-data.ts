import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Memorial, MemorialPhoto, MemorialProject } from "./memorial-types";

export function useMemorial() {
  return useQuery({
    queryKey: ["memorial"],
    queryFn: () => api.memorial.get(),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

const numberFormat = new Intl.NumberFormat("pt-PT");
/** Thousands with a thin space, as in the design ("2 140"), also for four-digit numbers. */
export const fmt = (value: number) => (Math.abs(value) >= 1000 ? String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") : numberFormat.format(value));
export const pct = (value: number, digits = 1) => `${(value * 100).toLocaleString("pt-PT", { maximumFractionDigits: digits, minimumFractionDigits: value > 0 && value < 0.1 ? digits : 0 })}%`;
export const share = (part: number, whole: number) => (whole ? part / whole : 0);

/** Every project with photos from the event uses the first one; otherwise the banner the team uploaded. */
export function coverOf(project: MemorialProject, memorial: Memorial) {
  const photo = project.photos[0] ? memorial.photos.find((item) => item.key === project.photos[0]) : undefined;
  return photo?.url ?? project.coverUrl ?? null;
}

export function photosOf(project: MemorialProject, memorial: Memorial): MemorialPhoto[] {
  return project.photos.map((key) => memorial.photos.find((photo) => photo.key === key)).filter((photo): photo is MemorialPhoto => Boolean(photo));
}

export const MOMENT_LABELS: Record<string, string> = {
  ABERTURA: "Abertura",
  PALESTRAS: "Palestras",
  STANDS: "Stands",
  EQUIPAS: "Equipas",
  AUDITORIO: "Auditório",
  AUDITÓRIO: "Auditório",
  CULTURA: "Cultura",
  PROTOCOLO: "Protocolo",
  VISITANTES: "Visitantes",
};

export const momentLabel = (moment: string) => MOMENT_LABELS[moment] ?? moment.charAt(0) + moment.slice(1).toLowerCase();

const COVER_TINTS = ["#d8784a", "#2f6e9e", "#6a4c93", "#2f7a55", "#a8436f", "#c96017", "#1f6f8b", "#8a6a36"];
export const tintOf = (id: number) => COVER_TINTS[id % COVER_TINTS.length];

export const CHART_COLORS = ["#d8784a", "#14171c", "#f2b88c", "#5d6570", "#b9653f", "#c9c2b8", "#e8935a"];
