const EARTH_RADIUS_M = 6_371_000
const DEG = Math.PI / 180

/** Distância em metros entre dois pontos (Haversine). */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  if (![lat1, lng1, lat2, lng2].every((value) => Number.isFinite(value))) return Infinity
  const dLat = (lat2 - lat1) * DEG
  const dLng = (lng2 - lng1) * DEG
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** Comprimento acumulado de uma polilinha em metros. */
export function polylineMeters(points: Array<[number, number]>): number {
  let total = 0
  for (let index = 1; index < points.length; index += 1) {
    total += haversineMeters(
      points[index - 1][0],
      points[index - 1][1],
      points[index][0],
      points[index][1]
    )
  }
  return total
}
