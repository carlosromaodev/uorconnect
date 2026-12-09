import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Memorial, MemorialPhoto, MemorialProject } from "./memorial-types";

/**
 * The memorial opens from a snapshot served by the CDN with the site (public/memorial/memorial.json),
 * so it does not wait for the API; the live API answer replaces it as soon as it arrives.
 */
export function useMemorial() {
  const snapshot = useQuery({
    queryKey: ["memorial-snapshot"],
    queryFn: async (): Promise<Memorial> => {
      const response = await fetch("/memorial/memorial.json");
      if (!response.ok) throw new Error(`snapshot ${response.status}`);
      return response.json();
    },
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const live = useQuery({
    queryKey: ["memorial"],
    queryFn: () => api.memorial.get(),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
  const data = live.data ?? snapshot.data;
  return {
    data,
    isLoading: !data && (live.isLoading || snapshot.isLoading),
    isError: !data && live.isError && snapshot.isError,
    refetch: () => { void snapshot.refetch(); void live.refetch(); },
  };
}

const numberFormat = new Intl.NumberFormat("pt-PT");
/** Thousands with a thin space, as in the design ("2 140"), also for four-digit numbers. */
export const fmt = (value: number) => (Math.abs(value) >= 1000 ? String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") : numberFormat.format(value));
export const pct = (value: number, digits = 1) => `${(value * 100).toLocaleString("pt-PT", { maximumFractionDigits: digits, minimumFractionDigits: value > 0 && value < 0.1 ? digits : 0 })}%`;
export const share = (part: number, whole: number) => (whole ? part / whole : 0);

/** Resized WebP copy of an event photo: 480px for cards and thumbnails, 1080px for full-width views. */
export type PhotoSize = "small" | "large";
/** Team covers recovered from the May backups, copied to the CDN (public/memorial/covers) so they skip the API. */
const CDN_COVERS = new Set([
  "39a273a3-a5bf-4589-b09b-5dfd6c257afa", "3be5a706-891d-4eed-90b3-b843275444c8", "445c7306-444f-4858-a991-ee08c40de32b",
  "5aa52e8a-b73e-4366-8e56-e2336444fa8f", "75021243-ddf7-425c-8e09-fe2a7982061c",
]);
export function sized(url: string, size: PhotoSize = "small") {
  const match = /^\/memorial\/(f\d+)\.jpeg$/.exec(url);
  if (match) return `/memorial/${match[1]}-${size === "small" ? 480 : 1080}.webp`;
  const banner = /^\/api\/media\/files\/submission-banners\/\d{4}\/\d{2}\/([0-9a-f-]{36})\.webp$/.exec(url);
  return banner && CDN_COVERS.has(banner[1]) ? `/memorial/covers/${banner[1]}.webp` : url;
}

/** The project's chosen event photo (marked as cover in the catalog); otherwise the banner the team uploaded. */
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
