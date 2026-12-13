import type { VideoSlideSource } from './slideSource';

export type VideoAspect = '9:16' | '1:1' | '16:9';

export type VideoTemplateId = 'residential' | 'luxury' | 'commercial' | 'minimal';

export type VideoStudioSlide = {
  id: string;
  imageUrl: string;
  durationMs: number;
  /** Stable ref for session restore — never persist signed URLs. */
  source?: VideoSlideSource;
};

export type VideoStudioContent = {
  title: string;
  description: string;
  priceLabel: string;
  locationLabel: string;
  factsLine: string;
  brokerName: string;
  brokerPhone: string;
  brokerLogoUrl: string | null;
  contactLine: string;
};

export type VideoSlideFrameKind = 'opening' | 'image' | 'closing';

export type VideoExportTimelineSlide =
  | { kind: 'opening' }
  | { kind: 'image'; slideId: string }
  | { kind: 'closing' };

export type VideoStudioProject = {
  aspect: VideoAspect;
  template: VideoTemplateId;
  slides: VideoStudioSlide[];
  content: VideoStudioContent;
  transitionMs: number;
};

export const ASPECT_DIMENSIONS: Record<VideoAspect, { width: number; height: number }> = {
  '9:16': { width: 720, height: 1280 },
  '1:1': { width: 1080, height: 1080 },
  '16:9': { width: 1280, height: 720 },
};

export const DEFAULT_SLIDE_DURATION_MS = 2800;
export const DEFAULT_TRANSITION_MS = 400;