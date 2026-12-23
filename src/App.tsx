import { useState } from 'react'
import { WavesurferProvider } from './components/WavesurferProvider'
import { useWavesurfer } from './hooks/useWavesurfer'
import { TranscriptEditor } from './components/TranscriptEditor'
import './App.css'

// Demo controls component
const WavesurferControls = () => {
	const {
		isPlaying,
		currentTime,
		duration,
		play,
		pause,
		setMediaLink
	} = useWavesurfer()
	const [newMediaUrl, setNewMediaUrl] = useState('')

	const handleChangeMedia = () => {
		if (newMediaUrl.trim()) {
			setMediaLink(newMediaUrl)
		}
	}

	const togglePlayPause = () => {
		if (isPlaying) {
			pause()
		} else {
			play()
		}
	}


	return (
		<div className='controls'>
			<div className='control-section'>
				<div className='playback-controls'>
					<div onClick={togglePlayPause} className='play-pause-btn'>
						{isPlaying ? '⏸️' : '▶️'}
					</div>
					<div className='time-display'>
						{currentTime.toFixed(2)}s / {duration.toFixed(2)}s
					</div>
				</div>
			</div>

			<div className='control-section'>
				<h3>Media URL</h3>
				<div className='input-group'>
					<input
						type='text'
						value={newMediaUrl}
						onChange={e => setNewMediaUrl(e.target.value)}
						placeholder='Enter new media URL'
						style={{ flex: 1 }}
					/>
					<button onClick={handleChangeMedia}>Load Media</button>
				</div>
			</div>

			<div className='control-section'>
				<h3>Transcript</h3>
				<TranscriptEditor />
			</div>
		</div>
	)
}

function App() {
	return (
		<div className='app'>
			<h1>Wavesurfer.js React Provider Demo</h1>

			<WavesurferProvider
				waveformContainerId='waveform'
				mediaContainerId='video-player'
				mediaUrl='/10.mp4'
				dragSelection={true}
				regionDeleteButton={true}
			>
				<div className='video-section'>
					<video
						id='video-player'
						controls
						style={{ width: '100%', maxWidth: '800px' }}
					/>
				</div>

				<div className='wavesurfer-container'>
					<div id='waveform' className='waveform'></div>
				</div>

				<WavesurferControls />
			</WavesurferProvider>
		</div>
	)
}

export default App
