import { useQuery } from "@tanstack/react-query";
import { catalogService } from "@/services/catalogService";

export function useCatalog() {
  return useQuery({
    queryKey: ["catalog"],
    queryFn: () => catalogService.fetchCatalog(),
    initialData: () => catalogService.getCachedSnapshot() ?? undefined,
    initialDataUpdatedAt: 0,
    staleTime: 1000 * 60 * 5,
  });
}
