import { describe, expect, it } from 'vitest';
import { formatExportContainerLabel } from './browserCapabilities';

describe('formatExportContainerLabel', () => {
  it('labels WebM honestly', () => {
    expect(formatExportContainerLabel('video/webm;codecs=vp9')).toBe('WebM (VP9)');
    expect(formatExportContainerLabel('video/webm;codecs=vp8')).toContain('WebM');
  });

  it('labels MP4 only when mime includes mp4', () => {
    expect(formatExportContainerLabel('video/mp4')).toBe('MP4 (H.264)');
  });
});