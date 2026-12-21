import path from 'node:path'
import {
  VERSION,
  type ExtensionAPI,
  type ExtensionContext,
} from '@earendil-works/pi-coding-agent'
import { truncateToWidth, visibleWidth, wrapTextWithAnsi } from '@earendil-works/pi-tui'
import { getSetting } from '../npm/node_modules/@juanibiapina/pi-extension-settings/src/settings/storage.ts'
import { type SettingDefinition } from '../npm/node_modules/@juanibiapina/pi-extension-settings/src/settings/types.ts'

const RESET = '\x1b[0m'
const BOLD = '\x1b[1m'

type Rgb = [number, number, number]
type GradientName = 'pink-purple' | 'yellow-orange' | 'blue'
type GradientSetting = GradientName | 'random'
type ArtName = 'Rebel' | 'Larry 3D' | 'Big Money-ne' | 'Impossible' | 'Terrace'
type ArtSetting = ArtName | 'random'
type TemperatureUnit = 'fahrenheit' | 'celsius'
type WeatherCondition =
  | 'sunny'
  | 'clear-night'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'thunderstorm'
  | 'snow'

const GRADIENT_NAMES: GradientName[] = ['pink-purple', 'yellow-orange', 'blue']

const GRADIENTS: Record<GradientName, Rgb[]> = {
  'pink-purple': [
    [255, 74, 188],
    [255, 118, 205],
    [218, 70, 239],
    [168, 85, 247],
    [210, 166, 255],
    [168, 85, 247],
    [218, 70, 239],
    [255, 118, 205],
  ],
  'yellow-orange': [
    [170, 217, 76],
    [230, 180, 80],
    [255, 180, 84],
    [255, 143, 64],
    [242, 150, 104],
    [255, 180, 84],
    [230, 180, 80],
  ],
  blue: [
    [147, 213, 255],
    [89, 194, 255],
    [57, 186, 230],
    [95, 135, 255],
    [43, 86, 191],
    [57, 186, 230],
    [89, 194, 255],
  ],
}

const ART_NAMES: ArtName[] = [
  'Rebel',
  'Larry 3D',
  'Big Money-ne',
  'Impossible',
  'Terrace',
]

const WEATHER_ICONS: Record<WeatherCondition, string> = {
  sunny: '󰖙',
  'clear-night': '󰖔',
  'partly-cloudy': '󰖕',
  cloudy: '󰖐',
  fog: '󰖑',
  drizzle: '󰖗',
  rain: '󰖖',
  thunderstorm: '󰙾',
  snow: '󰖘',
}

const WEATHER_TIMEOUT_MS = 5_000
const WEATHER_RETRY_AFTER_MS = 60_000
const WEATHER_LOADING_TEXT = '░░░░░░░'
const MAX_SUBTITLE_LINES = 2
const SUBTITLE_ELLIPSIS = '…'

const ASCII_ART: Record<ArtName, string[]> = {
  Rebel: [
    '            ███ ',
    '           ▒▒▒  ',
    ' ████████  ████ ',
    '▒▒███▒▒███▒▒███ ',
    ' ▒███ ▒███ ▒███ ',
    ' ▒███ ▒███ ▒███ ',
    ' ▒███████  █████',
    ' ▒███▒▒▒  ▒▒▒▒▒ ',
    ' ▒███           ',
    ' █████          ',
    '▒▒▒▒▒           ',
  ],
  'Larry 3D': [
    '              ',
    '        __    ',
    ' _____ /\\_\\   ',
    "/\\ '__`\\/\\ \\  ",
    '\\ \\ \\L\\ \\ \\ \\ ',
    ' \\ \\ ,__/\\ \\_\\',
    '  \\ \\ \\/  \\/_/',
    '   \\ \\_\\      ',
    '    \\/_/      ',
  ],
  'Big Money-ne': [
    '           /$$',
    '          |__/',
    '  /$$$$$$  /$$',
    ' /$$__  $$| $$',
    '| $$  \\ $$| $$',
    '| $$  | $$| $$',
    '| $$$$$$$/| $$',
    '| $$____/ |__/',
    '| $$          ',
    '| $$          ',
    '|__/          ',
  ],
  Impossible: [
    '         _        _     ',
    '        /\\ \\     /\\ \\   ',
    '       /  \\ \\    \\ \\ \\  ',
    '      / /\\ \\ \\   /\\ \\_\\ ',
    '     / / /\\ \\_\\ / /\\/_/ ',
    '    / / /_/ / // / /    ',
    '   / / /__\\/ // / /     ',
    '  / / /_____// / /      ',
    ' / / /   ___/ / /__     ',
    '/ / /   /\\__\\/_/___\\    ',
    '\\/_/    \\/_________/    ',
    '                        ',
  ],
  Terrace: [
    '           ░██',
    '              ',
    '░████████  ░██',
    '░██    ░██ ░██',
    '░██    ░██ ░██',
    '░███   ░██ ░██',
    '░██░█████  ░██',
    '░██           ',
    '░██           ',
  ],
}

