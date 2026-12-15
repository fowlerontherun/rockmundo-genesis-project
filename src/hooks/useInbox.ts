import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useEffect, useSyncExternalStore } from "react";
import { beforeCreatedAtId, lastCreatedAtIdCursor } from "@/lib/inboxKeyset";

export type InboxCategory = 
  | 'random_event' 
  | 'gig_result' 
  | 'pr_media' 
  | 'record_label' 
  | 'sponsorship' 
  | 'financial' 
  | 'social' 
  | 'achievement' 
  | 'system';

export type InboxPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface InboxMessage {
  id: string;
  user_id: string;
  category: InboxCategory;
  priority: InboxPriority;
  title: string;
  message: string;
  metadata: Record<string, unknown>;
  action_type: string | null;
  action_data: Record<string, unknown> | null;
  related_entity_type: string | null;
  related_entity_id: string | null;
  is_read: boolean;
  is_archived: boolean;
  expires_at: string | null;
  created_at: string;
}

export function isInboxMessageForProfile(
  message: Pick<InboxMessage, "metadata">,
  profileId: string | null | undefined,
) {
  if (!profileId) return false;
  const targetProfileId = message.metadata?.profile_id;
  return targetProfileId === profileId || message.metadata?.scope === "account";
}

// One channel per account and query client, retained until the last consumer leaves.
const inboxSubscriptions = new WeakMap<QueryClient, Map<string, { refs: number; dispose: () => void }>>();
let inboxChannelSequence = 0;

