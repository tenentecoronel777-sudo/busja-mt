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
import { lineColor } from '../../domain/palette'
import { vehiclePhase } from '../../domain/fleet'
import type { RouteResult, Stop, Vehicle } from '../../domain/types'

const CENTER: [number, number] = [-15.601, -56.0974]
const LIGHT_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
const DARK_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
const ATTRIBUTION =
  'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'

/**
 * Corrige o tamanho do mapa quando o container muda (gaveta, rotação,
 * barra lateral). Sem isto o Leaflet mantém o tamanho antigo e sobram
 * áreas cinzas sem tiles.
 */
function MapSizeGuard() {
  const map = useMap()

  useEffect(() => {
    const container = map.getContainer()
    let frame = 0
    const fix = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => map.invalidateSize({ animate: false, pan: false }))
    }

    fix()
    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(fix)
      observer.observe(container)
    } else {
      window.addEventListener('resize', fix)
    }

    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', fix)
    }
  }, [map])

  return null
}

function CameraController({
  route,
  focusDirectionIndex,
  stop,
  selectedVehicle,
  followVehicle,
  userPosition,
  bottomInset,
  lite
}: {
  route: RouteResult | null
  focusDirectionIndex: number | null
  stop: Stop | null
  selectedVehicle: Vehicle | null
  followVehicle: Vehicle | null
  userPosition: { lat: number; lng: number } | null
  bottomInset: number
  lite: boolean
}) {
  const map = useMap()
  const lastRoute = useRef<string | null>(null)
  const lastStop = useRef<string | null>(null)
  const lastVehicle = useRef<string | null>(null)
  const lastUser = useRef<string | null>(null)

  const bottomPadding = () => Math.round(map.getSize().y * bottomInset) + 24

  useEffect(() => {
    if (!route) {
      lastRoute.current = null
      return
    }
    const key = `${route.line.id}:${focusDirectionIndex ?? 'all'}`
    if (lastRoute.current === key) return
    lastRoute.current = key

    const directions =
      focusDirectionIndex !== null && route.directions[focusDirectionIndex]
        ? [route.directions[focusDirectionIndex]]
        : route.directions
    const points = directions.flatMap((direction) => direction.path)
    if (points.length < 2) return

    map.fitBounds(L.latLngBounds(points.map(([lat, lng]) => L.latLng(lat, lng))), {
      paddingTopLeft: [28, 64],
      paddingBottomRight: [28, bottomPadding()],
      maxZoom: 15,
      animate: !lite
    })
  }, [route, focusDirectionIndex, map, bottomInset, lite])

  useEffect(() => {
    if (!stop || !Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) return
    if (lastStop.current === stop.id) return
    lastStop.current = stop.id
    const point = L.latLng(stop.lat as number, stop.lng as number)
    map.flyToBounds(L.latLngBounds([point, point]), {
      paddingTopLeft: [24, 72],
      paddingBottomRight: [24, bottomPadding()],
      maxZoom: 16,
      duration: lite ? 0 : 0.5
    })
  }, [stop, map, bottomInset, lite])

  useEffect(() => {
    if (!selectedVehicle) {
      lastVehicle.current = null
      return
    }
    if (lastVehicle.current === selectedVehicle.id) return
    lastVehicle.current = selectedVehicle.id
    map.flyTo([selectedVehicle.lat, selectedVehicle.lng], Math.max(map.getZoom(), 14), {
      duration: lite ? 0 : 0.6
    })
  }, [selectedVehicle, map, lite])

  useEffect(() => {
    if (!followVehicle) return
    map.panTo([followVehicle.lat, followVehicle.lng], { animate: !lite, duration: 0.4 })
  }, [followVehicle, map, lite])

  useEffect(() => {
    if (!userPosition) return
    const key = `${userPosition.lat.toFixed(5)},${userPosition.lng.toFixed(5)}`
    if (lastUser.current === key) return
    lastUser.current = key
    const point = L.latLng(userPosition.lat, userPosition.lng)
    map.flyToBounds(L.latLngBounds([point, point]), {
      paddingTopLeft: [24, 72],
      paddingBottomRight: [24, bottomPadding()],
      maxZoom: 15,
      duration: lite ? 0 : 0.6
    })
  }, [userPosition, map, bottomInset, lite])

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
            color: lineColor(route.line.numero),
            weight: index === 0 ? (lite ? 4 : 5) : lite ? 3 : 4,
            opacity: index === 0 ? 0.95 : 0.6,
            dashArray: index === 0 ? undefined : '6 7',
            lineCap: 'round',
            lineJoin: 'round'
          }}
        />
      ))}
    </>
  )
})

const StopLayer = memo(function StopLayer({
  stops,
  lite,
  onSelect
}: {
  stops: Stop[]
  lite: boolean
  onSelect: (stop: Stop) => void
}) {
  const shown = useMemo(() => {
    const valid = stops.filter((stop) => Number.isFinite(stop.lat) && Number.isFinite(stop.lng))
    return valid.slice(0, lite ? 60 : 120)
  }, [stops, lite])

  const radius = lite ? 6 : 8

  return (
    <>
      {shown.map((stop) => (
        <CircleMarker
          key={stop.id}
          center={[stop.lat as number, stop.lng as number]}
          radius={radius}
          pathOptions={{
            color: '#ffffff',
            weight: 2,
            fillColor: '#7c3aed',
            fillOpacity: 0.95
          }}
          eventHandlers={{ click: () => onSelect(stop) }}
        >
          {!lite ? (
            <Tooltip direction="top" offset={[0, -10]}>
              {stop.nome}
            </Tooltip>
          ) : null}
        </CircleMarker>
      ))}
    </>
  )
})

