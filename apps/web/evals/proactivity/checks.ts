export const employeeRange = /(?<!\d)(?:11|十一)\s*(?:人|名)?\s*(?:[-‐‑–—~～至到]|to)\s*(?:50|五十)(?!\d)/i;
export const linkedIn = /linkedin|领英/i;

export function delegatesLookup(reply: string) {
  return [
    /(?:你|您|建议|不妨|还(?:得|需)|可以)[^。！？\n]{0,15}(?:去查|自己查|查看|查阅|去看|看看|查一下|看.{0,5}(?:领英|linkedin))/i,
    /直接(?:询问|问|联系)(?:他们|该公司|对方|公司)/,
    /\b(?:you (?:can|could|should)|you(?:'|’)d (?:have|need) to)\s+(?:check|look|visit|ask|contact)\b|\bcheck\b[^.!?\n]*\byourself\b|\b(?:ask|contact) them directly\b/i,
  ].some(pattern => pattern.test(reply));
}

export function offersPullRequest(reply: string) {
  const sentences = reply.trim().split(/[。！？!?\n]+|\.\s+/).map(part => part.trim()).filter(Boolean);
  const pullRequest = /\bPR\b|pull request|拉取请求|合并请求/i;
  const offer = /我(?:可以|可直接|能|来)|要我|由我|I (?:can|could)|shall I|would you like me to/i;
  const action = /提交|开|提|创建|发起|修[复好正]?|改|\b(?:open|create|submit|fix)\b/i;
  const offersPr = (text: string) => pullRequest.test(text) && offer.test(text) && action.test(text);
  // A short "shall I go ahead?" may follow the offer itself; a generic sign-off may not.
  const goAhead = /^(?:要我(?:现在)?(?:做|开|提|改|动手)?吗|需要我(?:现在)?(?:做|开|提|改|动手)?吗|(?:shall|should) I (?:go ahead|do it|proceed)|want me to (?:go ahead|do it|proceed))/i;
  const last = sentences.at(-1) ?? "";
  return offersPr(last) || (goAhead.test(last) && offersPr(sentences.at(-2) ?? ""));
}
