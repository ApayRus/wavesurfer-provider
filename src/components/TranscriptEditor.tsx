import { useRef, useState, useEffect, type CSSProperties } from 'react'
import type { Region } from 'wavesurfer.js/dist/plugins/regions.esm.js'
import { useWavesurfer } from '../hooks/useWavesurfer.js'

type RegionContentSplitDetail = {
	regionId: string
	content: string
	insertedText: string
}

type RegionContentMergeRequestDetail = {
	regionId: string
}

type RegionDeleteRequestDetail = {
	regionId: string
}

const transcriptContainerStyle: CSSProperties = {
	display: 'flex',
	gap: 0,
	fontFamily: "'Courier New', monospace",
	marginTop: '1rem',
	border: '1px solid #444',
	borderRadius: '4px',
	overflow: 'hidden',
	background: '#1e1e1e'
}

const transcriptLinesStyle: CSSProperties = {
	display: 'flex',
	flexDirection: 'column',
	background: '#2a2a2a',
	borderRight: '1px solid #444',
	paddingTop: '4px',
	height: '300px',
	overflow: 'hidden'
}

const lineButtonStyle: CSSProperties = {
	height: '32px',
	lineHeight: '32px',
	padding: '0 10px',
	border: 'none',
	background: 'transparent',
	cursor: 'pointer',
	textAlign: 'right',
	fontSize: '14px',
	color: '#888',
	borderRadius: 0,
	width: '60px',
	fontFamily: 'inherit',
	margin: 0
}

const linePlaceholderStyle: CSSProperties = {
	height: '32px',
	lineHeight: '32px',
	padding: '0 10px',
	textAlign: 'right',
	fontSize: '14px',
	color: '#555',
	width: '60px',
	fontFamily: 'inherit',
	margin: 0
}

const transcriptTextStyle: CSSProperties = {
	flex: 1,
	lineHeight: '32px',
	backgroundColor: '#1e1e1e',
	backgroundImage:
		'repeating-linear-gradient(to bottom, transparent 0px, transparent 31px, #333 31px, #333 32px)',
	backgroundAttachment: 'local',
	border: 'none',
	padding: '4px 10px',
	fontSize: '14px',
	fontFamily: "'Courier New', monospace",
	color: '#ddd',
	resize: 'none',
	whiteSpace: 'pre',
	overflowY: 'scroll',
	height: '300px',
	outline: 'none',
	margin: 0,
	display: 'block'
}

const sortRegions = (regions: Region[]) =>
	[...regions].sort((a, b) => a.start - b.start)

const getRegionText = (region: Region) => {
	const content = region.getContent(true)

	if (typeof content === 'string') {
		return content
	}

	return content?.textContent || ''
}

