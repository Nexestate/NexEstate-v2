export type VideoSlideSource =
  | { kind: 'gallery'; marketingImageId: string }
  | { kind: 'local'; storeKey: string };

export type PersistedSlideRef = {
  id: string;
  durationMs: number;
  source: VideoSlideSource;
};