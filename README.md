# wavesurfer-provider

React-обертка над `wavesurfer.js` для встраивания waveform-плеера в приложение с доступом через `Context`, поддержкой регионов и простым редактором транскрипта.

Проект содержит:
- библиотечный API для использования в других React-приложениях;
- демо-приложение на `Vite`, показывающее работу с видео, waveform и текстом регионов.

## Возможности

- `WavesurferProvider` создает и управляет экземпляром `WaveSurfer`
- поддержка `Regions`, `Timeline` и `Zoom` plugins
- доступ к состоянию и методам через `useWavesurfer()`
- управление воспроизведением, текущим временем и длительностью
- программная загрузка другого media URL
- установка регионов из кода
- `TranscriptEditor` для редактирования текста, привязанного к регионам

## Установка

```bash
npm install
```

## Использование В Другом Проекте

### Локально

Если проект лежит рядом в файловой системе, можно подключить библиотеку как локальную зависимость:

```bash
npm install ../wavesurfer-provider
```

Или через `package.json`:

```json
{
  "dependencies": {
    "wavesurfer-provider": "file:../wavesurfer-provider"
  }
}
```

Важно:
- при `npm install` в библиотеке автоматически запускается `prepare`, который собирает `dist`
- после изменений в библиотеке достаточно выполнить `npm run build:lib`
- если проект-потребитель не подхватил обновления автоматически, перезапусти dev server

### В Next.js

Для `Next.js` компонент, который использует `WavesurferProvider`, `TranscriptEditor` или `useWavesurfer()`, должен быть клиентским:

```tsx
'use client'

import {
  WavesurferProvider,
  TranscriptEditor,
  useWavesurfer,
} from 'wavesurfer-provider'
```

Отдельный импорт CSS для `TranscriptEditor` сейчас не требуется: базовые стили встроены в компонент.

### Через GitHub

Подключение через GitHub возможно уже сейчас, если репозиторий доступен:

```bash
npm install github:your-name/wavesurfer-provider
```

Или:

```bash
npm install git+https://github.com/your-name/wavesurfer-provider.git
```

Это работает потому, что при установке выполняется `prepare`, который собирает библиотеку перед использованием.

### Через npm Registry

Через npm пакет тоже можно подключать, но только после публикации:

```bash
npm publish
```

После публикации установка будет обычной:

```bash
npm install wavesurfer-provider
```

Сейчас пакет подготовлен к этому технически:
- есть `main`, `types`, `exports`
- в публикацию входят `dist` и `styles.css`
- `react` и `react-dom` вынесены в `peerDependencies`

Но фактически из npm его можно поставить только после первой публикации под свободным именем пакета.

## Запуск демо

```bash
npm run dev
```

После запуска открой адрес Vite, обычно `http://localhost:5173`.

Демо использует локальный файл [public/10.mp4](/home/apayrus/Projects/wavesurfer-provider/public/10.mp4).

## Сборка

Сборка демо-приложения:

```bash
npm run build
```

Сборка библиотечных типов:

```bash
npm run build:lib
```

Проверка линтером:

```bash
npm run lint
```

## Экспортируемый API

Из [src/index.ts](/home/apayrus/Projects/wavesurfer-provider/src/index.ts) экспортируются:

```ts
export { WavesurferProvider }
export { useWavesurfer }
export { WavesurferContext }
export type { WavesurferContextValue }
export type { WavesurferProviderProps }
export type { WavesurferMode, WaveSurferMarker, WaveSurferMarkerParams }
export { TranscriptEditor }
```

## Пример использования

```tsx
'use client'

import { WavesurferProvider, useWavesurfer, TranscriptEditor } from 'wavesurfer-provider'

const Controls = () => {
  const { isPlaying, play, pause, currentTime, duration } = useWavesurfer()

  return (
    <div>
      <button onClick={isPlaying ? pause : play}>
        {isPlaying ? 'Pause' : 'Play'}
      </button>
      <span>
        {currentTime.toFixed(2)} / {duration.toFixed(2)}
      </span>
    </div>
  )
}

export function Demo() {
  return (
    <WavesurferProvider
      waveformContainerId="waveform"
      mediaContainerId="video-player"
      mediaUrl="/10.mp4"
      dragSelection={true}
    >
      <video id="video-player" controls />
      <div id="waveform" />
      <Controls />
      <TranscriptEditor />
    </WavesurferProvider>
  )
}
```

## `WavesurferProvider` props

- `waveformContainerId: string` - id DOM-элемента для waveform
- `timelineContainerId?: string` - зарезервирован в API, но в текущем коде отдельно не используется
- `zoomContainerId?: string` - зарезервирован в API, но в текущем коде отдельно не используется
- `mediaContainerId?: string` - id существующего `audio` или `video` элемента
- `mediaUrl: string` - URL медиафайла
- `mode?: 'regions' | 'markers'` - режим работы провайдера. По умолчанию `'regions'`
- `dragSelection?: boolean | Omit<RegionParams, 'start' | 'end'>` - включает создание регионов мышью
- `regionDeleteButton?: boolean | { color?: string; backgroundColor?: string }` - показывает кнопку удаления региона в правом нижнем углу
- `markers?: WaveSurferMarkerParams[]` - точки маркеров для режима `'markers'`
- `onMarkersChange?: (markers: WaveSurferMarker[]) => void` - вызывается при создании, перетаскивании, удалении или переименовании маркеров
- `markerDefaults?: { color?: string; label?: string; drag?: boolean; contentEditable?: boolean }` - значения по умолчанию для новых маркеров
- `children: React.ReactNode`

