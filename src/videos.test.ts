import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import { embedUrl, watchUrl, type ExerciseVideo } from "./videos";

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

describe("exercise videos", () => {
  it("gives every exercise a well-formed YouTube video with a title and channel", () => {
    for (const [exerciseId, exercise] of Object.entries(EXERCISES)) {
      expect(exercise.video.id, exerciseId).toMatch(YOUTUBE_ID);
      expect(exercise.video.title, exerciseId).not.toBe("");
      expect(exercise.video.channel, exerciseId).not.toBe("");
    }
  });

  it("uses a different video for each exercise", () => {
    const ids = Object.values(EXERCISES).map((exercise) => exercise.video.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("video addresses", () => {
  const squatVideo: ExerciseVideo = { platform: "youtube", id: "ZLJBfYF_oO0", title: "Squat", channel: "Coach" };

  it("plays inside the app through YouTube's privacy-enhanced player", () => {
    expect(embedUrl(squatVideo)).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/ZLJBfYF_oO0\?/);
  });

  it("links to the same video on YouTube as a fallback", () => {
    expect(watchUrl(squatVideo)).toBe("https://www.youtube.com/watch?v=ZLJBfYF_oO0");
  });
});
