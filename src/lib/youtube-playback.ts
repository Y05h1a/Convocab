export function youtubePlaybackError(code?: number) {
  if (code === 101 || code === 150)
    return {
      title: "Watch this video on YouTube",
      message:
        "The video owner has disabled playback on other websites. Your transcript is still available here: select text to translate it and save words.",
    };
  if (code === 100)
    return {
      title: "This video is no longer available",
      message:
        "The video may be private or removed. You can still study the imported transcript and save words.",
    };
  return {
    title: "YouTube playback is unavailable",
    message:
      "Try opening the video on YouTube. Your imported transcript is still available to translate and study here.",
  };
}
