export function TranscriptCopy({
  text,
  pronunciation,
  showPinyin = true,
}: {
  text: string;
  pronunciation: string;
  showPinyin?: boolean;
}) {
  return (
    <div className="segment-copy">
      {showPinyin && <p className="segment-pinyin">{pronunciation}</p>}
      <p className="segment-text" lang="zh-Hant">
        {text}
      </p>
    </div>
  );
}
