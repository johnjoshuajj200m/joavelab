import type { PostCardInput } from "@/components/PostCard";

// Future: personalization boost, e.g. if user prefers romance → add weight when tag/community matches.

/** “Likes in the last hour” isn’t tracked per doc — surrogate: very new post + traction. */
const SURGE_LAST_HOURS = 1;
const SURGE_MIN_LIKES = 5;
const SURGE_SCORE_BOOST = 50;

const EMOTION_TAG_BOOST = 20;

export function hoursSincePost(
  createdAt?: { seconds?: number } | null,
): number {
  if (!createdAt?.seconds) return 0;
  return (Date.now() / 1000 - createdAt.seconds) / 3600;
}

function getLikes(p: PostCardInput): number {
  return p.likesCount ?? p.likes ?? 0;
}

function getComments(p: PostCardInput): number {
  return p.commentsCount ?? p.commentCount ?? p.comments ?? 0;
}

function getSaves(p: PostCardInput): number {
  return (p.saveCount ?? p.saves ?? 0) as number;
}

function getViews(p: PostCardInput): number {
  return typeof p.viewsCount === "number" ? p.viewsCount : 0;
}

/** Base engagement score before time decay / boosts / noise. */
export function computeRawScore(post: PostCardInput): number {
  return (
    getLikes(post) * 3 +
    getComments(post) * 5 +
    getSaves(post) * 7 +
    getViews(post) * 1
  );
}

/** Hide cold posts stuck with no traction after a grace window. */
export function passesQualityGate(post: PostCardInput): boolean {
  const likes = getLikes(post);
  const comments = getComments(post);
  const h = hoursSincePost(post.createdAt);
  const dead = likes < 2 && comments === 0 && h > 2;
  return !dead;
}

function trendingSurgeBoost(post: PostCardInput): number {
  const h = hoursSincePost(post.createdAt);
  const likes = getLikes(post);
  if (h <= SURGE_LAST_HOURS && likes >= SURGE_MIN_LIKES) {
    return SURGE_SCORE_BOOST;
  }
  return 0;
}

function tagBoost(post: PostCardInput): number {
  const t = post.tag?.trim().toLowerCase() ?? "";
  if (t === "confession" || t === "drama") {
    return EMOTION_TAG_BOOST;
  }
  return 0;
}

/**
 * Ranking score after decay, boosts, randomness (recomputed on each snapshot).
 */
export function computeFinalScore(post: PostCardInput): number {
  const score = computeRawScore(post);
  const timeDecay = hoursSincePost(post.createdAt);
  let finalScore = score / (1 + timeDecay * 0.5);
  finalScore += trendingSurgeBoost(post);
  finalScore += tagBoost(post);
  finalScore += Math.random() * 5;
  return finalScore;
}

export function rankPostsByEngagement(
  posts: PostCardInput[],
): PostCardInput[] {
  return [...posts]
    .filter(passesQualityGate)
    .map((post) => ({ post, finalScore: computeFinalScore(post) }))
    .sort((a, b) => b.finalScore - a.finalScore)
    .map(({ post }) => post);
}

/** Top N for carousel / featured strip; remainder for main timeline. */
export function splitFeaturedAndRest(
  ranked: PostCardInput[],
  featuredCount: number,
): { featured: PostCardInput[]; rest: PostCardInput[] } {
  return {
    featured: ranked.slice(0, featuredCount),
    rest: ranked.slice(featuredCount),
  };
}
