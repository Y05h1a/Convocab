import type { Segment } from "./types";

// Read only transcript text from the DOM range. Browser selection.toString()
// also includes the timestamps, pinyin, and controls between transcript lines.
export function readTranscriptSelection(
  root: HTMLElement,
  selection: Selection | null,
  segments: Segment[],
) {
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1)
    return null;
  const range = selection.getRangeAt(0);
  if (
    !root.contains(range.startContainer) ||
    !root.contains(range.endContainer)
  )
    return null;

  const parts: { index: number; text: string }[] = [];
  root.querySelectorAll<HTMLElement>(".segment-text").forEach((line, index) => {
    if (!range.intersectsNode(line)) return;
    const part = range.cloneRange();
    if (!line.contains(range.startContainer)) part.setStart(line, 0);
    if (!line.contains(range.endContainer))
      part.setEnd(line, line.childNodes.length);
    const text = part.toString();
    if (text.trim()) parts.push({ index, text });
  });
  if (!parts.length) return null;
  const first = parts[0].index;
  const last = parts[parts.length - 1].index;
  if (!segments[first] || !segments[last]) return null;
  return {
    text: parts
      .map((part) => part.text)
      .join("\n")
      .trim(),
    context: segments
      .slice(first, last + 1)
      .map((segment) => segment.text)
      .join("\n"),
    start: segments[first].start,
  };
}
