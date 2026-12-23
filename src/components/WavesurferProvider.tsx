import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import WaveSurfer from 'wavesurfer.js'
import RegionsPlugin, {
	type Region,
	type RegionParams
} from 'wavesurfer.js/dist/plugins/regions.esm.js'
import TimelinePlugin from 'wavesurfer.js/dist/plugins/timeline.esm.js'
import ZoomPlugin from 'wavesurfer.js/dist/plugins/zoom.esm.js'
import { WavesurferContext } from '../context/WavesurferContext.js'
import type {
	WaveSurferMarker,
	WaveSurferMarkerParams,
	WavesurferMode
} from '../context/WavesurferContext.js'

const DEFAULT_MIN_PX_PER_SEC = 100
const DEFAULT_REGION_DELETE_BUTTON_COLOR = '#ffffff'
const DEFAULT_REGION_DELETE_BUTTON_BACKGROUND = '#1d4f91'
const DEFAULT_MARKER_COLOR = '#1d4f91'
const DEFAULT_MARKER_LABEL = 'Marker'
const MARKER_VISUAL_DURATION = 0.001
const MARKER_PLAYBACK_DURATION = 0.05

const sortMarkerParams = <T extends { time: number }>(markers: T[]) =>
	[...markers].sort((a, b) => a.time - b.time)

const joinRegionText = (left: string, right: string) => {
	const normalizedLeft = left.trimEnd()
	const normalizedRight = right.trimStart()

	if (!normalizedLeft) return normalizedRight
	if (!normalizedRight) return normalizedLeft

	return `${normalizedLeft} ${normalizedRight}`
}

export interface RegionDeleteButtonOptions {
	color?: string
	backgroundColor?: string
}

export interface MarkerDefaults {
	color?: string
	label?: string
	drag?: boolean
	contentEditable?: boolean
}

export interface WavesurferProviderProps {
	waveformContainerId: string
	timelineContainerId?: string
	zoomContainerId?: string
	mediaContainerId?: string
	mediaUrl: string
	/** Precomputed waveform data, supplied before initialization to skip media fetching/decoding. */
	initialPeaks?: { peaks: number[][]; duration: number }
	mode?: WavesurferMode
	dragSelection?: boolean | Omit<RegionParams, 'start' | 'end'>
	regionDeleteButton?: boolean | RegionDeleteButtonOptions
	markers?: WaveSurferMarkerParams[]
	onMarkersChange?: (markers: WaveSurferMarker[]) => void
	markerDefaults?: MarkerDefaults
	children: React.ReactNode
}

type RegionContentSplitDetail = {
	regionId: string
	content: string
	insertedText: string
}

type RegionContentInputDetail = {
	regionId: string
	content: string
}

type RegionContentMergeRequestDetail = {
	regionId: string
}

