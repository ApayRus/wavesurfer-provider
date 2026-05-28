import { useRef, useState, useEffect } from 'react'
import { useWavesurfer } from '../hooks/useWavesurfer'
import './TranscriptEditor.css'

export const TranscriptEditor = () => {
	const { regions, regionsPlugin } = useWavesurfer()
	const linesRef = useRef<HTMLDivElement>(null)
	const textRef = useRef<HTMLTextAreaElement>(null)
	const [textLines, setTextLines] = useState<string[]>([])
	const extraLinesRef = useRef<string[]>([])

	const prevRegionIds = useRef<string[]>([])

	// Sync textLines with regions when regions change
	useEffect(() => {
		const sortedRegions = [...regions].sort((a: any, b: any) => a.start - b.start)
		const currentRegionIds = sortedRegions.map((r: any) => r.id)
		
		// Check if regions structure changed (reorder, add, remove)
		const structureChanged = 
			currentRegionIds.length !== prevRegionIds.current.length ||
			currentRegionIds.some((id, i) => id !== prevRegionIds.current[i])

		// If structure changed OR textarea is NOT focused, sync text
		if (structureChanged || document.activeElement !== textRef.current) {
			const regionTexts = sortedRegions.map((r: any) => r.getContent(true)?.textContent || '')
			setTextLines([...regionTexts, ...extraLinesRef.current])
		}

		prevRegionIds.current = currentRegionIds
	}, [regions])

	// Listen to region-created event to auto-populate with extra line text
	useEffect(() => {
		if (!regionsPlugin) return

		const handleRegionCreated = (region: any) => {
			// If there are extra lines, use the first one for the new region
			if (extraLinesRef.current.length > 0) {
				const extraLineText = extraLinesRef.current[0]
				if (extraLineText !== undefined) {
					region.setOptions({ content: extraLineText })
				}
				// Remove the used extra line
				extraLinesRef.current = extraLinesRef.current.slice(1)
				setTextLines(() => {
					const sortedRegions = [...regions, region].sort((a: any, b: any) => a.start - b.start)
					const regionTexts = sortedRegions.map((r: any) => r.getContent(true)?.textContent || '')
					return [...regionTexts, ...extraLinesRef.current]
				})
			}
		}

		regionsPlugin.on('region-created', handleRegionCreated)

		return () => {
			regionsPlugin.un('region-created', handleRegionCreated)
		}
	}, [regionsPlugin, regions])

	const handleScroll = () => {
		if (linesRef.current && textRef.current) {
			linesRef.current.scrollTop = textRef.current.scrollTop
		}
	}

	const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
		const newLines = e.target.value.split('\n')
		setTextLines(newLines)

		if (regionsPlugin) {
			const currentRegions = Object.values(regionsPlugin.getRegions())
			const sortedRegions = currentRegions.sort((a: any, b: any) => a.start - b.start)

			// Update existing regions
			sortedRegions.forEach((region: any, index: number) => {
				const newContent = newLines[index] !== undefined ? newLines[index] : ''
				region.setOptions({ content: newContent })
			})

			// Store extra lines (lines beyond regions count)
			extraLinesRef.current = newLines.slice(sortedRegions.length)
		}
	}

	const sortedRegions = [...regions].sort((a: any, b: any) => a.start - b.start)
	const totalLines = textLines.length

	return (
		<div className='transcript-container'>
			<div className='transcript-lines' ref={linesRef}>
				{Array.from({ length: totalLines }, (_, index) => {
					if (index < sortedRegions.length) {
						const region = sortedRegions[index]
						return (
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
						)
					} else {
						// Empty placeholder for extra lines
						return <div key={`placeholder-${index}`} className='line-placeholder'>{index + 1}</div>
					}
				})}
			</div>
			<textarea
				ref={textRef}
				onScroll={handleScroll}
				className='transcript-text'
				value={textLines.join('\n')}
				onChange={handleTextChange}
				spellCheck={false}
			/>
		</div>
	)
}
