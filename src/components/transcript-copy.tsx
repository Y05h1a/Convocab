"use client";
import { useChinese } from "./chinese-script";
export function TranscriptCopy({
  text,
  pronunciation,
  showPinyin = true,
}: {
  text: string;
  pronunciation: string;
  showPinyin?: boolean;
}) {
  const chinese = useChinese();
  return (
    <div className="segment-copy">
      {showPinyin && <p className="segment-pinyin">{pronunciation}</p>}
      <p className="segment-text" lang={chinese.lang}>
        {chinese.text(text)}
      </p>
    </div>
  );
}
