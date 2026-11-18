import type { Segment } from "./types";
import { sourceSelection } from "./chinese-script";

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

  const parts: { index: number; text: string; offset: number }[] = [];
  root.querySelectorAll<HTMLElement>(".segment-text").forEach((line, index) => {
    if (!range.intersectsNode(line)) return;
    const part = range.cloneRange();
    if (!line.contains(range.startContainer)) part.setStart(line, 0);
    if (!line.contains(range.endContainer))
      part.setEnd(line, line.childNodes.length);
    const prefix = document.createRange();
    prefix.selectNodeContents(line);
    prefix.setEnd(part.startContainer, part.startOffset);
    const start = prefix.toString().length;
    const text = sourceSelection(
      segments[index]?.text || "",
      line.textContent || "",
      start,
      start + part.toString().length,
    );
    if (text?.trim())
      parts.push({
        index,
        text,
        offset:
          sourceSelection(
            segments[index]?.text || "",
            line.textContent || "",
            0,
            start,
          )?.length || 0,
      });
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
    offset: parts[0].offset,
  };
}