function markerColor(vehicle: Vehicle): string {
  const phase = vehiclePhase(vehicle)
  if (phase === 'stale') return '#f43f5e'
  if (phase === 'stopped') return '#f59e0b'
  return lineColor(vehicle.linhaNumero || vehicle.prefixo)
}

const VehicleLayer = memo(function VehicleLayer({
  vehicles,
  selectedLineId,
  selectedLineNumero,
  selectedVehicleId,
  lite,
  onSelect
}: {
  vehicles: Vehicle[]
  selectedLineId: string | null
  selectedLineNumero: string | null
  selectedVehicleId: string | null
  lite: boolean
  onSelect: (vehicle: Vehicle) => void
}) {
  const shown = useMemo(() => {
    const limit = lite ? 90 : 280
    const rank = (vehicle: Vehicle): number => {
      if (vehicle.id === selectedVehicleId) return 0
      if (
        selectedLineId &&
        (vehicle.linhaId === selectedLineId || vehicle.linhaNumero === selectedLineNumero)
      ) {
        return 1
      }
      const phase = vehiclePhase(vehicle)
      if (phase === 'moving') return 2
      if (phase === 'stopped') return 3
      return 4
    }
    return [...vehicles].sort((a, b) => rank(a) - rank(b)).slice(0, limit)
  }, [vehicles, lite, selectedLineId, selectedLineNumero, selectedVehicleId])

  const busRadius = lite ? 7 : 10
  const selectedRadius = lite ? 9 : 14

  return (
    <>
      {shown.map((vehicle) => {
        const selected = vehicle.id === selectedVehicleId
        const radius = selected ? selectedRadius : busRadius
        return (
          <CircleMarker
            key={vehicle.id}
            center={[vehicle.lat, vehicle.lng]}
            radius={radius}
            pathOptions={{
              color: '#ffffff',
              weight: selected ? 3 : 2,
              fillColor: markerColor(vehicle),
              fillOpacity: vehiclePhase(vehicle) === 'stale' ? 0.55 : 0.95
            }}
            eventHandlers={{ click: () => onSelect(vehicle) }}
          >
            {!lite || selected ? (
              <Tooltip direction="top" offset={[0, -12]} permanent={selected}>
                {vehicle.linhaNumero || 'sem linha'} · {vehicle.prefixo}
              </Tooltip>
            ) : null}
          </CircleMarker>
        )
      })}
    </>
  )
})

function UserDot({ position }: { position: { lat: number; lng: number } | null }) {
  if (!position) return null
  return (
    <CircleMarker
      center={[position.lat, position.lng]}
      radius={7}
      pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }}
    >
      <Tooltip permanent direction="top" offset={[0, -8]}>
        Você
      </Tooltip>
    </CircleMarker>
  )
}

export interface BusMapProps {
  vehicles: Vehicle[]
  route: RouteResult | null
  stops: Stop[]
  selectedLineId: string | null
  selectedLineNumero: string | null
  selectedVehicleId: string | null
  selectedStop: Stop | null
  followVehicleId: string | null
  focusDirectionIndex: number | null
  userPosition: { lat: number; lng: number } | null
  dark: boolean
  lite: boolean
  bottomInset: number
  onSelectVehicle: (vehicle: Vehicle) => void
  onSelectStop: (stop: Stop) => void
}

export default function BusMap({
  vehicles,
  route,
  stops,
  selectedLineId,
  selectedLineNumero,
  selectedVehicleId,
  selectedStop,
  followVehicleId,
  focusDirectionIndex,
  userPosition,
  dark,
  lite,
  bottomInset,
  onSelectVehicle,
  onSelectStop
}: BusMapProps) {
  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === selectedVehicleId) ?? null
  const followVehicle = vehicles.find((vehicle) => vehicle.id === followVehicleId) ?? null

  return (
    <MapContainer
      center={CENTER}
      zoom={12}
      minZoom={10}
      maxZoom={18}
      className="h-full w-full"
      preferCanvas
      zoomControl={false}
      zoomAnimation={!lite}
      fadeAnimation={!lite}
      markerZoomAnimation={!lite}
      inertia={!lite}
      scrollWheelZoom
      worldCopyJump
    >
      <TileLayer
        key={dark ? 'dark' : 'light'}
        url={dark ? DARK_TILES : LIGHT_TILES}
        attribution={ATTRIBUTION}
        maxNativeZoom={18}
        maxZoom={19}
        updateWhenIdle={lite}
        keepBuffer={lite ? 1 : 2}
      />

      {bottomInset === 0 ? <ZoomControl position="bottomright" /> : null}

      <RouteLayer route={route} lite={lite} />
      <StopLayer stops={stops} lite={lite} onSelect={onSelectStop} />
      <VehicleLayer
        vehicles={vehicles}
        selectedLineId={selectedLineId}
        selectedLineNumero={selectedLineNumero}
        selectedVehicleId={selectedVehicleId}
        lite={lite}
        onSelect={onSelectVehicle}
      />
      <UserDot position={userPosition} />

      <CameraController
        route={route}
        focusDirectionIndex={focusDirectionIndex}
        stop={selectedStop}
        selectedVehicle={selectedVehicle}
        followVehicle={followVehicle}
        userPosition={userPosition}
        bottomInset={bottomInset}
        lite={lite}
      />
      <MapSizeGuard />
    </MapContainer>
  )
}
