import { useQuery } from "@tanstack/react-query";
import { catalogService } from "@/services/catalogService";

export function useCatalog() {
  return useQuery({
    queryKey: ["catalog"],
    queryFn: () => catalogService.fetchCatalog(),
    staleTime: 1000 * 60 * 5,
  });
}