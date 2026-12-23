import { useContext } from 'react';
import { WavesurferContext } from '../context/WavesurferContext.js';

export const useWavesurfer = () => {
  const context = useContext(WavesurferContext);
  if (!context) {
    throw new Error('useWavesurfer must be used within WavesurferProvider');
  }
  return context;
};