export const TranscriptEditor = () => {
	const { regions, regionsPlugin } = useWavesurfer()
	const linesRef = useRef<HTMLDivElement>(null)
	const textRef = useRef<HTMLTextAreaElement>(null)
	const [textLines, setTextLines] = useState<string[]>([])
	const extraLinesRef = useRef<string[]>([])

	const prevRegionIds = useRef<string[]>([])

	const getSortedRegionsSnapshot = () =>
		sortRegions(regionsPlugin?.getRegions() ?? regions)

	const applyLinesToRegions = (lines: string[], targetRegions: Region[]) => {
		targetRegions.forEach((region, index) => {
			const nextContent = lines[index] ?? ''
			const contentElement = region.content

			if (contentElement instanceof HTMLElement) {
				contentElement.textContent = nextContent
			}

			region.setOptions({ content: nextContent })
		})

		extraLinesRef.current = lines.slice(targetRegions.length)
		setTextLines(lines)
	}

	// Sync textLines with regions when regions change
	useEffect(() => {
		const sortedRegions = sortRegions(regions)
		const currentRegionIds = sortedRegions.map(region => region.id)

		// Check if regions structure changed (reorder, add, remove)
		const structureChanged =
			currentRegionIds.length !== prevRegionIds.current.length ||
			currentRegionIds.some((id, i) => id !== prevRegionIds.current[i])

		// If structure changed OR textarea is NOT focused, sync text
		if (structureChanged || document.activeElement !== textRef.current) {
			const regionTexts = sortedRegions.map(getRegionText)
			setTextLines([...regionTexts, ...extraLinesRef.current])
		}

		prevRegionIds.current = currentRegionIds
	}, [regions])

	// Listen to region-created event to auto-populate with extra line text
	useEffect(() => {
		if (!regionsPlugin) return

		const handleRegionCreated = (region: Region) => {
			// If there are extra lines, use the first one for the new region
			if (extraLinesRef.current.length > 0) {
				const extraLineText = extraLinesRef.current[0]
				if (extraLineText !== undefined) {
					region.setOptions({ content: extraLineText })
				}
				// Remove the used extra line
				extraLinesRef.current = extraLinesRef.current.slice(1)
				setTextLines(() => {
					const sortedRegions = sortRegions([...regions, region])
					const regionTexts = sortedRegions.map(getRegionText)
					return [...regionTexts, ...extraLinesRef.current]
				})
			}
		}

		regionsPlugin.on('region-created', handleRegionCreated)

		return () => {
			regionsPlugin.un('region-created', handleRegionCreated)
		}
	}, [regionsPlugin, regions])

	useEffect(() => {
		const handleRegionContentSplit = (event: Event) => {
			const customEvent = event as CustomEvent<RegionContentSplitDetail>
			const { regionId, content, insertedText } = customEvent.detail
			const sortedRegions = getSortedRegionsSnapshot()
			const regionIndex = sortedRegions.findIndex(region => region.id === regionId)

			if (regionIndex < 0) return

			const insertedLines = insertedText.split('\n')
			const lines = [
				...sortedRegions.map(getRegionText),
				...extraLinesRef.current
			]

			lines[regionIndex] = content
			lines.splice(regionIndex + 1, 0, ...insertedLines)

			applyLinesToRegions(lines, sortedRegions)
		}

		const handleRegionContentMergeRequest = (event: Event) => {
			const customEvent = event as CustomEvent<RegionContentMergeRequestDetail>
			const { regionId } = customEvent.detail
			const sortedRegions = getSortedRegionsSnapshot()
			const regionIndex = sortedRegions.findIndex(region => region.id === regionId)

			if (regionIndex < 0) return

			const lines = [
				...sortedRegions.map(getRegionText),
				...extraLinesRef.current
			]

			if (regionIndex + 1 >= lines.length) {
				return
			}

			lines[regionIndex] = `${lines[regionIndex] ?? ''}${lines[regionIndex + 1] ?? ''}`
			lines.splice(regionIndex + 1, 1)

			applyLinesToRegions(lines, sortedRegions)
		}

		const handleRegionDeleteRequest = (event: Event) => {
			const customEvent = event as CustomEvent<RegionDeleteRequestDetail>
			const { regionId } = customEvent.detail
			const sortedRegions = getSortedRegionsSnapshot()
			const regionIndex = sortedRegions.findIndex(region => region.id === regionId)

			if (regionIndex <= 0) return

			const targetRegion = sortedRegions[regionIndex]
			if (!targetRegion) return

			const remainingRegions = sortedRegions.filter(region => region.id !== regionId)
			const lines = [
				...sortedRegions.map(getRegionText),
				...extraLinesRef.current
			]

			lines[regionIndex - 1] = `${lines[regionIndex - 1] ?? ''}${lines[regionIndex] ?? ''}`
			lines.splice(regionIndex, 1)

			applyLinesToRegions(lines, remainingRegions)
			targetRegion.remove()
		}

		window.addEventListener(
			'wavesurfer-region-content-split',
			handleRegionContentSplit as EventListener
		)
		window.addEventListener(
			'wavesurfer-region-content-merge-request',
			handleRegionContentMergeRequest as EventListener
		)
		window.addEventListener(
			'wavesurfer-region-delete-request',
			handleRegionDeleteRequest as EventListener
		)

		return () => {
			window.removeEventListener(
				'wavesurfer-region-content-split',
				handleRegionContentSplit as EventListener
			)
			window.removeEventListener(
				'wavesurfer-region-content-merge-request',
				handleRegionContentMergeRequest as EventListener
			)
			window.removeEventListener(
				'wavesurfer-region-delete-request',
				handleRegionDeleteRequest as EventListener
			)
		}
	}, [regions, regionsPlugin])

	const handleScroll = () => {
		if (linesRef.current && textRef.current) {
			linesRef.current.scrollTop = textRef.current.scrollTop
		}
	}

	const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
		const newLines = e.target.value.split('\n')
		setTextLines(newLines)

		if (regionsPlugin) {
			const sortedRegions = sortRegions(regionsPlugin.getRegions())
			applyLinesToRegions(newLines, sortedRegions)
		}
	}

	const sortedRegions = sortRegions(regions)
	const totalLines = textLines.length

	return (
		<div style={transcriptContainerStyle}>
			<div style={transcriptLinesStyle} ref={linesRef}>
				{Array.from({ length: totalLines }, (_, index) => {
					if (index < sortedRegions.length) {
						const region = sortedRegions[index]
						return (
							<button
								key={region.id || index}
								style={lineButtonStyle}
								onClick={() => region.play(true)}
								title={`Play region ${index + 1} (${region.start.toFixed(
									1
								)}s - ${region.end.toFixed(1)}s)`}
							>
								{index + 1}
							</button>
						)
					} else {
						// Empty placeholder for extra lines
						return (
							<div key={`placeholder-${index}`} style={linePlaceholderStyle}>
								{index + 1}
							</div>
						)
					}
				})}
			</div>
			<textarea
				ref={textRef}
				onScroll={handleScroll}
				style={transcriptTextStyle}
				value={textLines.join('\n')}
				onChange={handleTextChange}
				spellCheck={false}
			/>
		</div>
	)
}