export const WavesurferProvider: React.FC<WavesurferProviderProps> = ({
	waveformContainerId,
	zoomContainerId,
	mediaContainerId,
	mediaUrl,
	initialPeaks,
	mode = 'regions',
	dragSelection,
	regionDeleteButton,
	markers: markerParams,
	onMarkersChange,
	markerDefaults,
	children
}) => {
	const wavesurferRef = useRef<WaveSurfer | null>(null)
	const regionsPluginRef = useRef<RegionsPlugin | null>(null)
	const stopRegionPlaybackCleanupRef = useRef<(() => void) | null>(null)
	const isWaveformHoveredRef = useRef(false)
	const isApplyingMarkersRef = useRef(false)
	const onMarkersChangeRef = useRef(onMarkersChange)
	const [wavesurfer, setWavesurfer] = useState<WaveSurfer | null>(null)
	const [regionsPlugin, setRegionsPlugin] = useState<RegionsPlugin | null>(null)
	const [isPlaying, setIsPlaying] = useState(false)
	const [currentTime, setCurrentTime] = useState(0)
	const [duration, setDuration] = useState(0)
	const [regions, setRegionsState] = useState<Region[]>([])
	const markerDefaultColor = markerDefaults?.color ?? DEFAULT_MARKER_COLOR
	const markerDefaultLabel = markerDefaults?.label ?? DEFAULT_MARKER_LABEL
	const markerDefaultDrag = markerDefaults?.drag ?? true
	const markerDefaultContentEditable = markerDefaults?.contentEditable ?? true

	const getRegionText = useCallback((region: Region) => {
		const content = region.getContent(true)

		if (typeof content === 'string') {
			return content
		}

		return content?.textContent || ''
	}, [])

	const markerFromRegion = useCallback(
		(region: Region): WaveSurferMarker => ({
			id: region.id,
			time: region.start,
			label: getRegionText(region),
			color: region.color,
			drag: region.drag,
			contentEditable: region.contentEditable,
			region
		}),
		[getRegionText]
	)

	const markerToRegionParams = useCallback(
		(marker: WaveSurferMarkerParams): RegionParams => {
			const time = Math.max(0, marker.time)
			const label = marker.label ?? markerDefaultLabel

			return {
				id: marker.id,
				start: time,
				end: time + MARKER_VISUAL_DURATION,
				color: marker.color ?? markerDefaultColor,
				drag: marker.drag ?? markerDefaultDrag,
				resize: false,
				resizeStart: false,
				resizeEnd: false,
				content: label,
				contentEditable:
					marker.contentEditable ?? markerDefaultContentEditable
			}
		},
		[
			markerDefaultColor,
			markerDefaultContentEditable,
			markerDefaultDrag,
			markerDefaultLabel
		]
	)

	useEffect(() => {
		onMarkersChangeRef.current = onMarkersChange
	}, [onMarkersChange])

	useEffect(() => {
		let isDisposed = false
		const contentListeners = new Map<
			string,
			{ element: HTMLElement; cleanup: () => void }
		>()
		const regionButtonListeners = new Map<
			string,
			{ button: HTMLButtonElement; cleanup: () => void }
		>()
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
			minPxPerSec: DEFAULT_MIN_PX_PER_SEC,
			url: mediaUrl,
			...(initialPeaks ? { peaks: initialPeaks.peaks, duration: initialPeaks.duration } : {}),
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
		if (mode === 'regions' && dragSelection) {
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
		queueMicrotask(() => {
			if (isDisposed) return

			setWavesurfer(ws)
			setRegionsPlugin(regionsPlugin)
		})

		const syncRegions = () => {
			const nextRegions = [...regionsPlugin.getRegions()]
			setRegionsState(nextRegions)

			if (mode === 'markers' && !isApplyingMarkersRef.current) {
				onMarkersChangeRef.current?.(
					nextRegions
						.map(markerFromRegion)
						.sort((a, b) => a.time - b.time)
				)
			}
		}

		const getDeleteButtonOptions = () => {
			if (!regionDeleteButton) return null

			if (typeof regionDeleteButton === 'boolean') {
				return {
					color: DEFAULT_REGION_DELETE_BUTTON_COLOR,
					backgroundColor: DEFAULT_REGION_DELETE_BUTTON_BACKGROUND
				}
			}

			return {
				color:
					regionDeleteButton.color ?? DEFAULT_REGION_DELETE_BUTTON_COLOR,
				backgroundColor:
					regionDeleteButton.backgroundColor ??
					DEFAULT_REGION_DELETE_BUTTON_BACKGROUND
			}
		}

		const dispatchWindowEvent = <TDetail,>(eventName: string, detail: TDetail) => {
			window.dispatchEvent(new CustomEvent<TDetail>(eventName, { detail }))
		}

		const stopRegionPlaybackWatcher = () => {
			if (stopRegionPlaybackCleanupRef.current) {
				stopRegionPlaybackCleanupRef.current()
				stopRegionPlaybackCleanupRef.current = null
			}
		}

		const playRegionDirectly = (region: Region) => {
			const media = ws.getMediaElement()
			if (!media) return

			stopRegionPlaybackWatcher()

			const start = Math.max(0, region.start || 0)
			const fallbackEnd = start + 0.05
			const end = Math.max(start, region.end || fallbackEnd)
			const stopAt = end > start ? end : fallbackEnd

			const handleTimeUpdate = () => {
				if (media.currentTime >= stopAt) {
					media.pause()
					stopRegionPlaybackWatcher()
				}
			}

			media.currentTime = start
			stopRegionPlaybackCleanupRef.current = () => {
				media.removeEventListener('timeupdate', handleTimeUpdate)
			}
			media.addEventListener('timeupdate', handleTimeUpdate)
			ws.play()
		}

		const isEditableTarget = (target: EventTarget | null) => {
			if (!(target instanceof HTMLElement)) return false

			if (
				target.isContentEditable ||
				target.closest('[contenteditable]') ||
				target.closest('[data-wavesurfer-region-content]')
			) {
				return true
			}

			const tagName = target.tagName
			return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT'
		}

		const isSelectionInsideEditable = () => {
			const selection = window.getSelection?.()
			const anchorNode = selection?.anchorNode

			if (!anchorNode) return false

			const anchorElement =
				anchorNode instanceof HTMLElement
					? anchorNode
					: anchorNode.parentElement

			if (!anchorElement) return false

			return (
				anchorElement.isContentEditable ||
				!!anchorElement.closest('[contenteditable]') ||
				!!anchorElement.closest('[data-wavesurfer-region-content]')
			)
		}

		const normalizeRegionContentSplit = (
			region: Region,
			contentElement: HTMLElement
		) => {
			const rawText = contentElement.innerText || contentElement.textContent || ''
			const normalizedText = rawText.replace(/\r\n/g, '\n').replace(/\u00a0/g, ' ')

			if (!normalizedText.includes('\n')) {
				return false
			}

			const [firstLine = '', ...restLines] = normalizedText.split('\n')
			const insertedText = restLines.join('\n')

			contentElement.textContent = firstLine
			region.setOptions({ content: firstLine })

			if (insertedText.length > 0) {
				dispatchWindowEvent<RegionContentSplitDetail>(
					'wavesurfer-region-content-split',
					{
						regionId: region.id,
						content: firstLine,
						insertedText
					}
				)
			}

			return true
		}

		const handleMouseEnter = () => {
			isWaveformHoveredRef.current = true
		}

		const handleMouseLeave = () => {
			isWaveformHoveredRef.current = false
		}

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.code !== 'Space' && event.key !== ' ') {
				return
			}

			if (!isWaveformHoveredRef.current) {
				return
			}

			if (
				isEditableTarget(event.target) ||
				isEditableTarget(document.activeElement) ||
				isSelectionInsideEditable()
			) {
				return
			}

			event.preventDefault()

			if (ws.isPlaying()) {
				ws.pause()
				return
			}

			ws.play()
		}

		waveformContainer.addEventListener('mouseenter', handleMouseEnter)
		waveformContainer.addEventListener('mouseleave', handleMouseLeave)
		window.addEventListener('keydown', handleKeyDown)

		const styleMarkerRegion = (region: Region) => {
			const regionElement = region.element
			if (!regionElement) return

			regionElement.dataset.wavesurferMarker = 'true'
			Object.assign(regionElement.style, {
				width: '2px',
				minWidth: '2px',
				overflow: 'visible',
				background: region.color || markerDefaultColor,
				borderLeft: `2px solid ${region.color || markerDefaultColor}`,
				borderRadius: '0',
				zIndex: '4'
			})
		}

		const attachRegionContentListener = (region: Region) => {
			const contentElement = region.content
			if (!contentElement) return

			if (mode === 'markers') {
				Object.assign(contentElement.style, {
					position: 'absolute',
					top: '0',
					left: '6px',
					bottom: 'auto',
					display: 'block',
					width: 'max-content',
					maxWidth: '180px',
					boxSizing: 'border-box',
					padding: '2px 6px',
					marginTop: '0',
					overflow: 'hidden',
					whiteSpace: 'nowrap',
					textOverflow: 'ellipsis',
					lineHeight: '1.2',
					borderRadius: '3px',
					background: 'rgba(0, 0, 0, 0.65)',
					border: '1px solid rgba(255, 255, 255, 0.25)',
					color: '#fff',
					fontSize: '12px'
				})
			} else {
				Object.assign(contentElement.style, {
					position: 'absolute',
					top: '0',
					left: '0',
					right: '0',
					bottom: 'auto',
					display: 'block',
					width: '100%',
					maxWidth: '100%',
					boxSizing: 'border-box',
					padding: '2px 4px',
					marginTop: '0',
					overflow: 'hidden',
					whiteSpace: 'nowrap',
					textOverflow: 'ellipsis',
					lineHeight: '1.2',
					borderRadius: '0',
					background: 'transparent',
					border: 'none'
				})
			}
			contentElement.dataset.wavesurferRegionContent = 'true'

			const existingListener = contentListeners.get(region.id)
			if (existingListener?.element === contentElement) return

			existingListener?.cleanup()

			const handleInput = () => {
				if (mode === 'markers') {
					syncRegions()
					return
				}

				if (normalizeRegionContentSplit(region, contentElement)) {
					console.log('[wavesurfer-provider] split region content', {
						regionId: region.id,
						content: contentElement.innerText || contentElement.textContent || ''
					})
					syncRegions()
					return
				}

				console.log('[wavesurfer-provider] region content input', {
					regionId: region.id,
					content: contentElement.innerText || contentElement.textContent || ''
				})
				dispatchWindowEvent<RegionContentInputDetail>(
					'wavesurfer-region-content-input',
					{
						regionId: region.id,
						content: contentElement.innerText || contentElement.textContent || ''
					}
				)
				syncRegions()
			}

			const handleContentKeyDown = (event: KeyboardEvent) => {
				if (event.code === 'Space' || event.key === ' ') {
					event.stopPropagation()
					return
				}

				if (mode === 'markers') {
					if (event.key === 'Enter') {
						event.preventDefault()
						contentElement.blur()
					}
					return
				}

				const isForwardDeleteKey =
					event.key === 'Delete' || event.code === 'Delete'
				if (isForwardDeleteKey) {
					const beforeDeleteContent =
						contentElement.innerText || contentElement.textContent || ''
					console.log('[wavesurfer-provider] region content keydown', {
						regionId: region.id,
						key: event.key,
						code: event.code,
						content: beforeDeleteContent
					})

					if (!event.altKey && !event.ctrlKey && !event.metaKey) {
						requestAnimationFrame(() => {
							const afterDeleteContent =
								contentElement.innerText || contentElement.textContent || ''

							console.log('[wavesurfer-provider] region content delete result', {
								regionId: region.id,
								beforeDeleteContent,
								afterDeleteContent
							})

							if (afterDeleteContent === beforeDeleteContent) {
								console.log('[wavesurfer-provider] dispatch merge request', {
									regionId: region.id
								})
								dispatchWindowEvent<RegionContentMergeRequestDetail>(
									'wavesurfer-region-content-merge-request',
									{
										regionId: region.id
									}
								)
							}
						})
					}
				}
			}

			contentElement.addEventListener('input', handleInput)
			contentElement.addEventListener('keydown', handleContentKeyDown)
			contentListeners.set(region.id, {
				element: contentElement,
				cleanup: () => {
					contentElement.removeEventListener('input', handleInput)
					contentElement.removeEventListener('keydown', handleContentKeyDown)
				}
			})
		}

		const detachRegionDeleteButton = (regionId: string) => {
			const existingButton = regionButtonListeners.get(regionId)
			if (!existingButton) return

			existingButton.cleanup()
			regionButtonListeners.delete(regionId)
		}

		const deleteRegionWithPreviousMerge = (regionId: string) => {
			const sortedRegions = [...regionsPlugin.getRegions()].sort(
				(a, b) => a.start - b.start
			)
			const regionIndex = sortedRegions.findIndex(region => region.id === regionId)

			if (regionIndex <= 0) return

			const previousRegion = sortedRegions[regionIndex - 1]
			const targetRegion = sortedRegions[regionIndex]

			if (!previousRegion || !targetRegion) return

			previousRegion.setOptions({
				content: joinRegionText(
					getRegionText(previousRegion),
					getRegionText(targetRegion)
				)
			})
			targetRegion.remove()
			attachRegionContentListener(previousRegion)
			refreshRegionDeleteButtons()
			syncRegions()
		}

		const refreshRegionDeleteButtons = () => {
			if (mode === 'markers') {
				regionButtonListeners.forEach(({ cleanup }) => cleanup())
				regionButtonListeners.clear()
				return
			}

			const deleteButtonOptions = getDeleteButtonOptions()
			const sortedRegions = [...regionsPlugin.getRegions()].sort(
				(a, b) => a.start - b.start
			)

			if (!deleteButtonOptions) {
				regionButtonListeners.forEach(({ cleanup }) => cleanup())
				regionButtonListeners.clear()
				return
			}

			sortedRegions.forEach((region, index) => {
				const regionElement = region.element
				if (!regionElement) return

				if (index === 0) {
					detachRegionDeleteButton(region.id)
					return
				}

				const existingButton = regionButtonListeners.get(region.id)
				if (existingButton) {
					Object.assign(existingButton.button.style, {
						color: deleteButtonOptions.color,
						background: deleteButtonOptions.backgroundColor
					})
					return
				}

				const deleteButton = document.createElement('button')
				deleteButton.type = 'button'
				deleteButton.textContent = '×'
				deleteButton.setAttribute('aria-label', 'Delete region')
				deleteButton.dataset.wavesurferRegionDeleteButton = 'true'
				Object.assign(deleteButton.style, {
					position: 'absolute',
					right: '4px',
					bottom: '4px',
					width: '14px',
					height: '14px',
					padding: '0',
					margin: '0',
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'center',
					border: 'none',
					borderRadius: '999px',
					fontSize: '12px',
					lineHeight: '1',
					fontWeight: '700',
					cursor: 'pointer',
					color: deleteButtonOptions.color,
					background: deleteButtonOptions.backgroundColor,
					boxShadow: '0 1px 2px rgba(0, 0, 0, 0.25)',
					zIndex: '3'
				})

				const handleDeleteClick = (event: MouseEvent) => {
					event.preventDefault()
					event.stopPropagation()
					deleteRegionWithPreviousMerge(region.id)
				}

				deleteButton.addEventListener('click', handleDeleteClick)
				regionElement.appendChild(deleteButton)
				regionButtonListeners.set(region.id, {
					button: deleteButton,
					cleanup: () => {
						deleteButton.removeEventListener('click', handleDeleteClick)
						deleteButton.remove()
					}
				})
			})

			const activeRegionIds = new Set(sortedRegions.map(region => region.id))
			regionButtonListeners.forEach((_, regionId) => {
				if (!activeRegionIds.has(regionId)) {
					detachRegionDeleteButton(regionId)
				}
			})
		}

		const detachRegionContentListener = (region: Region) => {
			const existingListener = contentListeners.get(region.id)
			if (!existingListener) return

			existingListener.cleanup()
			contentListeners.delete(region.id)
		}

		// Event listeners
		ws.on('play', () => setIsPlaying(true))
		ws.on('pause', () => setIsPlaying(false))
		ws.on('timeupdate', time => setCurrentTime(time))
		ws.on('ready', () => setDuration(ws.getDuration()))

		// Region event listeners
		regionsPlugin.on('region-created', region => {
			if (mode === 'markers') {
				styleMarkerRegion(region)
			}
			attachRegionContentListener(region)
			refreshRegionDeleteButtons()
			syncRegions()
		})

		regionsPlugin.on('region-updated', region => {
			if (mode === 'markers') {
				const markerEnd = region.start + MARKER_VISUAL_DURATION
				if (Math.abs(region.end - markerEnd) > 0.000001) {
					region.setOptions({ end: markerEnd })
				}
				styleMarkerRegion(region)
			}
			attachRegionContentListener(region)
			refreshRegionDeleteButtons()
			syncRegions()
		})

		regionsPlugin.on('region-removed', region => {
			detachRegionContentListener(region)
			detachRegionDeleteButton(region.id)
			refreshRegionDeleteButtons()
			syncRegions()
		})

		regionsPlugin.on('region-content-changed', region => {
			if (mode === 'markers') {
				styleMarkerRegion(region)
			}
			attachRegionContentListener(region)
			refreshRegionDeleteButtons()
			syncRegions()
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

			playRegionDirectly(region)
		})

		return () => {
			isDisposed = true
			stopRegionPlaybackWatcher()
			contentListeners.forEach(({ cleanup }) => cleanup())
			contentListeners.clear()
			regionButtonListeners.forEach(({ cleanup }) => cleanup())
			regionButtonListeners.clear()
			waveformContainer.removeEventListener('mouseenter', handleMouseEnter)
			waveformContainer.removeEventListener('mouseleave', handleMouseLeave)
			window.removeEventListener('keydown', handleKeyDown)
			isWaveformHoveredRef.current = false
			wavesurferRef.current = null
			regionsPluginRef.current = null
			ws.destroy()
		}
	}, [
		waveformContainerId,
		zoomContainerId,
		mediaContainerId,
		mediaUrl,
		initialPeaks,
		mode,
		dragSelection,
		regionDeleteButton,
		markerDefaultColor,
		getRegionText,
		markerFromRegion,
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

	const setMarkers = useCallback(
		(markers: WaveSurferMarkerParams[]) => {
			if (!regionsPluginRef.current) return

			isApplyingMarkersRef.current = true

			try {
				regionsPluginRef.current.clearRegions()

				markers
					.slice()
					.sort((a, b) => a.time - b.time)
					.forEach(marker => {
						regionsPluginRef.current?.addRegion(markerToRegionParams(marker))
					})
			} finally {
				isApplyingMarkersRef.current = false
			}
		},
		[markerToRegionParams]
	)

	const addMarker = useCallback(
		(marker: WaveSurferMarkerParams) => {
			if (!regionsPluginRef.current) return null

			const region = regionsPluginRef.current.addRegion(
				markerToRegionParams(marker)
			)
			return markerFromRegion(region)
		},
		[markerFromRegion, markerToRegionParams]
	)

	const removeMarker = useCallback((id: string) => {
		const region = regionsPluginRef.current
			?.getRegions()
			.find(region => region.id === id)

		region?.remove()
	}, [])

	const updateMarker = useCallback(
		(id: string, marker: Partial<WaveSurferMarkerParams>) => {
			const region = regionsPluginRef.current
				?.getRegions()
				.find(region => region.id === id)

			if (!region) return

			const nextTime = marker.time ?? region.start
			const options: Partial<
				Pick<
					RegionParams,
					| 'color'
					| 'start'
					| 'end'
					| 'drag'
					| 'content'
					| 'id'
					| 'resize'
					| 'resizeStart'
					| 'resizeEnd'
				>
			> = {
				start: nextTime,
				end: nextTime + MARKER_VISUAL_DURATION,
				resize: false,
				resizeStart: false,
				resizeEnd: false
			}

			if (marker.id !== undefined) options.id = marker.id
			if (marker.color !== undefined) options.color = marker.color
			if (marker.drag !== undefined) options.drag = marker.drag
			if (marker.label !== undefined) options.content = marker.label

			region.setOptions(options)
		},
		[]
	)

	useEffect(() => {
		if (mode !== 'markers' || !markerParams) return
		const currentMarkers =
			regionsPluginRef.current?.getRegions().map(markerFromRegion) ?? []
		const nextMarkers = sortMarkerParams(markerParams)
		const currentSortedMarkers = sortMarkerParams(currentMarkers)
		const hasSameMarkers =
			nextMarkers.length === currentSortedMarkers.length &&
			nextMarkers.every((marker, index) => {
				const currentMarker = currentSortedMarkers[index]

				return (
					currentMarker &&
					(marker.id === undefined || marker.id === currentMarker.id) &&
					Math.abs(marker.time - currentMarker.time) < 0.000001 &&
					(marker.label ?? markerDefaultLabel) === currentMarker.label &&
					(marker.color ?? markerDefaultColor) === currentMarker.color &&
					(marker.drag ?? markerDefaultDrag) === currentMarker.drag &&
					(marker.contentEditable ?? markerDefaultContentEditable) ===
						currentMarker.contentEditable
				)
			})

		if (hasSameMarkers) return

		setMarkers(markerParams)
	}, [
		markerDefaultColor,
		markerDefaultContentEditable,
		markerDefaultDrag,
		markerDefaultLabel,
		markerFromRegion,
		markerParams,
		mode,
		setMarkers
	])

	const setPeaks = useCallback((peaks: number[][] | number[], duration?: number) => {
		if (!wavesurferRef.current) return
		const peaksData = Array.isArray(peaks[0])
			? (peaks as number[][])
			: [peaks as number[]]
		wavesurferRef.current.load(
			wavesurferRef.current.options.url || '',
			peaksData,
			duration
		)
	}, [])

	const playRegion = useCallback((region: Region) => {
		const ws = wavesurferRef.current
		if (!ws) return

		const media = ws.getMediaElement()
		if (!media) return

		if (stopRegionPlaybackCleanupRef.current) {
			stopRegionPlaybackCleanupRef.current()
			stopRegionPlaybackCleanupRef.current = null
		}

		const start = Math.max(0, region.start || 0)
		const fallbackEnd = start + 0.05
		const end = Math.max(start, region.end || fallbackEnd)
		const stopAt = end > start ? end : fallbackEnd

		const handleTimeUpdate = () => {
			if (media.currentTime >= stopAt) {
				media.pause()
				if (stopRegionPlaybackCleanupRef.current) {
					stopRegionPlaybackCleanupRef.current()
					stopRegionPlaybackCleanupRef.current = null
				}
			}
		}

		media.currentTime = start
		stopRegionPlaybackCleanupRef.current = () => {
			media.removeEventListener('timeupdate', handleTimeUpdate)
		}
		media.addEventListener('timeupdate', handleTimeUpdate)
		ws.play()
	}, [])

	const playMarker = useCallback(
		(marker: WaveSurferMarker) => {
			playRegion(marker.region)
		},
		[playRegion]
	)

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

	const sortedRegions = useMemo(
		() => [...regions].sort((a, b) => a.start - b.start),
		[regions]
	)

	const activeRegionIndex = useMemo(
		() =>
			sortedRegions.findIndex(
				region =>
					currentTime >= region.start &&
					currentTime <=
						(region.end === region.start ? region.start + 0.05 : region.end)
			),
		[currentTime, sortedRegions]
	)

	const activeRegion =
		activeRegionIndex >= 0 ? sortedRegions[activeRegionIndex] ?? null : null

	const markers = useMemo(
		() => sortedRegions.map(markerFromRegion),
		[markerFromRegion, sortedRegions]
	)

	const activeMarkerIndex = useMemo(
		() =>
			markers.findIndex(
				marker =>
					currentTime >= marker.time &&
					currentTime <= marker.time + MARKER_PLAYBACK_DURATION
			),
		[currentTime, markers]
	)

	const activeMarker =
		activeMarkerIndex >= 0 ? markers[activeMarkerIndex] ?? null : null

	const contextValue = {
		wavesurfer,
		regionsPlugin,
		mode,
		isPlaying,
		currentTime,
		duration,
		regions,
		activeRegion,
		activeRegionIndex,
		markers,
		activeMarker,
		activeMarkerIndex,
		setRegions,
		setMarkers,
		addMarker,
		removeMarker,
		updateMarker,
		setPeaks,
		playRegion,
		playMarker,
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
