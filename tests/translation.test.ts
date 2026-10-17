import { afterEach, expect, it, vi } from "vitest";
import { translate } from "../src/lib/providers";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it.each([
  { registers: ["casual", "neutral"], domains: ["everyday", "travel"] },
  { registers: ["invented"], domains: "academic" },
])(
  "suggests usage in the existing translation call and tolerates unusable labels",
  async (labels) => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "test-model");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      meaning: "tea",
                      pinyin: "chá",
                      ...labels,
                    }),
                  },
                ],
              },
            },
          ],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const result = await translate("茶", "一杯茶");
    expect(result.meaning).toBe("tea");
    expect(result.registers).toEqual(
      Array.isArray(labels.domains) ? labels.registers : [],
    );
    expect(result.domains).toEqual(
      Array.isArray(labels.domains) ? labels.domains : [],
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  },
);

it.each([
  {
    selectedText: "我本來想搭公車去學校，但是因為下雨，所以決定坐計程車。",
    context: "我本來想搭公車去學校，但是因為下雨，所以決定坐計程車。",
    meaning:
      "I originally wanted to take the bus to school, but because it was raining, I decided to take a taxi.",
    pinyin:
      "wǒ běn lái xiǎng dā gōng chē qù xué xiào, dàn shì yīn wèi xià yǔ, suǒ yǐ jué dìng zuò jì chéng chē.",
  },
  {
    selectedText: "計程車",
    context: "我本來想搭公車去學校，但是因為下雨，所以決定坐計程車。",
    meaning: "taxi",
    pinyin: "jì chéng chē",
  },
])(
  "preserves the complete selection and translation: $selectedText",
  async (example) => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODEL", "test-model");
    const expected = { meaning: example.meaning, pinyin: example.pinyin };
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        candidates: [
          { content: { parts: [{ text: JSON.stringify(expected) }] } },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    expect(await translate(example.selectedText, example.context)).toEqual({
      ...expected,
      registers: [],
      domains: [],
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(JSON.parse(request.contents[0].parts[0].text)).toEqual({
      selectedText: example.selectedText,
      context: example.context,
    });
  },
);
