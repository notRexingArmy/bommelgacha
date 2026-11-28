import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notificationService } from "@/services/notificationService";

export function useNotifications(userId: string | undefined) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["notifications", userId],
    queryFn: () => notificationService.list(userId!),
    enabled: Boolean(userId),
    staleTime: 1000 * 30,
  });

  const markAllRead = useMutation({
    mutationFn: () => notificationService.markAllRead(userId!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications", userId] });
    },
  });

  const clearAll = useMutation({
    mutationFn: () => notificationService.clearAll(userId!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications", userId] });
    },
  });

  const unreadCount = (query.data ?? []).filter((n) => !n.is_read).length;

  return {
    notifications: query.data ?? [],
    unreadCount,
    markAllRead: () => markAllRead.mutate(),
    clearAll: () => clearAll.mutate(),
  };
}