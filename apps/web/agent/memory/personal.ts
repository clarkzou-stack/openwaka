import { conversationMemory } from "../lib/memory-slot";

export default conversationMemory(
  "personal",
  "Personal memory private to the current member across their linked 1:1 chats. Use for this member's confirmed, durable preferences, working habits, and ongoing personal context (e.g., report format, language defaults, recurring priorities). Do not store team-wide knowledge (use organization memory), channel conventions, other people's private data, or one-off requests.",
);
