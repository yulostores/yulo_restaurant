// What the owner should read in the Status column. "active" only means published: an offer
// starting next week showed ACTIVE today, and one whose end date had passed still did too.
export function offerStatus(offer, at = Date.now()) {
  if (offer.status === "draft") return { key: "draft", label: "Draft" };
  if (offer.status === "expired") return { key: "expired", label: "Ended" };
  const start = offer.startDate ? new Date(offer.startDate).getTime() : null;
  const end = offer.endDate ? new Date(offer.endDate).getTime() : null;
  if (end !== null && end < at) return { key: "expired", label: "Ended" };
  if (start !== null && start > at) return { key: "scheduled", label: "Scheduled" };
  return { key: "active", label: "Active" };
}
