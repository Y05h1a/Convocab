"use client";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { chineseText, type ChineseScript } from "@/lib/chinese-script";
const ScriptContext = createContext<ChineseScript>("traditional");
export function ChineseScriptProvider({
  script,
  children,
}: {
  script: ChineseScript;
  children: ReactNode;
}) {
  return (
    <ScriptContext.Provider value={script}>{children}</ScriptContext.Provider>
  );
}
export function useChinese() {
  const script = useContext(ScriptContext);
  return useMemo(
    () => ({
      script,
      lang: script === "simplified" ? "zh-Hans" : "zh-Hant",
      text: (value: string) => chineseText(value, script),
    }),
    [script],
  );
}
