import { createContext } from 'react';
import type WaveSurfer from 'wavesurfer.js';
import type { RegionParams } from 'wavesurfer.js/dist/plugins/regions';
import type RegionsPlugin from 'wavesurfer.js/dist/plugins/regions';

export interface WavesurferContextValue {
  wavesurfer: WaveSurfer | null;
  regionsPlugin: RegionsPlugin | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  regions: any[];
  setRegions: (regions: RegionParams[]) => void;
  setPeaks: (peaks: number[][] | number[]) => void;
  setMediaLink: (url: string) => void;
  play: () => void;
  pause: () => void;
  zoom: (level: number) => void;
}

export const WavesurferContext = createContext<WavesurferContextValue | null>(null);
