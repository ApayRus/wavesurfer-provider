import { createContext } from 'react';
import type WaveSurfer from 'wavesurfer.js';
import type { Region, RegionParams } from 'wavesurfer.js/dist/plugins/regions';
import type RegionsPlugin from 'wavesurfer.js/dist/plugins/regions';

export type WavesurferMode = 'regions' | 'markers';

export interface WaveSurferMarker {
  id: string;
  time: number;
  label: string;
  color: string;
  drag: boolean;
  contentEditable: boolean;
  region: Region;
}

export interface WaveSurferMarkerParams {
  id?: string;
  time: number;
  label?: string;
  color?: string;
  drag?: boolean;
  contentEditable?: boolean;
}

export interface WavesurferContextValue {
  wavesurfer: WaveSurfer | null;
  regionsPlugin: RegionsPlugin | null;
  mode: WavesurferMode;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  regions: Region[];
  activeRegion: Region | null;
  activeRegionIndex: number;
  markers: WaveSurferMarker[];
  activeMarker: WaveSurferMarker | null;
  activeMarkerIndex: number;
  setRegions: (regions: RegionParams[]) => void;
  setMarkers: (markers: WaveSurferMarkerParams[]) => void;
  addMarker: (marker: WaveSurferMarkerParams) => WaveSurferMarker | null;
  removeMarker: (id: string) => void;
  updateMarker: (id: string, marker: Partial<WaveSurferMarkerParams>) => void;
  setPeaks: (peaks: number[][] | number[], duration?: number) => void;
  playRegion: (region: Region) => void;
  playMarker: (marker: WaveSurferMarker) => void;
  setMediaLink: (url: string) => void;
  play: () => void;
  pause: () => void;
  zoom: (level: number) => void;
}

export const WavesurferContext = createContext<WavesurferContextValue | null>(null);
