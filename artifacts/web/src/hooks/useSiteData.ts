import { useQuery } from "@tanstack/react-query";

const BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/$/, "");

export type SiteSettings = Record<string, string>;

export interface TeamMember {
  id: number;
  name: string;
  role: string;
  photo_url: string;
  bio: string | null;
  display_order: number;
}

export interface ServiceItem {
  id: number;
  slug: string;
  title: string;
  description: string;
  features: string[];
  price_from: number;
  video_url: string | null;
  poster_url: string | null;
  carousel_tag: string | null;
}

function useJson<T>(path: string, defaultValue: T): T {
  const { data } = useQuery<T>({
    queryKey: ["site-data", path],
    queryFn: async () => {
      const r = await fetch(`${BASE}${path}`);
      if (!r.ok) throw new Error(`Request failed: ${r.status}`);
      return (await r.json()) as T;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
  return data ?? defaultValue;
}

export function useSiteSettings(): SiteSettings {
  return useJson<SiteSettings>("/api/settings", {});
}

export function useTeamMembers(): TeamMember[] {
  return useJson<TeamMember[]>("/api/team", []);
}

export function useServices(): ServiceItem[] {
  return useJson<ServiceItem[]>("/api/services", []);
}