function retainInboxSubscription(client: QueryClient, userId: string) {
  let subscriptions = inboxSubscriptions.get(client);
  if (!subscriptions) {
    subscriptions = new Map();
    inboxSubscriptions.set(client, subscriptions);
  }
  const registry = subscriptions;
  let entry = registry.get(userId);
  if (!entry) {
    const refreshVisibleInbox = () => {
      if (document.visibilityState !== "visible" || navigator.onLine === false) return;
      for (const key of ["inbox", "inbox-archived", "inbox-unread-count"]) {
        void client.invalidateQueries({ queryKey: [key, userId], refetchType: "active" });
      }
    };
    document.addEventListener("visibilitychange", refreshVisibleInbox);
    window.addEventListener("online", refreshVisibleInbox);
    const channel = supabase
      .channel(`inbox-changes:${userId}:${++inboxChannelSequence}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "player_inbox", filter: `user_id=eq.${userId}`,
      }, () => {
        for (const key of ["inbox", "inbox-archived", "inbox-unread-count"]) {
          void client.invalidateQueries({ queryKey: [key, userId] });
        }
      })
      .subscribe();
    entry = { refs: 0, dispose: () => {
      document.removeEventListener("visibilitychange", refreshVisibleInbox);
      window.removeEventListener("online", refreshVisibleInbox);
      void supabase.removeChannel(channel);
    } };
    registry.set(userId, entry);
  }
  const retained = entry;
  retained.refs++;
  return () => {
    if (--retained.refs === 0) {
      registry.delete(userId);
      retained.dispose();
    }
  };
}

const subscribePollingAvailability = (callback: () => void) => {
  document.addEventListener("visibilitychange", callback);
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    document.removeEventListener("visibilitychange", callback);
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
};
const getPollingAvailability = () => document.visibilityState === "visible" && navigator.onLine !== false;
const useInboxPollingAvailability = () => useSyncExternalStore(subscribePollingAvailability, getPollingAvailability, () => false);

export function useInbox(category?: InboxCategory | 'all') {
  const { profileId, userId } = useActiveProfile();
  const queryClient = useQueryClient();
  const canPoll = useInboxPollingAvailability();

  const query = useQuery({
    queryKey: ['inbox', userId, profileId, category],
    queryFn: async () => {
      if (!userId || !profileId) return [];

      const rows: InboxMessage[] = [];
      let complete = false;
      let cursor: { created_at: string; id: string } | null = null;
      for (let page = 0; page < 200; page++) {
        let queryBuilder = supabase
          .from('player_inbox')
          .select('*')
          .eq('user_id', userId)
          .eq('is_archived', false)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(500);
        if (category && category !== 'all') {
          queryBuilder = queryBuilder.eq('category', category);
        }
        if (cursor) queryBuilder = queryBuilder.or(beforeCreatedAtId(cursor));
        const { data, error } = await queryBuilder;
        if (error) throw error;
        rows.push(...((data ?? []) as InboxMessage[]));
        if (!data || data.length < 500) { complete = true; break; }
        const next = lastCreatedAtIdCursor(data);
        if (!next || (cursor && next.created_at === cursor.created_at && next.id === cursor.id)) {
          throw new Error('Inbox pagination failed to advance');
        }
        cursor = next;
      }

      if (!complete) throw new Error('Inbox history exceeds pagination safety limit');

      // Untagged legacy rows are not safe to infer in a multi-character account.
      // A genuinely account-wide message must opt in with metadata.scope=account.
      return rows.filter((message) => isInboxMessageForProfile(message, profileId));
    },
    enabled: !!userId && !!profileId,
    refetchInterval: canPoll ? 30000 : false,
    refetchIntervalInBackground: false,
  });

  // Keep archived counterparts available for cross-source duplicate suppression.
  const archivedQuery = useQuery({
    queryKey: ['inbox-archived', userId, profileId],
    enabled: !!userId && !!profileId,
    queryFn: async () => {
      if (!userId || !profileId) return [] as InboxMessage[];
      const archived: InboxMessage[] = [];
      let complete = false;
      let cursor: { created_at: string; id: string } | null = null;
      for (let page = 0; page < 200; page++) {
        let queryBuilder = supabase.from('player_inbox')
          .select('*').eq('user_id', userId).eq('is_archived', true)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(500);
        if (cursor) queryBuilder = queryBuilder.or(beforeCreatedAtId(cursor));
        const { data, error } = await queryBuilder;
        if (error) throw error;
        archived.push(...((data ?? []) as InboxMessage[]));
        if (!data || data.length < 500) { complete = true; break; }
        const next = lastCreatedAtIdCursor(data);
        if (!next || (cursor && next.created_at === cursor.created_at && next.id === cursor.id)) {
          throw new Error('Archived inbox pagination failed to advance');
        }
        cursor = next;
      }
      if (!complete) throw new Error('Archived inbox history exceeds pagination safety limit');
      return archived.filter(message => isInboxMessageForProfile(message, profileId));
    },
  });

  useEffect(() => {
    if (!userId || !profileId) return;
    return retainInboxSubscription(queryClient, userId);
  }, [userId, profileId, queryClient]);

  const markAsRead = useMutation({
    mutationFn: async (messageId: string) => {
      if (!query.data?.some((message) => message.id === messageId)) {
        throw new Error("Inbox message does not belong to the active character");
      }
      const { error } = await supabase
        .from('player_inbox')
        .update({ is_read: true })
        .eq('id', messageId)
        .eq('user_id', userId!);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inbox'] });
      queryClient.invalidateQueries({ queryKey: ['inbox-unread-count'] });
    },
  });

  const markAllAsRead = useMutation({
    mutationFn: async () => {
      if (!userId) return;
      const messageIds = (query.data ?? []).filter((message) => !message.is_read).map((message) => message.id);
      if (messageIds.length === 0) return;

      const { error } = await supabase
        .from('player_inbox')
        .update({ is_read: true })
        .eq('user_id', userId)
        .in('id', messageIds)
        .eq('is_read', false);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inbox'] });
      queryClient.invalidateQueries({ queryKey: ['inbox-unread-count'] });
    },
  });

  const archiveMessage = useMutation({
    mutationFn: async (messageId: string) => {
      if (!query.data?.some((message) => message.id === messageId)) {
        throw new Error("Inbox message does not belong to the active character");
      }
      const { error } = await supabase
        .from('player_inbox')
        .update({ is_archived: true })
        .eq('id', messageId)
        .eq('user_id', userId!);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inbox'] });
      queryClient.invalidateQueries({ queryKey: ['inbox-archived'] });
      queryClient.invalidateQueries({ queryKey: ['inbox-unread-count'] });
    },
  });

  const deleteMessage = useMutation({
    mutationFn: async (messageId: string) => {
      if (!query.data?.some((message) => message.id === messageId)) {
        throw new Error("Inbox message does not belong to the active character");
      }
      const { error } = await supabase
        .from('player_inbox')
        .delete()
        .eq('id', messageId)
        .eq('user_id', userId!);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inbox'] });
      queryClient.invalidateQueries({ queryKey: ['inbox-unread-count'] });
    },
  });

  return {
    messages: query.data || [],
    archivedMessages: archivedQuery.data || [],
    isLoading: query.isLoading,
    error: query.error,
    markAsRead: markAsRead.mutate,
    markAllAsRead: markAllAsRead.mutate,
    archiveMessage: archiveMessage.mutate,
    deleteMessage: deleteMessage.mutate,
    refetch: query.refetch,
  };
}

export function useUnreadInboxCount() {
  const { userId, profileId } = useActiveProfile();
  const queryClient = useQueryClient();
  const canPoll = useInboxPollingAvailability();
  useEffect(() => {
    if (!userId || !profileId) return;
    return retainInboxSubscription(queryClient, userId);
  }, [userId, profileId, queryClient]);

  return useQuery({
    queryKey: ['inbox-unread-count', userId, profileId],
    queryFn: async () => {
      if (!userId || !profileId) return 0;

      // Match isInboxMessageForProfile on the server, including account-wide rows.
      // A single OR predicate counts each message only once.
      const { count, error } = await supabase.from('player_inbox')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('is_read', false)
        .eq('is_archived', false)
        .or(`metadata->>profile_id.eq.${profileId},metadata->>scope.eq.account`);
      if (error) throw error;
      if (count === null) throw new Error('Inbox unread count unavailable');
      return count;
    },
    enabled: !!userId && !!profileId,
    refetchInterval: canPoll ? 30000 : false,
    refetchIntervalInBackground: false,
  });
}
