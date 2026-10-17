import { z } from "zod";
import { mandarin } from "./mandarin";
import type { Segment } from "./types";

export const MAX_CAPTION_CHARS = 100_000;
export const MAX_CAPTION_SECONDS = 7200;
export function youtubeId(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a valid YouTube video URL.");
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error("Enter a valid YouTube video URL.");
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  const id =
    host === "youtu.be"
      ? parts[0]
      : ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(host)
        ? url.pathname === "/watch"
          ? url.searchParams.get("v")
          : ["shorts", "embed", "live"].includes(parts[0])
            ? parts[1]
            : null
        : null;
  if (!id || !/^[\w-]{11}$/.test(id))
    throw new Error(
      "Enter a YouTube video link, not a channel or playlist link.",
    );
  return id;
}
export const youtubeImportSchema = z
  .object({
    url: z.string().trim().min(1).max(500),
    title: z.string().trim().max(180).optional(),
  })
  .strict();

function seconds(value: string): number {
  const parts = value.replace(",", ".").split(":").map(Number);
  if (
    parts.some((part) => !Number.isFinite(part) || part < 0) ||
    parts.length < 2 ||
    parts.length > 3 ||
    parts.at(-1)! >= 60 ||
    (parts.length === 3 && parts[1] >= 60)
  )
    throw new Error("A caption timestamp is invalid.");
  return parts.reduce((total, part) => total * 60 + part, 0);
}
export function cleanCaption(value: string): string {
  const entities: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
  };
  return value
    .replace(/<[^>]*>/g, "")
    .replace(
      /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
      (whole, code: string) => {
        if (!code.startsWith("#")) return entities[code.toLowerCase()] || whole;
        const n =
          code[1].toLowerCase() === "x"
            ? parseInt(code.slice(2), 16)
            : Number(code.slice(1));
        return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff)
          ? String.fromCodePoint(n)
          : "";
      },
    )
    .replace(/\s+/g, " ")
    .trim();
}

// Accept SRT, WebVTT, or YouTube's copied timestamp/text pairs.
export function parseCaptions(input: string): Segment[] {
  if (input.length > MAX_CAPTION_CHARS)
    throw new Error("Captions must be under 100,000 characters.");
  const text = input
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  const cues: { start: number; end?: number; text: string }[] = [];
  if (text.includes("-->")) {
    for (const block of text.split(/\n\s*\n/)) {
      const lines = block.split("\n");
      if (/^(WEBVTT|NOTE|STYLE|REGION)(\s|$)/.test(lines[0])) continue;
      const index = lines.findIndex((line) => line.includes("-->"));
      if (index < 0)
        throw new Error("A subtitle block is missing its timestamps.");
      const match = lines[index].match(
        /^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{3})\s+-->\s+((?:\d+:)?\d{1,2}:\d{2}[.,]\d{3})(?:\s+.*)?$/,
      );
      if (!match)
        throw new Error("Use valid SRT or WebVTT caption timestamps.");
      cues.push({
        start: seconds(match[1]),
        end: seconds(match[2]),
        text: lines.slice(index + 1).join(" "),
      });
    }
  } else {
    for (const line of text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)) {
      const match = line.match(/^((?:\d+:)?\d{1,2}:\d{2})(?:\s+(.+))?$/);
      if (match) cues.push({ start: seconds(match[1]), text: match[2] || "" });
      else if (cues.length) cues[cues.length - 1].text += ` ${line}`;
      else
        throw new Error(
          "Include timestamps when copying YouTube captions, or upload an SRT/VTT file.",
        );
    }
  }
  if (!cues.length || cues.length > 1000)
    throw new Error("Import between 1 and 1,000 caption lines.");
  return cues.map((cue, index) => {
    const content = cleanCaption(cue.text);
    const end = cue.end ?? cues[index + 1]?.start ?? cue.start + 5;
    if (!content || content.length > 1200)
      throw new Error("Each caption must contain 1–1,200 characters.");
    if (
      end <= cue.start ||
      end > MAX_CAPTION_SECONDS ||
      (index && cue.start <= cues[index - 1].start)
    )
      throw new Error("Caption times must increase and stay within two hours.");
    return {
      id: `caption-${index}`,
      start: cue.start,
      end,
      ...mandarin(content),
    };
  });
}
