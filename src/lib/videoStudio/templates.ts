import type { VideoTemplateId } from './types';

export type TemplatePalette = {
  id: VideoTemplateId;
  label: string;
  background: string;
  overlay: string;
  titleColor: string;
  bodyColor: string;
  accent: string;
};

export const VIDEO_TEMPLATES: TemplatePalette[] = [
  {
    id: 'classic',
    label: 'קלאסי',
    background: '#0f172a',
    overlay: 'rgba(15,23,42,0.55)',
    titleColor: '#f8fafc',
    bodyColor: '#cbd5e1',
    accent: '#3b82f6',
  },
  {
    id: 'bold',
    label: 'בולט',
    background: '#111827',
    overlay: 'rgba(59,130,246,0.35)',
    titleColor: '#ffffff',
    bodyColor: '#e2e8f0',
    accent: '#8b5cf6',
  },
  {
    id: 'minimal',
    label: 'מינימלי',
    background: '#1e293b',
    overlay: 'rgba(0,0,0,0.4)',
    titleColor: '#f1f5f9',
    bodyColor: '#94a3b8',
    accent: '#10b981',
  },
];

export function templateById(id: VideoTemplateId): TemplatePalette {
  return VIDEO_TEMPLATES.find((t) => t.id === id) ?? VIDEO_TEMPLATES[0];
}