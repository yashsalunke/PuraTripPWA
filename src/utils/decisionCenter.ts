// Ranking helpers are deterministic so realtime updates can be re-evaluated
// without duplicate writes or notifications.
// Removes unknown and repeated choices while preserving order for safe ranking writes.
export const sanitizeRanking = (optionIds: string[], ranking: string[] = []) => {
  const valid = new Set(optionIds);
  return [...new Set(ranking.filter((optionId) => valid.has(optionId)))];
};

// Calculates deterministic ranked-vote totals without mutating votes or component state.
export const calculateRankedScores = (optionIds: string[], votes: Record<string, string[]> = {}) => {
  const scores = Object.fromEntries(optionIds.map((optionId) => [optionId, 0]));
  Object.values(votes).forEach((rawRanking) => {
    sanitizeRanking(optionIds, rawRanking).forEach((optionId, index) => {
      scores[optionId] += Math.max(1, optionIds.length - index);
    });
  });
  return scores;
};
