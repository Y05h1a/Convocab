"use client";
import { ExternalLink, Captions } from "lucide-react";
import { youtubePlaybackError } from "@/lib/youtube-playback";
import { trackAnalytics } from "@/lib/analytics-client";
import {
  useEffect,
  useRef,
  useState,
  useImperativeHandle,
  type Ref,
} from "react";

export type YouTubeControls = {
  seek: (time: number) => void;
  pause: () => void;
};
type Player = {
  seekTo: (time: number, allowSeekAhead: boolean) => void;
  pauseVideo: () => void;
  getCurrentTime: () => number;
  getIframe: () => HTMLIFrameElement;
  destroy: () => void;
};
type YouTubeAPI = {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width: string;
      height: string;
      playerVars: { origin: string; playsinline: number };
      events: {
        onReady: () => void;
        onError: (event: { data: number }) => void;
        onStateChange: (event: { data: number }) => void;
      };
    },
  ) => Player;
};
declare global {
  interface Window {
    YT?: YouTubeAPI;
    onYouTubeIframeAPIReady?: () => void;
  }
}
let apiPromise: Promise<YouTubeAPI> | undefined;
function loadPlayer(): Promise<YouTubeAPI> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise)
    apiPromise = new Promise<YouTubeAPI>((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      const script = document.createElement("script");
      const timer = setTimeout(() => fail(), 15000);
      function fail() {
        clearTimeout(timer);
        script.remove();
        reject(new Error("YouTube could not load."));
      }
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timer);
        previous?.();
        if (window.YT) resolve(window.YT);
        else fail();
      };
      script.src = "https://www.youtube.com/iframe_api";
      script.onerror = fail;
      document.head.appendChild(script);
    }).catch((error) => {
      apiPromise = undefined;
      throw error;
    });
  return apiPromise;
}
export function YouTubePlayer({
  videoId,
  onTime,
  ref,
}: {
  videoId: string;
  onTime: (time: number) => void;
  ref: Ref<YouTubeControls>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const timeCallback = useRef(onTime);
  const [error, setError] = useState<ReturnType<
    typeof youtubePlaybackError
  > | null>(null);
  useEffect(() => {
    timeCallback.current = onTime;
  }, [onTime]);
  useImperativeHandle(
    ref,
    () => ({
      seek(time) {
        player.current?.seekTo(time, true);
      },
      pause() {
        player.current?.pauseVideo();
      },
    }),
    [],
  );
  useEffect(() => {
    let disposed = false;
    let playbackFailed = false;
    let instance: Player | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    setError(null);
    loadPlayer()
      .then((api) => {
        if (disposed || !container.current) return;
        const mount = document.createElement("div");
        container.current.replaceChildren(mount);
        instance = new api.Player(mount, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: { origin: window.location.origin, playsinline: 1 },
          events: {
            onStateChange(event) {
              if (!disposed && event.data === 1)
                trackAnalytics("playback_started");
            },
            onReady() {
              if (disposed || playbackFailed || !instance) return;
              player.current = instance;
              instance.getIframe().title = "YouTube lesson video";
              timer = setInterval(
                () => timeCallback.current(instance!.getCurrentTime()),
                250,
              );
            },
            onError(event) {
              if (!disposed) {
                playbackFailed = true;
                clearInterval(timer);
                player.current = null;
                setError(youtubePlaybackError(event.data));
              }
            },
          },
        });
      })
      .catch(() => {
        if (!disposed) setError(youtubePlaybackError());
      });
    return () => {
      disposed = true;
      clearInterval(timer);
      player.current = null;
      instance?.destroy();
    };
  }, [videoId]);
  return (
    <div className="youtube-player">
      <div className="youtube-frame" ref={container} hidden={!!error} />
      {error && (
        <div className="youtube-unavailable" role="status">
          <Captions size={30} aria-hidden="true" />
          <h3>{error.title}</h3>
          <p>{error.message}</p>
          <small>
            Playback in another tab will not sync with this transcript.
          </small>
        </div>
      )}
      <a
        href={`https://www.youtube.com/watch?v=${videoId}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Open video on YouTube <ExternalLink size={14} aria-hidden="true" />
      </a>
    </div>
  );
}
