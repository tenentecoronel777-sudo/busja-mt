import * as L from 'leaflet'
import { memo, useEffect, useMemo, useRef } from 'react'
import {
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
  ZoomControl,
  useMap
} from 'react-leaflet'
import { directionColor, lineColor } from '../lib/colors'
import type { RouteResult, Stop, Vehicle } from '../lib/types'

const CENTER: [number, number] = [-15.601, -56.0974]
const LIGHT_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
const DARK_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
const ATTRIBUTION =
  'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'

function RouteFocus({
  route,
  focusDirectionIndex,
  isDesktop,
  bottomInset
}: {
  route: RouteResult | null
  focusDirectionIndex: number | null
  isDesktop: boolean
  bottomInset: number
}) {
  const map = useMap()

  useEffect(() => {
    if (!route) return
    const directions =
      focusDirectionIndex !== null && route.directions[focusDirectionIndex]
        ? [route.directions[focusDirectionIndex]]
        : route.directions
    const points = directions.flatMap((direction) => direction.path)
    if (points.length < 2) return

    const bounds = L.latLngBounds(points.map(([lat, lng]) => L.latLng(lat, lng)))
    map.fitBounds(bounds, {
      paddingTopLeft: [28, 60],
      paddingBottomRight: [28, isDesktop ? 40 : map.getSize().y * bottomInset + 24],
      maxZoom: 15
    })
  }, [route, focusDirectionIndex, isDesktop, bottomInset, map])

  return null
}

function StopFocus({ stop, bottomInset }: { stop: Stop | null; bottomInset: number }) {
  const map = useMap()

  useEffect(() => {
    if (!stop || !Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) return
    const point = L.latLng(stop.lat as number, stop.lng as number)
    map.flyToBounds(L.latLngBounds([point, point]), {
      paddingTopLeft: [20, 70],
      paddingBottomRight: [20, map.getSize().y * bottomInset + 40],
      maxZoom: 16,
      duration: 0.6
    })
  }, [stop, bottomInset, map])

  return null
}

function UserFocus({
  position,
  bottomInset
}: {
  position: { lat: number; lng: number } | null
  bottomInset: number
}) {
  const map = useMap()

  useEffect(() => {
    if (!position) return
    const point = L.latLng(position.lat, position.lng)
    map.flyToBounds(L.latLngBounds([point, point]), {
      paddingTopLeft: [20, 70],
      paddingBottomRight: [20, map.getSize().y * bottomInset + 40],
      maxZoom: 15,
      duration: 0.7
    })
  }, [position, bottomInset, map])

  return null
}

const RouteLayer = memo(function RouteLayer({
  route,
  lite
}: {
  route: RouteResult | null
  lite: boolean
}) {
  if (!route) return null
  return (
    <>
      {route.directions.map((direction, index) => (
        <Polyline
          key={direction.id}
          positions={direction.path}
          pathOptions={{
            color: directionColor(route.line.numero, index),
            weight: lite ? 4 : 5,
            opacity: 0.95,
            lineCap: 'round',
            lineJoin: 'round'
          }}
        />
      ))}
    </>
  )
})

const RouteStopsLayer = memo(function RouteStopsLayer({
  route,
  lite,
  onSelectStop
}: {
  route: RouteResult | null
  lite: boolean
  onSelectStop: (stop: Stop) => void
}) {
  const routeStops = useMemo(() => {
    const unique = new Map<string, { id: string; nome: string; lat: number; lng: number }>()
    for (const direction of route?.directions ?? []) {
      for (const stop of direction.stops) unique.set(stop.id, stop)
    }
    return [...unique.values()]
  }, [route])

  const color = route ? lineColor(route.line.numero) : '#03a2ef'

  return (
    <>
      {routeStops.map((stop) => (
        <CircleMarker
          key={`route-stop-${stop.id}`}
          center={[stop.lat, stop.lng]}
          radius={4}
          pathOptions={{
            color: '#ffffff',
            weight: 1.5,
            fillColor: color,
            fillOpacity: 1
          }}
          eventHandlers={{
            click: () =>
              onSelectStop({
                id: stop.id,
                nome: stop.nome,
                endereco: null,
                lat: stop.lat,
                lng: stop.lng,
                cidade: null
              })
          }}
        >
          {!lite && (
            <Tooltip direction="top" offset={[0, -6]} opacity={1}>
              {stop.nome}
            </Tooltip>
          )}
        </CircleMarker>
      ))}
    </>
  )
})

