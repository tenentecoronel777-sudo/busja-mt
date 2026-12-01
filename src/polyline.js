/** Decodifica polylines codificadas no formato usado pelo dataset da rede. */
export function decodePolyline(encoded) {
  if (typeof encoded !== 'string' || encoded.length < 2) return []
  let index = 0
  let lat = 0
  let lng = 0
  const points = []

  const readDelta = () => {
    let result = 0
    let shift = 0
    let byte
    do {
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 31) << shift
      shift += 5
    } while (byte >= 32 && index <= encoded.length)
    return (result & 1) ? ~(result >> 1) : (result >> 1)
  }

  while (index < encoded.length) {
    lat += readDelta()
    lng += readDelta()
    points.push([lat * 1e-5, lng * 1e-5])
  }
  return points
}
