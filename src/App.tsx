import { useState, useRef } from 'react'
import { WavesurferProvider } from './components/WavesurferProvider'
import { useWavesurfer } from './hooks/useWavesurfer'
import './App.css'

// Demo controls component
const WavesurferControls = () => {
	const {
		isPlaying,
		currentTime,
		duration,
		regions,
		play,
		pause,
		setMediaLink
	} = useWavesurfer()
	const [newMediaUrl, setNewMediaUrl] = useState('')
	const linesRef = useRef<HTMLDivElement>(null)
	const textRef = useRef<HTMLTextAreaElement>(null)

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

	const handleScroll = () => {
		if (linesRef.current && textRef.current) {
			linesRef.current.scrollTop = textRef.current.scrollTop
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
				<div className='transcript-container'>
					<div className='transcript-lines' ref={linesRef}>
						{[...regions]
							.sort((a: any, b: any) => a.start - b.start)
							.map((region: any, index: number) => (
								<button
									key={region.id || index}
									className='line-button'
									onClick={() => region.play(true)}
									title={`Play region ${index + 1} (${region.start.toFixed(
										1
									)}s - ${region.end.toFixed(1)}s)`}
								>
									{index + 1}
								</button>
							))}
					</div>
					<textarea
						ref={textRef}
						onScroll={handleScroll}
						className='transcript-text'
						value={[...regions]
							.sort((a: any, b: any) => a.start - b.start)
							.map((r: any) => r.getContent(true)?.textContent || '')
							.join('\n')}
						onChange={e => {
							const newLines = e.target.value.split('\n')
							const sortedRegions = [...regions].sort(
								(a: any, b: any) => a.start - b.start
							)

							sortedRegions.forEach((region: any, index: number) => {
								if (index < newLines.length) {
									const newContent = newLines[index]
									if (region.getContent() !== newContent) {
										region.setOptions({ content: newContent })
									}
								}
							})
						}}
						spellCheck={false}
					/>
				</div>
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