По умолчанию waveform инициализируется с масштабом `100 px/s` через `minPxPerSec`.

### Поведение При Редактировании Region Content

- текст `textarea` и `content` регионов синхронизированы в обе стороны
- при нажатии `Enter` во время редактирования текста региона текущая строка разбивается:
  первая часть остается в текущем регионе, а остаток вставляется следующей строкой в общую текстовую модель
- при нажатии `Delete` в конце текста региона следующая строка подтягивается в конец текущей строки, а все строки ниже сдвигаются на одну вверх
- если включен `regionDeleteButton`, удаление региона работает по той же логике:
  текст удаляемого региона не теряется, а присоединяется к предыдущему региону

### Режим Маркеров

`mode="markers"` предназначен для сценариев, где на waveform нужны только точки, а не текстовые интервалы. Например, для технического разбиения длинного фильма на последовательные части.

В этом режиме все сущности `RegionsPlugin` трактуются как маркеры:

- каждый маркер хранится как точка `time`
- подпись маркера редактируется прямо на waveform
- маркер можно перетаскивать по времени
- `TranscriptEditor` в этом режиме не нужен
- `dragSelection` и `regionDeleteButton` не применяются

Пример:

```tsx
import { useState } from 'react'
import {
  WavesurferProvider,
  useWavesurfer,
  type WaveSurferMarkerParams
} from 'wavesurfer-provider'

const ChapterControls = () => {
  const { currentTime, addMarker, markers } = useWavesurfer()

  return (
    <div>
      <button
        onClick={() =>
          addMarker({
            time: currentTime,
            label: `Part ${markers.length + 1}`
          })
        }
      >
        Add split point
      </button>
    </div>
  )
}

export function ChapterWaveform({ videoUrl }: { videoUrl: string }) {
  const [markers, setMarkers] = useState<WaveSurferMarkerParams[]>([])

  return (
    <WavesurferProvider
      mode="markers"
      waveformContainerId="chapter-waveform"
      mediaContainerId="chapter-video"
      mediaUrl={videoUrl}
      markers={markers}
      onMarkersChange={nextMarkers =>
        setMarkers(
          nextMarkers.map(marker => ({
            id: marker.id,
            time: marker.time,
            label: marker.label
          }))
        )
      }
      markerDefaults={{
        color: '#1d4f91',
        label: 'Part'
      }}
    >
      <video id="chapter-video" controls />
      <div id="chapter-waveform" />
      <ChapterControls />
    </WavesurferProvider>
  )
}
```

Для полного разбиения фильма храните маркеры как точки начала частей. Сегменты вычисляйте из границ `0`, всех маркеров и `duration`:

```ts
function markersToChapters(
  markers: WaveSurferMarkerParams[],
  duration: number
) {
  const starts = markers
    .map((marker, index) => ({
      id: marker.id ?? String(index + 1),
      start: marker.time,
      title: marker.label || `Part ${index + 1}`
    }))
    .sort((a, b) => a.start - b.start)

  return starts.map((chapter, index) => ({
    id: chapter.id,
    title: chapter.title,
    start: chapter.start,
    end: starts[index + 1]?.start ?? duration
  }))
}
```

Рекомендуемая модель для технического разделения:

- первый маркер имеет `time: 0` и означает начало первой части
- последний сегмент всегда заканчивается в `duration`
- `end` части не редактируется вручную, а вычисляется из следующего маркера
- перед сохранением сортируйте маркеры и округляйте `time`, например до `0.01`
- при объединении локальных субтитров части прибавляйте к каждому cue смещение `chapter.start`

## Что возвращает `useWavesurfer()`

- `wavesurfer` - экземпляр `WaveSurfer` или `null`
- `regionsPlugin` - экземпляр `RegionsPlugin` или `null`
- `isPlaying`
- `currentTime`
- `duration`
- `regions`
- `markers`
- `setRegions(regions)`
- `setMarkers(markers)`
- `addMarker(marker)`
- `removeMarker(id)`
- `updateMarker(id, marker)`
- `setPeaks(peaks)`
- `setMediaLink(url)`
- `play()`
- `pause()`
- `zoom(level)`

## Структура проекта

- [src/components/WavesurferProvider.tsx](/home/apayrus/Projects/wavesurfer-provider/src/components/WavesurferProvider.tsx) - провайдер и инициализация `wavesurfer.js`
- [src/hooks/useWavesurfer.ts](/home/apayrus/Projects/wavesurfer-provider/src/hooks/useWavesurfer.ts) - хук доступа к контексту
- [src/context/WavesurferContext.ts](/home/apayrus/Projects/wavesurfer-provider/src/context/WavesurferContext.ts) - типы и контекст
- [src/components/TranscriptEditor.tsx](/home/apayrus/Projects/wavesurfer-provider/src/components/TranscriptEditor.tsx) - редактор текста регионов
- [src/App.tsx](/home/apayrus/Projects/wavesurfer-provider/src/App.tsx) - демо-приложение

## Ограничения текущей версии

- `timelineContainerId` и `zoomContainerId` присутствуют в props, но сейчас не подключены к отдельным DOM-контейнерам
- библиотека собирается через `tsc`, а demo отдельно через `Vite`
- README описывает текущее состояние кода, а не будущий API