const StopsLayer = memo(function StopsLayer({
  stops,
  lite,
  onSelectStop
}: {
  stops: Stop[]
  lite: boolean
  onSelectStop: (stop: Stop) => void
}) {
  return (
    <>
      {stops.map((stop) =>
        Number.isFinite(stop.lat) && Number.isFinite(stop.lng) ? (
          <CircleMarker
            key={`stop-${stop.id}`}
            center={[stop.lat as number, stop.lng as number]}
            radius={5}
            pathOptions={{
              color: '#ffffff',
              weight: 2,
              fillColor: '#03a2ef',
              fillOpacity: 1
            }}
            eventHandlers={{ click: () => onSelectStop(stop) }}
          >
            {!lite && (
              <Tooltip direction="top" offset={[0, -6]} opacity={1}>
                {stop.nome}
                {Number.isFinite(stop.distancia) ? ` · ${stop.distancia} m` : ''}
              </Tooltip>
            )}
          </CircleMarker>
        ) : null
      )}
    </>
  )
})

interface BusState {
  lat: number
  lng: number
  fromLat: number
  fromLng: number
  targetLat: number
  targetLng: number
  startedAt: number
  angle: number
  fromAngle: number
  targetAngle: number
  color: string
  label: string
  highlighted: boolean
  selected: boolean
  moving: boolean
  trail: Array<{ lat: number; lng: number }>
}

function roundRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + r, y)
  context.arcTo(x + width, y, x + width, y + height, r)
  context.arcTo(x + width, y + height, x, y + height, r)
  context.arcTo(x, y + height, x, y, r)
  context.arcTo(x, y, x + width, y, r)
  context.closePath()
}

