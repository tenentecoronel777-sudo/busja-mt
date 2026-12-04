import * as L from 'leaflet'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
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
const LIGHT_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
const DARK_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
const ATTRIBUTION =
  'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'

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

function ZoomWatcher({ onZoom }: { onZoom: (zoom: number) => void }) {
  const map = useMapEvents({
    zoomend: () => onZoom(map.getZoom())
  })

  useEffect(() => {
    onZoom(map.getZoom())
  }, [map, onZoom])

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
  bottomInset: number
  onSelectVehicle: (vehicle: Vehicle) => void
  onSelectStop: (stop: Stop) => void
}

export function MapView({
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
  bottomInset,
  onSelectVehicle,
  onSelectStop
}: MapViewProps) {
  const iconCache = useRef(new Map<string, L.DivIcon>())
  const [zoom, setZoom] = useState(12)

  const iconFor = (
    label: string,
    color: string,
    selected: boolean,
    dimmed: boolean,
    mini: boolean
  ) => {
    const key = `${label}|${color}|${selected}|${dimmed}|${mini}`
    const cached = iconCache.current.get(key)
    if (cached) return cached

    const icon = L.divIcon({
      className: 'bus-pin-wrapper',
      html: `<div class="bus-pin ${mini ? 'bus-pin--mini' : ''} ${
        selected ? 'bus-pin--selected' : ''
      } ${dimmed ? 'bus-pin--dimmed' : ''}" style="--pin:${color}">${
        mini ? '' : escapeHtml(label)
      }</div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    })
    iconCache.current.set(key, icon)
    return icon
  }

  const routeStops = useMemo(() => {
    const unique = new Map<string, { id: string; nome: string; lat: number; lng: number }>()
    for (const direction of route?.directions ?? []) {
      for (const stop of direction.stops) unique.set(stop.id, stop)
    }
    return [...unique.values()]
  }, [route])

  const routeColor = route ? lineColor(route.line.numero) : '#03a2ef'

  return (
    <MapContainer
      center={CENTER}
      zoom={12}
      minZoom={10}
      maxZoom={18}
      zoomControl={false}
      className="h-full w-full"
      scrollWheelZoom
    >
      <TileLayer
        key={dark ? 'dark' : 'light'}
        url={dark ? DARK_TILES : LIGHT_TILES}
        attribution={ATTRIBUTION}
        maxNativeZoom={16}
      />

      <ZoomControl position="topright" />

      {route?.directions.map((direction, index) => {
        const color = directionColor(route.line.numero, index)
        return (
          <Fragment key={direction.id}>
            <Polyline
              positions={direction.path}
              pathOptions={{
                color: dark ? '#0f172a' : '#ffffff',
                weight: 9,
                opacity: 0.9,
                lineCap: 'round',
                lineJoin: 'round'
              }}
            />
            <Polyline
              positions={direction.path}
              pathOptions={{
                color,
                weight: 5,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round'
              }}
            />
          </Fragment>
        )
      })}

      {routeStops.map((stop) => (
        <CircleMarker
          key={`route-stop-${stop.id}`}
          center={[stop.lat, stop.lng]}
          radius={4}
          pathOptions={{
            color: '#ffffff',
            weight: 1.5,
            fillColor: routeColor,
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
          <Tooltip direction="top" offset={[0, -6]} opacity={1}>
            {stop.nome}
          </Tooltip>
        </CircleMarker>
      ))}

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
            <Tooltip direction="top" offset={[0, -6]} opacity={1}>
              {stop.nome}
              {Number.isFinite(stop.distancia) ? ` · ${stop.distancia} m` : ''}
            </Tooltip>
          </CircleMarker>
        ) : null
      )}

      {vehicles.map((vehicle) => {
        const focused =
          !selectedLineId ||
          vehicle.linhaId === selectedLineId ||
          vehicle.linhaNumero === selectedLineNumero
        const highlighted = focused && Boolean(selectedLineId)
        const color = lineColor(vehicle.linhaNumero || vehicle.linhaId || 'bus')
        return (
          <Marker
            key={vehicle.id}
            position={[vehicle.lat, vehicle.lng]}
            icon={iconFor(
              vehicle.linhaNumero || '—',
              color,
              highlighted,
              !focused,
              zoom < 13 && !highlighted
            )}
            zIndexOffset={focused && selectedLineId ? 500 : 0}
            eventHandlers={{
              click: () => onSelectVehicle(vehicle)
            }}
          />
        )
      })}

      {userPosition && (
        <CircleMarker
          center={[userPosition.lat, userPosition.lng]}
          radius={7}
          pathOptions={{
            color: '#ffffff',
            weight: 3,
            fillColor: '#2563eb',
            fillOpacity: 1
          }}
        >
          <Tooltip permanent direction="top" offset={[0, -8]} opacity={1}>
            Você
          </Tooltip>
        </CircleMarker>
      )}

      <ZoomWatcher onZoom={setZoom} />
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
}