function mix(a: number, b: number, t: number) {
  return Math.round(a + (b - a) * t)
}

function sampleGradient(position: number, palette: Rgb[]) {
  const wrapped = ((position % 1) + 1) % 1
  const scaled = wrapped * palette.length
  const index = Math.floor(scaled)
  const nextIndex = (index + 1) % palette.length
  const t = scaled - index
  const a = palette[index]
  const b = palette[nextIndex]
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)] satisfies Rgb
}

function fg([r, g, b]: Rgb, text: string) {
  return `\x1b[38;2;${r};${g};${b}m${text}${RESET}`
}

function gradientText(text: string, phase: number, palette: Rgb[]) {
  const chars = [...text]
  const span = Math.max(chars.length - 1, 1)
  return chars
    .map((char, index) => {
      if (char === ' ') return char
      return fg(sampleGradient(index / span + phase, palette), char)
    })
    .join('')
}

function fitToWidth(text: string, width: number, ellipsis = '') {
  if (width <= 0) return ''
  return truncateToWidth(text, width, ellipsis)
}

function center(text: string, width: number) {
  const fitted = fitToWidth(text, width)
  return `${' '.repeat(Math.max(0, Math.floor((width - visibleWidth(fitted)) / 2)))}${fitted}`
}

function wrapSubtitle(text: string, width: number) {
  if (!text || width <= 0) return text ? [''] : []

  const lines = wrapTextWithAnsi(text, width)
  if (lines.length <= MAX_SUBTITLE_LINES) return lines

  const lastLineIndex = MAX_SUBTITLE_LINES - 1
  const textWidth = Math.max(0, width - visibleWidth(SUBTITLE_ELLIPSIS))
  const finalLine = textWidth > 0 ? fitToWidth(lines[lastLineIndex]!, textWidth) : ''

  return [...lines.slice(0, lastLineIndex), `${finalLine}${SUBTITLE_ELLIPSIS}`]
}

function projectName() {
  return path.basename(process.cwd()) || 'session'
}

function isEnabled() {
  return getSetting('welcome', 'enabled', 'on') === 'on'
}

function getGradientSetting() {
  return getSetting('welcome', 'gradient', 'pink-purple') ?? 'pink-purple'
}

function isWeatherEnabled() {
  return getSetting('welcome', 'weather', 'on') === 'on'
}

function isPiVersionEnabled() {
  return getSetting('welcome', 'piVersion', 'on') === 'on'
}

function isModelEnabled() {
  return getSetting('welcome', 'model', 'on') === 'on'
}

function isCwdEnabled() {
  return getSetting('welcome', 'cwd', 'on') === 'on'
}

function getTemperatureUnit() {
  const unit = getSetting('welcome', 'temperatureUnit', 'fahrenheit')
  return unit === 'celsius' ? 'celsius' : 'fahrenheit'
}

function randomGradientName() {
  return GRADIENT_NAMES[Math.floor(Math.random() * GRADIENT_NAMES.length)]!
}

function randomArtName() {
  return ART_NAMES[Math.floor(Math.random() * ART_NAMES.length)]!
}

let sessionRandomGradientName = randomGradientName()
let sessionRandomArtName = randomArtName()

function getPalette() {
  const gradientSetting = getGradientSetting()
  if (gradientSetting === 'random') {
    return GRADIENTS[sessionRandomGradientName]
  }
  if (gradientSetting in GRADIENTS) {
    return GRADIENTS[gradientSetting as GradientName]
  }
  return GRADIENTS['pink-purple']
}

function getArtSetting() {
  return getSetting('welcome', 'art', 'Rebel') ?? 'Rebel'
}

