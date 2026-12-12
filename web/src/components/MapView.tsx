import * as L from 'leaflet'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  ZoomControl,
  useMap,
  useMapEvents
} from 'react-leaflet'
import { directionColor, lineColor } from '../lib/colors'
import type { RouteResult, Stop, Vehicle } from '../lib/types'

const CENTER: [number, number] = [-15.601, -56.0974]
const LIGHT_TILES = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'
const DARK_TILES = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })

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
      {route.directions.map((direction, index) => {
        const color = directionColor(route.line.numero, index)
        return (
          <Polyline
            key={direction.id}
            positions={direction.path}
            pathOptions={{
              color,
              weight: lite ? 4 : 5,
              opacity: 0.95,
              lineCap: 'round',
              lineJoin: 'round'
            }}
          />
        )
      })}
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

const VehiclesLayer = memo(function VehiclesLayer({
  vehicles,
  selectedLineId,
  selectedLineNumero,
  lite,
  onSelectVehicle
}: {
  vehicles: Vehicle[]
  selectedLineId: string | null
  selectedLineNumero: string | null
  lite: boolean
  onSelectVehicle: (vehicle: Vehicle) => void
}) {
  const [zoom, setZoom] = useState(12)
  const iconCache = useRef(new Map<string, L.DivIcon>())
  const map = useMap()
  useMapEvents({ zoomend: (event) => setZoom((event.target as L.Map).getZoom()) })
  useEffect(() => setZoom(map.getZoom()), [map])

  const iconFor = (label: string, color: string, selected: boolean, mini: boolean) => {
    const key = `${label}|${color}|${selected}|${mini}`
    const cached = iconCache.current.get(key)
    if (cached) return cached
    if (iconCache.current.size > 200) iconCache.current.clear()
    const icon = L.divIcon({
      className: 'bus-pin-wrapper',
      html: `<div class="bus-pin ${mini ? 'bus-pin--mini' : ''} ${
        selected ? 'bus-pin--selected' : ''
      }" style="--pin:${color}">${mini ? '' : escapeHtml(label)}</div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    })
    iconCache.current.set(key, icon)
    return icon
  }

  const { focused, others } = useMemo(() => {
    const hasSelection = Boolean(selectedLineId || selectedLineNumero)
    const focusedList: Vehicle[] = []
    const otherList: Vehicle[] = []
    for (const vehicle of vehicles) {
      const isFocused =
        !hasSelection ||
        vehicle.linhaId === selectedLineId ||
        vehicle.linhaNumero === selectedLineNumero
      if (isFocused) focusedList.push(vehicle)
      else otherList.push(vehicle)
    }
    return {
      focused: focusedList.slice(0, lite ? 40 : 120),
      others: otherList.slice(0, lite ? 90 : 300)
    }
  }, [vehicles, selectedLineId, selectedLineNumero, lite])

  const showLabels = !lite && zoom >= 13

  return (
    <>
      {others.map((vehicle) => (
        <CircleMarker
          key={vehicle.id}
          center={[vehicle.lat, vehicle.lng]}
          radius={zoom >= 14 ? 5 : 4}
          pathOptions={{
            color: '#ffffff',
            weight: 1,
            fillColor: lineColor(vehicle.linhaNumero || vehicle.linhaId || 'bus'),
            fillOpacity: 0.9
          }}
          eventHandlers={{ click: () => onSelectVehicle(vehicle) }}
        />
      ))}
      {focused.map((vehicle) => {
        const highlighted = Boolean(selectedLineId || selectedLineNumero)
        const color = lineColor(vehicle.linhaNumero || vehicle.linhaId || 'bus')
        if (!showLabels && !highlighted) {
          return (
            <CircleMarker
              key={vehicle.id}
              center={[vehicle.lat, vehicle.lng]}
              radius={5}
              pathOptions={{
                color: '#ffffff',
                weight: 1.5,
                fillColor: color,
                fillOpacity: 1
              }}
              eventHandlers={{ click: () => onSelectVehicle(vehicle) }}
            />
          )
        }
        return (
          <Marker
            key={vehicle.id}
            position={[vehicle.lat, vehicle.lng]}
            icon={iconFor(vehicle.linhaNumero || '—', color, highlighted, zoom < 12 && !highlighted)}
            zIndexOffset={highlighted ? 500 : 0}
            eventHandlers={{ click: () => onSelectVehicle(vehicle) }}
          />
        )
      })}
    </>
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

export interface MapViewProps {
  vehicles: Vehicle[]
  route: RouteResult | null
  selectedLineId: string | null
  selectedLineNumero: string | null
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
        detectRetina={!lite}
      />

      <ZoomControl position="topright" />

      <RouteLayer route={route} lite={lite} />
      <RouteStopsLayer route={route} lite={lite} onSelectStop={onSelectStop} />
      <StopsLayer stops={stops} lite={lite} onSelectStop={onSelectStop} />
      <VehiclesLayer
        vehicles={vehicles}
        selectedLineId={selectedLineId}
        selectedLineNumero={selectedLineNumero}
        lite={lite}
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
