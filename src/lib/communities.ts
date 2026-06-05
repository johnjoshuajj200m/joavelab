export const COMMUNITIES = [
  { id: "feed", name: "Feed" },
  { id: "qa", name: "Q&A" },
  { id: "africa", name: "Africa" },
  { id: "usa", name: "USA" },
  { id: "europe", name: "Europe" },
  { id: "stories", name: "Stories" },
  { id: "business", name: "Business" },
  { id: "education", name: "Education" },
  { id: "lifestyle", name: "Lifestyle" },
  { id: "opportunities", name: "Opportunities" },
] as const;

/** Sub-navigation only (Africa, USA, …) — excludes top-level Feed & Q&A. */
export const COMMUNITY_REGIONS = COMMUNITIES.filter(
  (c) => c.id !== "feed" && c.id !== "qa",
);

export const COMMUNITY_CHAT_META: Record<
  string,
  { groupName: string; description: string }
> = {
  africa: {
    groupName: "African Stories",
    description: "Narratives and lived experiences from across Africa.",
  },
  usa: {
    groupName: "Global Voices",
    description: "US perspectives in a wider global conversation.",
  },
  europe: {
    groupName: "Readers Circle",
    description: "European readers sharing books and reflections.",
  },
  stories: {
    groupName: "Story Time",
    description: "Personal stories, growth journeys, and honest writing.",
  },
  business: {
    groupName: "Deep Conversations",
    description: "Career, purpose, business ideas, and real talk.",
  },
  education: {
    groupName: "Upcoming Writers",
    description: "Learning, writing craft, and improving together.",
  },
  lifestyle: {
    groupName: "Late Night Thoughts",
    description: "Daily life reflections, wellness, and slow moments.",
  },
  opportunities: {
    groupName: "Book Lovers",
    description: "Open calls, resources, and opportunities for readers.",
  },
};
