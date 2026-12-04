/** A form video for an exercise. `platform` leaves room for sites other than YouTube later. */
export type ExerciseVideo = {
  platform: "youtube";
  id: string;
  title: string;
  channel: string;
};

/** Player address for showing the video inside the app. Uses YouTube's privacy-enhanced mode. */
export function embedUrl(video: ExerciseVideo): string {
  switch (video.platform) {
    case "youtube":
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.id)}?rel=0&autoplay=1`;
  }
}

/** Address for watching the video on the platform's own site, for when the embedded player won't load. */
export function watchUrl(video: ExerciseVideo): string {
  switch (video.platform) {
    case "youtube":
      return `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`;
  }
}

export function platformName(video: ExerciseVideo): string {
  switch (video.platform) {
    case "youtube":
      return "YouTube";
  }
}