function getAsciiArt() {
  const artSetting = getArtSetting()
  if (artSetting === 'random') {
    return ASCII_ART[sessionRandomArtName]
  }
  if (artSetting in ASCII_ART) {
    return ASCII_ART[artSetting as ArtName]
  }
  return ASCII_ART.Rebel
}

function conditionForWeatherCode(code: number, isDay: boolean): WeatherCondition {
  if (code === 0) return isDay ? 'sunny' : 'clear-night'
  if (code === 1 || code === 2) return 'partly-cloudy'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if ([51, 53, 55, 56, 57].includes(code)) return 'drizzle'
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'rain'
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow'
  if ([95, 96, 99].includes(code)) return 'thunderstorm'
  return 'cloudy'
}

function unitSuffix(unit: TemperatureUnit) {
  return unit === 'celsius' ? '°C' : '°F'
}

async function fetchJson<T>(url: string, timeoutMs = WEATHER_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`Request failed: ${response.status}`)
    return (await response.json()) as T
  } finally {
    clearTimeout(timeout)
  }
}

type WeatherData = {
  temperatureCelsius: number
  weatherCode: number
  isDay: boolean
}

async function fetchWeatherData(): Promise<WeatherData> {
  const location = await fetchJson<{ latitude?: number; longitude?: number }>(
    'https://ipapi.co/json/'
  )
  if (typeof location.latitude !== 'number' || typeof location.longitude !== 'number') {
    throw new Error('Unable to determine location')
  }

  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'temperature_2m,weather_code,is_day',
    temperature_unit: 'celsius',
  })
  const weather = await fetchJson<{
    current?: { temperature_2m?: number; weather_code?: number; is_day?: number }
  }>(`https://api.open-meteo.com/v1/forecast?${params}`)

  const temperature = weather.current?.temperature_2m
  const weatherCode = weather.current?.weather_code
  const isDay = weather.current?.is_day
  if (
    typeof temperature !== 'number' ||
    typeof weatherCode !== 'number' ||
    typeof isDay !== 'number'
  ) {
    throw new Error('Unable to determine weather')
  }

  return {
    temperatureCelsius: temperature,
    weatherCode,
    isDay: isDay === 1,
  }
}

function formatWeatherText(data: WeatherData, unit: TemperatureUnit) {
  const condition = conditionForWeatherCode(data.weatherCode, data.isDay)
  const temperature =
    unit === 'celsius'
      ? data.temperatureCelsius
      : (data.temperatureCelsius * 9) / 5 + 32
  return `${WEATHER_ICONS[condition]} ${Math.round(temperature)}${unitSuffix(unit)}`
}

function renderHeader(width: number, phase: number, subtitleText: string) {
  const palette = getPalette()
  const asciiArt = getAsciiArt()
  const artLines = asciiArt.map((line, row) =>
    gradientText(center(line, width), phase + row * 0.045, palette)
  )
  const subtitleLines = wrapSubtitle(subtitleText, width).map(
    (line, row) =>
      `${BOLD}${gradientText(center(line, width), phase + 0.18 + row * 0.045, palette)}${RESET}`
  )

  return [
    '',
    ...artLines,
    '',
    ...(subtitleLines.length > 0 ? subtitleLines : ['']),
    '',
  ].map((line) => fitToWidth(line, width))
}

