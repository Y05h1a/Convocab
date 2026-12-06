"use client";
import { responseMessage } from "@/lib/service-messages";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import {
  defaultPreferences,
  themes,
  goalSchema,
  timeZoneSchema,
  preferencePatchSchema,
  MAX_BACKDROP_BYTES,
  validateBackdropDimensions,
  backdropHelp,
  localProgress,
  type Preferences,
  type PreferencePatch,
  type Progress,
} from "@/lib/preferences";
import type { Word } from "@/lib/types";

function localSettings(key: string, identity: string): Preferences {
  const value = JSON.parse(localStorage.getItem(key) || "null");
  const theme =
    value?.theme ?? localStorage.getItem(`convocab-theme:${identity}`);
  return {
    ...defaultPreferences,
    name: typeof value?.name === "string" ? value.name.trim().slice(0, 40) : "",
    chineseScript:
      value?.chineseScript === "simplified" ? "simplified" : "traditional",
    theme: themes.some((item) => item.id === theme)
      ? theme
      : defaultPreferences.theme,
    pauseOnLookup:
      typeof value?.pauseOnLookup === "boolean"
        ? value.pauseOnLookup
        : defaultPreferences.pauseOnLookup,
    goal: goalSchema.safeParse(value?.goal).success ? value.goal : null,
    timeZone: timeZoneSchema.safeParse(value?.timeZone).success
      ? value.timeZone
      : Intl.DateTimeFormat().resolvedOptions().timeZone,
    goalPromptDismissed: value?.goalPromptDismissed === true,
    backdrop:
      typeof value?.backdrop?.url === "string" &&
      value.backdrop.url.length < 1_500_000 &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value.backdrop.url)
        ? value.backdrop
        : null,
    configured: Boolean(value),
  };
}
async function localBackdrop(
  file: File,
): Promise<NonNullable<Preferences["backdrop"]>> {
  const image = await createImageBitmap(file);
  try {
    if (!validateBackdropDimensions(image.width, image.height))
      throw new Error(backdropHelp);
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not prepare the image.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.75);
    if (url.length > 1_400_000)
      throw new Error("Try an image with a smaller file size.");
    return { url, width: canvas.width, height: canvas.height };
  } finally {
    image.close();
  }
}
export function usePreferences(
  cloud: boolean,
  identity: string,
  signedIn: boolean,
) {
  const [preferences, setPreferences] =
    useState<Preferences>(defaultPreferences);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const generation = useRef(0);
  const key = `convocab-preferences:${identity}`;
  const reload = useCallback(async () => {
    const requestId = ++generation.current;
    setError("");
    setReady(false);
    try {
      let local = {
        ...defaultPreferences,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
      try {
        local = localSettings(key, identity);
      } catch {
        /* Server settings remain available. */
      }
      let next = cloud ? await api<Preferences>("preferences") : local;
      // Signed-out visits start in the product's default palette. Account
      // preferences remain intact, and visitors can preview themes this visit.
      if (!signedIn) next = { ...next, theme: defaultPreferences.theme };
      if (cloud && !next.configured)
        next = await api<Preferences>(
          "preferences",
          {
            theme: local.theme,
            timeZone: local.timeZone,
            chineseScript: local.chineseScript,
          },
          "PATCH",
        );
      if (requestId === generation.current) {
        setPreferences(next);
        setReady(true);
      }
    } catch (error) {
      if (requestId === generation.current)
        setError(
          error instanceof Error
            ? error.message
            : "Preferences could not be loaded.",
        );
    }
  }, [cloud, key, identity, signedIn]);
  useEffect(() => {
    void reload();
    return () => {
      generation.current++;
    };
  }, [reload]);
  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
  }, [preferences.theme]);
  async function change(action: () => Promise<Preferences>) {
    if (!ready)
      throw new Error(
        "Wait for your account settings to load, then try again.",
      );
    if (lock.current)
      throw new Error("Another setting is still saving. Please wait.");
    lock.current = true;
    setSaving(true);
    try {
      const next = await action();
      if (!cloud) {
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          throw new Error(
            "Browser storage is full or blocked. Export your guest word bank before clearing site data.",
          );
        }
      }
      setPreferences(next);
      return next;
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  async function save(input: PreferencePatch) {
    const patch = preferencePatchSchema.parse(input);
    return change(async () =>
      cloud
        ? api<Preferences>("preferences", patch, "PATCH")
        : {
            ...preferences,
            ...patch,
            ...(patch.goal ? { goalPromptDismissed: true } : {}),
            configured: true,
          },
    );
  }
  async function backdropRequest(method: "PUT" | "DELETE", file?: File) {
    const response = await fetch("/api/backdrop", {
      method,
      body: file,
      headers: file ? { "content-type": file.type } : undefined,
    });
    if (!response.headers.get("content-type")?.includes("application/json"))
      throw new Error(responseMessage(response.status, "backdrop"));
    const data = await response.json();
    if (!response.ok)
      throw new Error(
        typeof data.error === "string"
          ? data.error
          : "The backdrop could not be saved.",
      );
    return data as Preferences;
  }
  async function uploadBackdrop(file: File) {
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > MAX_BACKDROP_BYTES
    )
      throw new Error(backdropHelp);
    return change(async () =>
      cloud
        ? backdropRequest("PUT", file)
        : {
            ...preferences,
            backdrop: await localBackdrop(file),
            configured: true,
          },
    );
  }
  async function removeBackdrop() {
    return change(async () =>
      cloud ? backdropRequest("DELETE") : { ...preferences, backdrop: null },
    );
  }
  return {
    preferences,
    cloud,
    ready,
    error,
    saving,
    reload,
    save,
    uploadBackdrop,
    removeBackdrop,
  };
}
export type PreferenceController = ReturnType<typeof usePreferences>;
export function useGoalProgress(settings: PreferenceController, words: Word[]) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const {
    cloud,
    ready,
    preferences: { timeZone },
  } = settings;
  useEffect(() => {
    if (!ready) return;
    let stopped = false;
    const update = async () => {
      try {
        const next = cloud
          ? await api<Progress>("preferences/progress")
          : localProgress(words, new Date(), timeZone);
        if (!stopped) {
          setProgress(next);
          setError("");
        }
      } catch {
        if (!stopped) {
          setProgress(null);
          setError("Progress could not be loaded.");
        }
      }
    };
    void update();
    const timer = setInterval(() => {
      if (!document.hidden) void update();
    }, 60_000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [cloud, ready, words, timeZone, refresh]);
  return { progress, error, retry: () => setRefresh((value) => value + 1) };
}

