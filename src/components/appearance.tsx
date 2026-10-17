"use client";
import { useRef, useState } from "react";
import { Check, ImagePlus, LoaderCircle, Palette, Trash2 } from "lucide-react";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";
import { themes, backdropHelp } from "@/lib/preferences";
import type { PreferenceController } from "./use-preferences";

export function Appearance({ settings }: { settings: PreferenceController }) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<"themes" | "backdrop">("themes");
  const [filter, setFilter] = useState<"all" | "light" | "dark">("all");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function change(action: () => Promise<unknown>) {
    setError("");
    setSaved(false);
    try {
      await action();
      setSaved(true);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "The setting could not be saved. Try again.",
      );
    }
  }
  const disabled = settings.saving || !settings.ready;
  return (
    <>
      <button
        className="appearance-trigger"
        onClick={() => setOpen(true)}
        aria-label="Choose appearance theme"
        title="Choose appearance theme"
      >
        <Palette size={17} />
        <span>Appearance</span>
      </button>
      <Dialog
        className="appearance-dialog"
        open={open}
        onOpenChange={setOpen}
        title="Your space, your colors"
        description={
          settings.cloud
            ? "Themes and backdrops are saved to your account, across devices."
            : "Make this demo your own. Changes are saved in this browser."
        }
      >
        <div
          className="appearance-sections"
          role="group"
          aria-label="Appearance settings"
        >
          <button
            aria-pressed={section === "themes"}
            onClick={() => setSection("themes")}
          >
            <Palette size={16} />
            Themes
          </button>
          <button
            aria-pressed={section === "backdrop"}
            onClick={() => setSection("backdrop")}
          >
            <ImagePlus size={16} />
            Backdrop
          </button>
        </div>
        {settings.error && (
          <div className="inline-error" role="alert">
            {settings.error}
            <Button variant="outline" onClick={() => void settings.reload()}>
              Retry settings
            </Button>
          </div>
        )}
        {section === "themes" ? (
          <>
            <div
              className="theme-filter"
              role="group"
              aria-label="Filter themes"
            >
              {(["all", "light", "dark"] as const).map((value) => (
                <button
                  key={value}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {value === "all"
                    ? "All palettes"
                    : value === "light"
                      ? "Light"
                      : "Dark"}
                </button>
              ))}
            </div>
            <div
              className="theme-options"
              role="group"
              aria-label="Color themes"
            >
              {themes
                .filter(
                  (item) =>
                    filter === "all" || item.dark === (filter === "dark"),
                )
                .map((item) => (
                  <button
                    disabled={disabled}
                    key={item.id}
                    className="theme-option"
                    aria-pressed={settings.preferences.theme === item.id}
                    onClick={() =>
                      void change(() => settings.save({ theme: item.id }))
                    }
                  >
                    <span
                      className="theme-preview"
                      aria-hidden="true"
                      style={{ background: item.colors[2] }}
                    >
                      <span style={{ background: item.colors[1] }} />
                      <span style={{ background: item.colors[0] }} />
                      <span style={{ background: item.colors[1] }} />
                    </span>
                    <span className="theme-option-label">
                      <strong>{item.name}</strong>
                      {settings.preferences.theme === item.id && (
                        <Check size={16} aria-hidden="true" />
                      )}
                    </span>
                    <small>{item.description}</small>
                  </button>
                ))}
            </div>
          </>
        ) : (
          <div className="backdrop-settings">
            <div
              className="backdrop-preview"
              style={
                settings.preferences.backdrop
                  ? {
                      backgroundImage: `url(${JSON.stringify(settings.preferences.backdrop.url)})`,
                    }
                  : undefined
              }
            >
              {!settings.preferences.backdrop && (
                <>
                  <ImagePlus size={30} />
                  <span>A little scenery for your workspace</span>
                </>
              )}
            </div>
            <p className="small muted">
              Your picture sits behind the workspace. Panels keep solid fills so
              transcripts stay easy to read.
            </p>
            <p className="small muted" id="backdrop-requirements">
              {backdropHelp} Large images are optimized before storage.
            </p>
            <input
              ref={input}
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Upload custom backdrop"
              aria-describedby="backdrop-requirements"
              disabled={disabled}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void change(() => settings.uploadBackdrop(file));
              }}
            />
            <div className="button-row">
              <Button
                disabled={disabled}
                onClick={() => input.current?.click()}
              >
                <ImagePlus size={16} />
                {settings.preferences.backdrop
                  ? "Replace picture"
                  : "Choose picture"}
              </Button>
              {settings.preferences.backdrop && (
                <Button
                  variant="outline"
                  disabled={disabled}
                  onClick={() => void change(settings.removeBackdrop)}
                >
                  <Trash2 size={16} />
                  Remove
                </Button>
              )}
            </div>
          </div>
        )}
        <div className="appearance-status" role="status">
          {settings.saving ? (
            <>
              <LoaderCircle size={14} className="spin" />
              Saving…
            </>
          ) : saved ? (
            <>
              <Check size={14} />
              {settings.cloud
                ? "Saved to your account"
                : "Saved in this browser"}
            </>
          ) : !settings.ready && !settings.error ? (
            "Loading your settings…"
          ) : (
            "Changes save automatically"
          )}
        </div>
        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}
      </Dialog>
    </>
  );
}
