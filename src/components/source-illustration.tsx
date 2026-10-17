"use client";
import { useId } from "react";
export function SourceIllustration({ kind }: { kind: "video" | "audio" }) {
  const id = useId();
  return (
    <svg
      className="source-illustration"
      viewBox="0 0 360 180"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x2="1" y2="1">
          <stop stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--foreground)" />
        </linearGradient>
      </defs>
      <circle cx="290" cy="55" r="67" fill="var(--accent-strong)" />
      <circle
        cx="75"
        cy="145"
        r="75"
        fill="var(--accent-strong)"
        opacity=".65"
      />
      {kind === "video" ? (
        <>
          <g transform="rotate(-5 180 90)">
            <rect
              x="66"
              y="23"
              width="232"
              height="134"
              rx="16"
              fill="var(--foreground)"
              opacity=".12"
              transform="translate(0 8)"
            />
            <rect
              x="62"
              y="17"
              width="232"
              height="134"
              rx="16"
              fill={`url(#${id})`}
            />
            <circle cx="178" cy="70" r="27" fill="var(--on-primary)" />
            <path d="M172 57 172 83 192 70Z" fill="var(--primary)" />
            <rect
              x="78"
              y="113"
              width="200"
              height="4"
              rx="2"
              fill="var(--on-primary)"
              opacity=".3"
            />
            <rect
              x="78"
              y="113"
              width="76"
              height="4"
              rx="2"
              fill="var(--on-primary)"
            />
            <circle cx="154" cy="115" r="5" fill="var(--on-primary)" />
          </g>
          <g transform="rotate(4 230 134)">
            <rect
              x="139"
              y="124"
              width="171"
              height="37"
              rx="10"
              fill="var(--surface)"
              stroke="var(--border)"
            />
            <text
              x="155"
              y="148"
              fill="var(--foreground)"
              fontSize="17"
              fontWeight="600"
            >
              你好，今天好嗎？
            </text>
          </g>
          <path
            d="M43 45v18m-9-9h18M311 92v14m-7-7h14"
            stroke="var(--primary)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <g transform="rotate(4 180 90)">
            <rect
              x="63"
              y="32"
              width="235"
              height="126"
              rx="17"
              fill="var(--foreground)"
              opacity=".12"
            />
            <rect
              x="60"
              y="24"
              width="235"
              height="126"
              rx="17"
              fill={`url(#${id})`}
            />
            <circle cx="85" cy="46" r="4" fill="var(--on-primary)" />
            <rect
              x="97"
              y="43"
              width="55"
              height="5"
              rx="2"
              fill="var(--on-primary)"
              opacity=".6"
            />
            {[
              18, 32, 50, 29, 66, 46, 25, 55, 72, 42, 62, 31, 20, 45, 28, 16,
            ].map((h, i) => (
              <rect
                key={i}
                x={82 + i * 12}
                y={91 - h / 2}
                width="5"
                height={h}
                rx="2.5"
                fill="var(--on-primary)"
                opacity={i % 3 === 0 ? 1 : 0.65}
              />
            ))}
            <rect
              x="81"
              y="133"
              width="190"
              height="3"
              rx="2"
              fill="var(--on-primary)"
              opacity=".35"
            />
          </g>
          <g transform="rotate(-7 76 122)">
            <rect
              x="30"
              y="104"
              width="81"
              height="49"
              rx="12"
              fill="var(--surface)"
              stroke="var(--border)"
            />
            <circle cx="51" cy="129" r="8" fill="var(--primary)" />
            <path
              d="M70 122h24m-24 9h17"
              stroke="var(--foreground)"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
          <path
            d="M319 54v18m-9-9h18M46 64v14m-7-7h14"
            stroke="var(--primary)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}