export default function (pi: ExtensionAPI) {
  let requestRender: (() => void) | undefined
  let currentModelId = 'no model selected'
  let weatherData: WeatherData | undefined
  let weatherFetchIsInFlight = false
  let weatherIsUnavailable = false
  let lastWeatherFetchAttempt = 0

  function ensureWeatherLoaded() {
    if (!isWeatherEnabled() || weatherData || weatherFetchIsInFlight) return
    const now = Date.now()
    if (
      lastWeatherFetchAttempt &&
      now - lastWeatherFetchAttempt < WEATHER_RETRY_AFTER_MS
    ) {
      return
    }

    weatherFetchIsInFlight = true
    weatherIsUnavailable = false
    lastWeatherFetchAttempt = now
    void fetchWeatherData()
      .then((data) => {
        weatherData = data
        weatherIsUnavailable = false
      })
      .catch(() => {
        weatherData = undefined
        weatherIsUnavailable = true
      })
      .finally(() => {
        weatherFetchIsInFlight = false
        requestRender?.()
      })
  }

  function weatherSubtitleText() {
    if (!isWeatherEnabled()) return undefined
    ensureWeatherLoaded()
    if (weatherData) return formatWeatherText(weatherData, getTemperatureUnit())
    if (weatherFetchIsInFlight) return WEATHER_LOADING_TEXT
    if (weatherIsUnavailable) return undefined
    return undefined
  }

  function piVersionSubtitleText() {
    if (!isPiVersionEnabled()) return undefined
    return `v${VERSION}`
  }

  function modelSubtitleText() {
    if (!isModelEnabled()) return undefined
    return currentModelId
  }

  function cwdSubtitleText() {
    if (!isCwdEnabled()) return undefined
    return projectName()
  }

  function subtitleText() {
    return [
      piVersionSubtitleText(),
      modelSubtitleText(),
      cwdSubtitleText(),
      weatherSubtitleText(),
    ]
      .filter(Boolean)
      .join(' · ')
  }

  function registerSettings() {
    pi.events.emit('pi-extension-settings:register', {
      name: 'welcome',
      settings: [
        {
          id: 'enabled',
          label: 'Enabled',
          description: "Show welcome header instead of pi's default header",
          defaultValue: 'on',
          values: ['on', 'off'],
        },
        {
          id: 'gradient',
          label: 'Color gradient',
          description: 'Choose the color gradient for the welcome header',
          defaultValue: 'pink-purple',
          values: [
            'pink-purple',
            'yellow-orange',
            'blue',
            'random',
          ] satisfies GradientSetting[],
        },
        {
          id: 'piVersion',
          label: 'Pi version',
          description: 'Show the pi version in the welcome header',
          defaultValue: 'on',
          values: ['on', 'off'],
        },
        {
          id: 'model',
          label: 'Model',
          description: 'Show the selected model in the welcome header',
          defaultValue: 'on',
          values: ['on', 'off'],
        },
        {
          id: 'cwd',
          label: 'Current directory',
          description: 'Show the current directory/project name in the welcome header',
          defaultValue: 'on',
          values: ['on', 'off'],
        },
        {
          id: 'weather',
          label: 'Weather',
          description: 'Show the weather widget',
          defaultValue: 'on',
          values: ['on', 'off'],
        },
        {
          id: 'temperatureUnit',
          label: 'Temperature unit',
          description: 'Choose the temperature unit for the weather widget',
          defaultValue: 'fahrenheit',
          values: ['fahrenheit', 'celsius'] satisfies TemperatureUnit[],
        },
        {
          id: 'art',
          label: 'ASCII art',
          description: 'Choose the ASCII art for the welcome header',
          defaultValue: 'Rebel',
          values: [
            'Rebel',
            'Larry 3D',
            'Big Money-ne',
            'Impossible',
            'Terrace',
            'random',
          ] satisfies ArtSetting[],
        },
      ] satisfies SettingDefinition[],
    })
  }

  registerSettings()

  function installHeader(ctx: ExtensionContext) {
    ctx.ui.setHeader((tui) => {
      requestRender = () => tui.requestRender()
      return {
        render(width: number) {
          return renderHeader(width, 0, subtitleText())
        },
        invalidate() {
          tui.requestRender()
        },
      }
    })
  }

  function applyHeaderSetting(ctx: ExtensionContext) {
    if (!ctx.hasUI) return

    if (isEnabled()) {
      installHeader(ctx)
      requestRender?.()
    } else {
      ctx.ui.setHeader(undefined)
      requestRender = undefined
    }
  }

  pi.on('session_start', (_event, ctx) => {
    registerSettings()
    sessionRandomGradientName = randomGradientName()
    sessionRandomArtName = randomArtName()
    currentModelId = ctx.model?.id ?? 'no model selected'
    weatherData = undefined
    weatherFetchIsInFlight = false
    weatherIsUnavailable = false
    lastWeatherFetchAttempt = 0
    if (!ctx.hasUI) return

    applyHeaderSetting(ctx)

    if (isEnabled() && isWeatherEnabled()) {
      ensureWeatherLoaded()
    }
  })

  pi.on('model_select', (event) => {
    currentModelId = event.model.id
    if (isEnabled()) requestRender?.()
  })

  pi.on('session_shutdown', (_event, ctx) => {
    if (ctx.hasUI) ctx.ui.setHeader(undefined)
    requestRender = undefined
  })
}
