import { useEffect, useRef, useState, useCallback } from 'react'
import WaveSurfer from 'wavesurfer.js'
import RegionsPlugin, {
	type RegionParams
} from 'wavesurfer.js/dist/plugins/regions'
import TimelinePlugin from 'wavesurfer.js/dist/plugins/timeline'
import ZoomPlugin from 'wavesurfer.js/dist/plugins/zoom'
import { WavesurferContext } from '../context/WavesurferContext'

export interface WavesurferProviderProps {
	waveformContainerId: string
	timelineContainerId?: string
	zoomContainerId?: string
	mediaContainerId?: string
	mediaUrl: string
	dragSelection?: boolean | Omit<RegionParams, 'start' | 'end'>
	children: React.ReactNode
}

export const WavesurferProvider: React.FC<WavesurferProviderProps> = ({
	waveformContainerId,
	zoomContainerId,
	mediaContainerId,
	mediaUrl,
	dragSelection,
	children
}) => {
	const wavesurferRef = useRef<WaveSurfer | null>(null)
	const regionsPluginRef = useRef<RegionsPlugin | null>(null)
	const [isPlaying, setIsPlaying] = useState(false)
	const [currentTime, setCurrentTime] = useState(0)
	const [duration, setDuration] = useState(0)
	const [regions, setRegionsState] = useState<any[]>([])

	useEffect(() => {
		const waveformContainer = document.getElementById(waveformContainerId)

		if (!waveformContainer) {
			console.error(`Container with id "${waveformContainerId}" not found`)
			return
		}

		// Create plugins
		const regionsPlugin = RegionsPlugin.create()
		const zoomPlugin = ZoomPlugin.create()

		// Initialize WaveSurfer
		const ws = WaveSurfer.create({
			container: waveformContainer,
			waveColor: '#4F4A85',
			progressColor: '#383351',
			url: mediaUrl,
			plugins: [regionsPlugin, zoomPlugin],
			...(mediaContainerId
				? {
						media: document.getElementById(mediaContainerId) as HTMLMediaElement
				  }
				: {})
		})

		// Create timeline plugin using waveform wrapper as container
		// This ensures timeline is properly synchronized with waveform
		const timelinePlugin = TimelinePlugin.create()

		// Register timeline plugin after wavesurfer is created
		ws.registerPlugin(timelinePlugin)

		// Enable drag selection after initialization
		if (dragSelection) {
			const options =
				typeof dragSelection === 'boolean'
					? {
							color: 'rgba(255, 0, 0, 0.3)',
							contentEditable: true,
							content: 'Region'
					  }
					: dragSelection
			regionsPlugin.enableDragSelection(options)
		}

		wavesurferRef.current = ws
		regionsPluginRef.current = regionsPlugin

		// Event listeners
		ws.on('play', () => setIsPlaying(true))
		ws.on('pause', () => setIsPlaying(false))
		ws.on('timeupdate', time => setCurrentTime(time))
		ws.on('ready', () => setDuration(ws.getDuration()))

		// Region event listeners
		regionsPlugin.on('region-created', () => {
			setRegionsState(Object.values(regionsPlugin.getRegions()))
		})

		regionsPlugin.on('region-updated', () => {
			setRegionsState(Object.values(regionsPlugin.getRegions()))
		})

		regionsPlugin.on('region-removed', () => {
			setRegionsState(Object.values(regionsPlugin.getRegions()))
		})

		regionsPlugin.on('region-content-changed', () => {
			setRegionsState(Object.values(regionsPlugin.getRegions()))
		})

		regionsPlugin.on('region-clicked', (region, e) => {
			e.stopPropagation() // Prevent seeking

			// Don't play if clicking on contentEditable element
			const target = e.target as HTMLElement
			if (
				target.contentEditable === 'true' ||
				target.closest('[contenteditable="true"]')
			) {
				return
			}

			region.play(true)
		})

		return () => {
			ws.destroy()
		}
	}, [
		waveformContainerId,
		zoomContainerId,
		mediaContainerId,
		mediaUrl,
		dragSelection
	])

	const setRegions = useCallback((regions: RegionParams[]) => {
		if (!regionsPluginRef.current) return

		// Clear existing regions
		regionsPluginRef.current.clearRegions()

		// Add new regions
		regions.forEach(regionParams => {
			regionsPluginRef.current?.addRegion(regionParams)
		})
	}, [])

	const setPeaks = useCallback((peaks: number[][] | number[]) => {
		if (!wavesurferRef.current) return
		const peaksData = Array.isArray(peaks[0])
			? (peaks as number[][])
			: [peaks as number[]]
		wavesurferRef.current.load(
			wavesurferRef.current.options.url || '',
			peaksData
		)
	}, [])

	const setMediaLink = useCallback((url: string) => {
		if (!wavesurferRef.current) return
		wavesurferRef.current.load(url)
	}, [])

	const play = useCallback(() => {
		wavesurferRef.current?.play()
	}, [])

	const pause = useCallback(() => {
		wavesurferRef.current?.pause()
	}, [])

	const zoom = useCallback((level: number) => {
		wavesurferRef.current?.zoom(level)
	}, [])

	const contextValue = {
		wavesurfer: wavesurferRef.current,
		regionsPlugin: regionsPluginRef.current,
		isPlaying,
		currentTime,
		duration,
		regions,
		setRegions,
		setPeaks,
		setMediaLink,
		play,
		pause,
		zoom
	}

	return (
		<WavesurferContext.Provider value={contextValue}>
			{children}
		</WavesurferContext.Provider>
	)
}