function drawBus(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: string,
  halo: string,
  highlighted: boolean,
  selected: boolean,
  label: string,
  scale: number,
  time: number
) {
  const width = 10 * scale
  const height = 19 * scale
  const radius = 3 * scale

  context.save()
  context.translate(x, y)

  if (selected) {
    const pulse = (Math.sin(time / 320) + 1) / 2
    context.beginPath()
    context.arc(0, 0, width * (0.95 + pulse * 0.55), 0, Math.PI * 2)
    context.fillStyle = `${color}22`
    context.fill()
    context.strokeStyle = `${color}88`
    context.lineWidth = Math.max(1, 1.6 * scale)
    context.stroke()
  }

  context.rotate((angle * Math.PI) / 180)

  // Sombra leve, deslocada para dar volume.
  context.fillStyle = 'rgba(15,23,42,0.22)'
  roundRect(context, -width / 2 + 0.7, -height / 2 + 1.1, width, height, radius)
  context.fill()

  // Contorno claro para o ônibus não sumir no mapa.
  context.fillStyle = halo
  roundRect(context, -width / 2 - 1.1, -height / 2 - 1.1, width + 2.2, height + 2.2, radius + 1)
  context.fill()

  context.fillStyle = color
  roundRect(context, -width / 2, -height / 2, width, height, radius)
  context.fill()

  // Rodas.
  context.fillStyle = 'rgba(15,23,42,0.75)'
  roundRect(context, -width / 2 - 0.6, -height / 2 + 2.5, 1.6, height * 0.2, 0.8)
  context.fill()
  roundRect(context, width / 2 - 1, -height / 2 + 2.5, 1.6, height * 0.2, 0.8)
  context.fill()
  roundRect(context, -width / 2 - 0.6, height / 2 - 2.5 - height * 0.2, 1.6, height * 0.2, 0.8)
  context.fill()
  roundRect(context, width / 2 - 1, height / 2 - 2.5 - height * 0.2, 1.6, height * 0.2, 0.8)
  context.fill()

  // Para-brisa (frente vem primeiro, no eixo negativo).
  context.fillStyle = 'rgba(226,244,255,0.95)'
  roundRect(context, -width / 2 + 1.5, -height / 2 + 1.6, width - 3, height * 0.14, 1.2)
  context.fill()

  // Janelas laterais, duas fileiras.
  context.fillStyle = 'rgba(255,255,255,0.62)'
  const windowHeight = height * 0.13
  roundRect(context, -width / 2 + 1.7, -height * 0.16, width - 3.4, windowHeight, 0.9)
  context.fill()
  roundRect(context, -width / 2 + 1.7, height * 0.05, width - 3.4, windowHeight, 0.9)
  context.fill()

  // Faixa central e faróis.
  context.strokeStyle = 'rgba(255,255,255,0.35)'
  context.lineWidth = Math.max(0.6, 0.7 * scale)
  context.beginPath()
  context.moveTo(0, -height / 2 + 1.4)
  context.lineTo(0, height / 2 - 1.4)
  context.stroke()

  context.fillStyle = 'rgba(255,238,160,0.95)'
  context.beginPath()
  context.arc(-width / 2 + 1.7, -height / 2 + 2.6, 0.9 * scale, 0, Math.PI * 2)
  context.arc(width / 2 - 1.7, -height / 2 + 2.6, 0.9 * scale, 0, Math.PI * 2)
  context.fill()

  if (highlighted) {
    context.strokeStyle = '#ffffff'
    context.lineWidth = 1.4 * scale
    roundRect(context, -width / 2 - 0.4, -height / 2 - 0.4, width + 0.8, height + 0.8, radius + 0.4)
    context.stroke()
  }

  context.restore()

  if ((selected || highlighted) && label) {
    const fontSize = Math.round(10 * scale)
    context.font = `800 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`
    const textWidth = context.measureText(label).width
    const boxWidth = textWidth + 9
    const boxHeight = fontSize + 5
    const boxY = y + height / 2 + 4
    context.fillStyle = color
    roundRect(context, x - boxWidth / 2, boxY, boxWidth, boxHeight, 5)
    context.fill()
    context.fillStyle = '#ffffff'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(label, x, boxY + boxHeight / 2 + 0.5)
  }
}

function drawTrail(
  context: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  color: string,
  scale: number
) {
  if (points.length < 2) return
  context.save()
  context.strokeStyle = color
  context.lineCap = 'round'
  context.lineJoin = 'round'
  for (let index = 1; index < points.length; index += 1) {
    const alpha = (index / points.length) * 0.34
    context.globalAlpha = alpha
    context.lineWidth = Math.max(1, (1 + index * 0.22) * scale)
    context.beginPath()
    context.moveTo(points[index - 1].x, points[index - 1].y)
    context.lineTo(points[index].x, points[index].y)
    context.stroke()
  }
  context.restore()
}

