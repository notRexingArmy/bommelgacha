import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { socialService } from "@/services/socialService";

export function useSocialData(userId: string) {
  const queryClient = useQueryClient();

  const friends = useQuery({
    queryKey: ["friends", userId],
    queryFn: () => socialService.listFriends(userId),
    staleTime: 1000 * 30,
  });

  const bugReports = useQuery({
    queryKey: ["bug-reports", userId],
    queryFn: () => socialService.listMyBugReports(userId),
    staleTime: 1000 * 30,
  });

  const sendFriend = useMutation({
    mutationFn: (targetId: string) => socialService.sendFriendRequest(userId, targetId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["friends", userId] }),
  });

  const respondFriend = useMutation({
    mutationFn: (vars: { id: string; status: "accepted" | "declined" }) =>
      socialService.respondFriendRequest(vars.id, vars.status),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["friends", userId] }),
  });

  const removeFriend = useMutation({
    mutationFn: (id: string) => socialService.removeFriend(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["friends", userId] }),
  });

  const submitBug = useMutation({
    mutationFn: (vars: { title: string; description: string }) =>
      socialService.submitBugReport(userId, vars.title, vars.description),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["bug-reports", userId] }),
  });

  return { friends, bugReports, sendFriend, respondFriend, removeFriend, submitBug };
}