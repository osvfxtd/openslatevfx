import { useQuery } from "@tanstack/react-query";
import { API_BASE } from "@/lib/constants";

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
  video_url: string | null;
  poster_url: string | null;
  carousel_tag: string | null;
}

const FETCH_TIMEOUT_MS = 10_000;

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

function useJson<T>(path: string, defaultValue: T): T {
  const { data } = useQuery<T>({
    queryKey: ["site-data", path],
    queryFn: async () => {
      const r = await fetchWithTimeout(`${API_BASE}${path}`);
      if (!r.ok) throw new Error(`Request failed: ${r.status}`);
      return (await r.json()) as T;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
  return data ?? defaultValue;
}

function useJsonQuery<T>(path: string) {
  return useQuery<T>({
    queryKey: ["site-data", path],
    queryFn: async () => {
      const r = await fetchWithTimeout(`${API_BASE}${path}`);
      if (!r.ok) throw new Error(`Request failed: ${r.status}`);
      return (await r.json()) as T;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
}

export function useSiteSettings(): SiteSettings {
  return useJson<SiteSettings>("/api/settings", {});
}

export function useTeamMembers(): TeamMember[] {
  return useJson<TeamMember[]>("/api/team", []);
}

export function useTeamMembersQuery() {
  const { data, isLoading, isError } = useJsonQuery<TeamMember[]>("/api/team");
  return { team: data ?? [], isLoading, isError };
}

export function useServices(): ServiceItem[] {
  return useJson<ServiceItem[]>("/api/services", []);
}

export function useServicesQuery() {
  const { data, isLoading, isError } = useJsonQuery<ServiceItem[]>("/api/services");
  return { services: data ?? [], isLoading, isError };
}
