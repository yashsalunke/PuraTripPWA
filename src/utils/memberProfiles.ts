import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';
import type { TripUser } from '../features/trip/tripWorkspaceTypes';

export const getMemberProfiles = async (tripId?: string, emails?: string[]) => {
  const result = await httpsCallable<{ tripId?: string; emails?: string[] }, { profiles: Record<string, TripUser & Record<string, unknown>> }>(functions, 'getMemberProfiles')({ ...(tripId ? { tripId } : {}), ...(emails ? { emails } : {}) });
  return result.data.profiles;
};
export const getTripSettlementProfiles = async (tripId: string) => {
  const result = await httpsCallable<{ tripId: string }, { profiles: Record<string, TripUser> }>(functions, 'getTripSettlementProfiles')({ tripId });
  return result.data.profiles;
};