const BusCanvas = memo(function BusCanvas({
  vehicles,
  selectedLineId,
  selectedLineNumero,
  selectedVehicleId,
  lite,
  dark,
  onSelectVehicle
}: {
  vehicles: Vehicle[]
  selectedLineId: string | null
  selectedLineNumero: string | null
  selectedVehicleId: string | null
  lite: boolean
  dark: boolean
  onSelectVehicle: (vehicle: Vehicle) => void
}) {
  const map = useMap()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const buses = useRef(new Map<string, BusState>())
  const vehiclesById = useRef(new Map<string, Vehicle>())
  const hitAreas = useRef(new Map<string, { x: number; y: number }>())
  const animationFrame = useRef(0)
  const drawFrame = useRef(0)
  const drawRef = useRef<() => void>(() => {})
  const propsRef = useRef({ lite, dark, selectedLineId, selectedLineNumero, selectedVehicleId })
  const onSelectRef = useRef(onSelectVehicle)

  propsRef.current = { lite, dark, selectedLineId, selectedLineNumero, selectedVehicleId }
  onSelectRef.current = onSelectVehicle
  vehiclesById.current = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]))

  const matchesSelection = (vehicle: Vehicle) =>
    Boolean(
      selectedLineId &&
        (vehicle.linhaId === selectedLineId || vehicle.linhaNumero === selectedLineNumero)
    ) ||
    Boolean(selectedLineNumero && vehicle.linhaNumero === selectedLineNumero) ||
    vehicle.id === selectedVehicleId

  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.className = 'bus-canvas'
    canvas.setAttribute('aria-hidden', 'true')
    map.getContainer().appendChild(canvas)
    canvasRef.current = canvas
    const context = canvas.getContext('2d')

    const dpr = () => Math.min(window.devicePixelRatio || 1, propsRef.current.lite ? 1.5 : 2)

    const resize = () => {
      const size = map.getSize()
      const ratio = dpr()
      canvas.width = Math.round(size.x * ratio)
      canvas.height = Math.round(size.y * ratio)
      canvas.style.width = `${size.x}px`
      canvas.style.height = `${size.y}px`
      scheduleDraw()
    }

    const draw = () => {
      if (!context || !canvasRef.current) return
      const size = map.getSize()
      const ratio = dpr()
      const { lite: low, dark: darkMode } = propsRef.current
      const zoom = map.getZoom()
      const scale = Math.max(0.7, Math.min(1.35, 0.7 + (zoom - 11) * 0.16))
      const bounds = map.getBounds().pad(0.05)
      const center = map.getCenter()
      const max = low ? 90 : 220
      const halo = darkMode ? '#0f172a' : '#ffffff'
      const time = performance.now()

      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, size.x, size.y)

      // Com um ônibus escolhido, o mapa mostra só ele.
      const onlySelected = propsRef.current.selectedVehicleId
      const all = [...buses.current.entries()].filter(
        ([, bus]) => bounds.contains([bus.lat, bus.lng]) && (!onlySelected || bus.selected)
      )
      const highlighted = all.filter(([, bus]) => bus.highlighted)
      const rest = all
        .filter(([, bus]) => !bus.highlighted)
        .sort((a, b) => {
          const da = center.distanceTo([a[1].lat, a[1].lng])
          const db = center.distanceTo([b[1].lat, b[1].lng])
          return da - db
        })
      const roomForRest = Math.max(0, max - highlighted.length)
      const visible = [...rest.slice(0, roomForRest), ...highlighted.slice(0, max)]

      // Rastro atrás dos ônibus, só quando há movimento e o aparelho aguenta.
      if (!low) {
        for (const [, bus] of visible) {
          if (bus.trail.length < 2) continue
          drawTrail(
            context,
            bus.trail.map((point) => {
              const projected = map.latLngToContainerPoint([point.lat, point.lng])
              return { x: projected.x, y: projected.y }
            }),
            bus.color,
            scale
          )
        }
      }

      hitAreas.current.clear()
      for (const [id, bus] of visible) {
        const point = map.latLngToContainerPoint([bus.lat, bus.lng])
        drawBus(
          context,
          point.x,
          point.y,
          bus.angle,
          bus.color,
          halo,
          bus.highlighted,
          bus.selected,
          bus.label,
          scale,
          time
        )
        hitAreas.current.set(id, { x: point.x, y: point.y })
      }
    }

    const scheduleDraw = () => {
      if (drawFrame.current) return
      drawFrame.current = requestAnimationFrame(() => {
        drawFrame.current = 0
        draw()
      })
    }

    const onZoomStart = () => {
      canvas.style.opacity = '0'
    }
    const onZoomEnd = () => {
      canvas.style.opacity = '1'
      scheduleDraw()
    }

    const onClick = (event: L.LeafletMouseEvent) => {
      const point = event.containerPoint
      let bestId: string | null = null
      let bestDistance = 18
      for (const [id, hit] of hitAreas.current) {
        const distance = Math.hypot(hit.x - point.x, hit.y - point.y)
        if (distance < bestDistance) {
          bestDistance = distance
          bestId = id
        }
      }
      if (!bestId) return
      const vehicle = vehiclesById.current.get(bestId)
      if (vehicle) onSelectRef.current(vehicle)
    }

    map.on('move', scheduleDraw)
    map.on('zoomstart', onZoomStart)
    map.on('zoomend', onZoomEnd)
    map.on('resize', resize)
    map.on('click', onClick)
    drawRef.current = draw
    resize()

    return () => {
      map.off('move', scheduleDraw)
      map.off('zoomstart', onZoomStart)
      map.off('zoomend', onZoomEnd)
      map.off('resize', resize)
      map.off('click', onClick)
      if (drawFrame.current) cancelAnimationFrame(drawFrame.current)
      if (animationFrame.current) cancelAnimationFrame(animationFrame.current)
      canvas.remove()
      canvasRef.current = null
    }
  }, [map])

  useEffect(() => {
    const now = performance.now()
    const duration = lite ? 350 : 900
    const seen = new Set<string>()
    for (const vehicle of vehicles) {
      seen.add(vehicle.id)
      const highlighted = matchesSelection(vehicle)
      const selected = vehicle.id === selectedVehicleId
      const moving = (vehicle.velocidade || 0) > 1
      const previous = buses.current.get(vehicle.id)
      if (previous) {
        previous.trail.push({ lat: previous.lat, lng: previous.lng })
        if (previous.trail.length > (lite ? 4 : 9)) previous.trail.shift()
        previous.fromLat = previous.lat
        previous.fromLng = previous.lng
        previous.targetLat = vehicle.lat
        previous.targetLng = vehicle.lng
        previous.startedAt = now
        previous.fromAngle = previous.angle
        previous.targetAngle = vehicle.angulo ?? previous.angle
        previous.angle = previous.fromAngle
        previous.color = lineColor(vehicle.linhaNumero || vehicle.linhaId || 'bus')
        previous.label = vehicle.linhaNumero || ''
        previous.highlighted = highlighted
        previous.selected = selected
        previous.moving = moving
      } else {
        buses.current.set(vehicle.id, {
          lat: vehicle.lat,
          lng: vehicle.lng,
          fromLat: vehicle.lat,
          fromLng: vehicle.lng,
          targetLat: vehicle.lat,
          targetLng: vehicle.lng,
          startedAt: 0,
          angle: vehicle.angulo ?? 0,
          fromAngle: vehicle.angulo ?? 0,
          targetAngle: vehicle.angulo ?? 0,
          color: lineColor(vehicle.linhaNumero || vehicle.linhaId || 'bus'),
          label: vehicle.linhaNumero || '',
          highlighted,
          selected,
          moving,
          trail: []
        })
      }
    }
    for (const id of [...buses.current.keys()]) if (!seen.has(id)) buses.current.delete(id)

    if (animationFrame.current) {
      drawRef.current()
      return
    }
    const tick = (time: number) => {
      let active = false
      for (const bus of buses.current.values()) {
        if (bus.startedAt) {
          const progress = Math.min(1, (time - bus.startedAt) / duration)
          const eased = 1 - (1 - progress) ** 3
          bus.lat = bus.fromLat + (bus.targetLat - bus.fromLat) * eased
          bus.lng = bus.fromLng + (bus.targetLng - bus.fromLng) * eased
          const delta = ((bus.targetAngle - bus.fromAngle + 540) % 360) - 180
          bus.angle = (bus.fromAngle + delta * eased + 360) % 360
          if (progress >= 1) {
            bus.startedAt = 0
            bus.lat = bus.targetLat
            bus.lng = bus.targetLng
            bus.angle = bus.targetAngle
          } else {
            active = true
          }
        }
        // O pulso do ônibus selecionado precisa de quadros contínuos.
        if (bus.selected && !propsRef.current.lite) active = true
      }
      if (canvasRef.current) drawRef.current()
      animationFrame.current = active ? requestAnimationFrame(tick) : 0
    }
    animationFrame.current = requestAnimationFrame(tick)
  }, [vehicles, lite, selectedLineId, selectedLineNumero, selectedVehicleId])

  return null
})

