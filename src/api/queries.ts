import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CourseData } from '../../shared/course';
import type { NewMatchNote } from '../../shared/notes';
import type { Club, Match, MatchDetail, MatchNote, Member } from '../../shared/types';
import { ApiError, apiRequest } from './client';

const notFound = (error: unknown) => error instanceof ApiError && error.status === 404;

export const useClub = () => useQuery({ queryKey: ['club'], queryFn: () => apiRequest<Club>('/api/club') });

export const useMembers = () => useQuery({ queryKey: ['members'], queryFn: () => apiRequest<Member[]>('/api/members') });

export const useMatches = () => useQuery({ queryKey: ['matches'], queryFn: () => apiRequest<Match[]>('/api/matches') });

/** Toute la saison, match par match, pour la course au classement. */
export const useCourse = () => useQuery({ queryKey: ['course'], queryFn: () => apiRequest<CourseData>('/api/matches?vue=course') });

export const useMatchDetail =(matchId: number) =>
  useQuery({
    queryKey: ['match', matchId],
    queryFn: () => apiRequest<MatchDetail>(`/api/matches/${matchId}`),
    enabled: Number.isInteger(matchId) && matchId > 0,
    retry: (count, error) => !notFound(error) && count < 1,
  });

/** Admin : premier match joué dans la division actuelle (null : aucun encore), pour démarrer le suivi. */
export function useDivisionStart() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (matchId: number | null) => apiRequest<{ ok: true }>('/api/club', { method: 'POST', body: JSON.stringify({ matchId }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['club'] }),
  });
}

export function useAddMatchNote(matchId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (note: NewMatchNote) =>
      apiRequest<MatchNote>(`/api/matches/${matchId}/notes`, { method: 'POST', body: JSON.stringify(note) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['match', matchId] }),
  });
}