export interface MapViewProps {
  vehicles: Vehicle[]
  route: RouteResult | null
  selectedLineId: string | null
  selectedLineNumero: string | null
  selectedVehicleId: string | null
  stops: Stop[]
  selectedStop: Stop | null
  focusDirectionIndex: number | null
  userPosition: { lat: number; lng: number } | null
  dark: boolean
  isDesktop: boolean
  lite: boolean
  bottomInset: number
  onSelectVehicle: (vehicle: Vehicle) => void
  onSelectStop: (stop: Stop) => void
}

export const MapView = memo(function MapView({
  vehicles,
  route,
  selectedLineId,
  selectedLineNumero,
  selectedVehicleId,
  stops,
  selectedStop,
  focusDirectionIndex,
  userPosition,
  dark,
  isDesktop,
  lite,
  bottomInset,
  onSelectVehicle,
  onSelectStop
}: MapViewProps) {
  return (
    <MapContainer
      center={CENTER}
      zoom={12}
      minZoom={10}
      maxZoom={18}
      zoomControl={false}
      className="h-full w-full"
      preferCanvas
      zoomAnimation={!lite}
      fadeAnimation={!lite}
      markerZoomAnimation={!lite}
      inertia={!lite}
      scrollWheelZoom
    >
      <TileLayer
        key={dark ? 'dark' : 'light'}
        url={dark ? DARK_TILES : LIGHT_TILES}
        attribution={ATTRIBUTION}
        maxNativeZoom={18}
        updateWhenIdle
        keepBuffer={lite ? 1 : 2}
      />

      <ZoomControl position="topright" />

      <RouteLayer route={route} lite={lite} />
      <RouteStopsLayer route={route} lite={lite} onSelectStop={onSelectStop} />
      <StopsLayer stops={stops} lite={lite} onSelectStop={onSelectStop} />
      <BusCanvas
        vehicles={vehicles}
        selectedLineId={selectedLineId}
        selectedLineNumero={selectedLineNumero}
        selectedVehicleId={selectedVehicleId}
        lite={lite}
        dark={dark}
        onSelectVehicle={onSelectVehicle}
      />
      <UserLayer position={userPosition} lite={lite} />

      <RouteFocus
        route={route}
        focusDirectionIndex={focusDirectionIndex}
        isDesktop={isDesktop}
        bottomInset={bottomInset}
      />
      <StopFocus stop={selectedStop} bottomInset={bottomInset} />
      <UserFocus position={userPosition} bottomInset={bottomInset} />
    </MapContainer>
  )
})

const UserLayer = memo(function UserLayer({
  position,
  lite
}: {
  position: { lat: number; lng: number } | null
  lite: boolean
}) {
  if (!position) return null
  return (
    <CircleMarker
      center={[position.lat, position.lng]}
      radius={7}
      pathOptions={{
        color: '#ffffff',
        weight: 3,
        fillColor: '#2563eb',
        fillOpacity: 1
      }}
    >
      {!lite && (
        <Tooltip permanent direction="top" offset={[0, -8]} opacity={1}>
          Você
        </Tooltip>
      )}
    </CircleMarker>
  )
})
