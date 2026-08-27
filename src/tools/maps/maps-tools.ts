// =============================================================================
// MAPS TOOLS
// Tools for maps, geocoding, directions, and nearby places
// =============================================================================

import https from 'https';
import http from 'http';
import { Tool, PermissionLevel, ToolResult } from '../../core/types';

/**
 * Helper to fetch a URL
 */
function fetchUrl(url: string, timeout: number = 10000): Promise<{ body: string; statusCode: number }> {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const req = protocol.get(url, { timeout }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        fetchUrl(res.headers.location, timeout).then(resolve).catch(reject);
        return;
      }
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ body, statusCode: res.statusCode || 200 }));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
  });
}

/**
 * Haversine distance between two coordinates (in km)
 */
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ---------------------------------------------------------------------------
// Tool: maps.geocode
// ---------------------------------------------------------------------------
export class MapsGeocodeTool implements Tool {
  name = 'maps.geocode';
  description = 'Convert an address or place name to coordinates (latitude, longitude)';
  category = 'maps';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'address', type: 'string' as const, description: 'Address or place name to geocode', required: true },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const address = params.address as string;

    try {
      // Use Nominatim (OpenStreetMap) free geocoding
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1`;
      const res = await fetchUrl(url, 10000);

      if (res.statusCode !== 200) {
        return { success: false, error: `Geocoding failed (HTTP ${res.statusCode})` };
      }

      const data = JSON.parse(res.body);

      if (data.length === 0) {
        return { success: false, error: `No results found for: ${address}` };
      }

      const result = data[0];
      return {
        success: true,
        data: {
          address,
          displayName: result.display_name,
          lat: parseFloat(result.lat),
          lon: parseFloat(result.lon),
          type: result.type,
          importance: result.importance,
        },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: maps.reverse_geocode
// ---------------------------------------------------------------------------
export class MapsReverseGeocodeTool implements Tool {
  name = 'maps.reverse_geocode';
  description = 'Convert coordinates to an address';
  category = 'maps';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'lat', type: 'number' as const, description: 'Latitude', required: true },
    { name: 'lon', type: 'number' as const, description: 'Longitude', required: true },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const lat = params.lat as number;
    const lon = params.lon as number;

    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`;
      const res = await fetchUrl(url, 10000);

      if (res.statusCode !== 200) {
        return { success: false, error: `Reverse geocoding failed (HTTP ${res.statusCode})` };
      }

      const data = JSON.parse(res.body);

      return {
        success: true,
        data: {
          lat,
          lon,
          address: data.display_name,
          components: data.address,
        },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: maps.nearby
// ---------------------------------------------------------------------------
export class MapsNearbyTool implements Tool {
  name = 'maps.nearby';
  description = 'Find nearby places (restaurants, shops, etc.) using OpenStreetMap';
  category = 'maps';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'lat', type: 'number' as const, description: 'Center latitude', required: true },
    { name: 'lon', type: 'number' as const, description: 'Center longitude', required: true },
    { name: 'query', type: 'string' as const, description: 'Type of place (restaurant, cafe, hotel, etc.)', required: false, default: 'restaurant' },
    { name: 'radius', type: 'number' as const, description: 'Search radius in meters (default 1000)', required: false, default: 1000 },
    { name: 'limit', type: 'number' as const, description: 'Max results (default 10)', required: false, default: 10 },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const lat = params.lat as number;
    const lon = params.lon as number;
    const query = (params.query as string) || 'restaurant';
    const radius = (params.radius as number) || 1000;
    const limit = (params.limit as number) || 10;

    try {
      // Overpass API for OpenStreetMap
      const q = `
        [out:json][timeout:10];
        (
          node["name"~"${query}",i](around:${radius},${lat},${lon});
          way["name"~"${query}",i](around:${radius},${lat},${lon});
        );
        out center ${limit};
      `;

      const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(q)}`;
      const res = await fetchUrl(url, 15000);

      if (res.statusCode !== 200) {
        return { success: false, error: `Nearby search failed (HTTP ${res.statusCode})` };
      }

      const data = JSON.parse(res.body);
      const places = (data.elements || []).map((el: any) => {
        const elLat = el.lat || el.center?.lat;
        const elLon = el.lon || el.center?.lon;
        return {
          name: el.tags?.name || 'Unknown',
          type: el.tags?.amenity || el.tags?.shop || query,
          lat: elLat,
          lon: elLon,
          distance: haversineDistance(lat, lon, elLat, elLon),
          address: [el.tags?.['addr:street'], el.tags?.['addr:housenumber']].filter(Boolean).join(' ') || '',
          phone: el.tags?.phone || '',
          website: el.tags?.website || '',
        };
      });

      // Sort by distance
      places.sort((a: any, b: any) => a.distance - b.distance);

      return {
        success: true,
        data: {
          center: { lat, lon },
          query,
          radius,
          places: places.slice(0, limit),
          count: places.length,
        },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: maps.directions
// ---------------------------------------------------------------------------
export class MapsDirectionsTool implements Tool {
  name = 'maps.directions';
  description = 'Get directions between two locations';
  category = 'maps';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'from', type: 'string' as const, description: 'Starting location (address or coordinates)', required: true },
    { name: 'to', type: 'string' as const, description: 'Destination (address or coordinates)', required: true },
    { name: 'mode', type: 'string' as const, description: 'Travel mode: drive, walk, bicycle', required: false, default: 'drive', enum: ['drive', 'walk', 'bicycle'] },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const from = params.from as string;
    const to = params.to as string;
    const mode = (params.mode as string) || 'drive';

    try {
      // Use OSRM (Open Source Routing Machine) for free routing
      // First geocode both locations
      const fromUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(from)}&limit=1`;
      const toUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(to)}&limit=1`;

      const [fromRes, toRes] = await Promise.all([fetchUrl(fromUrl, 10000), fetchUrl(toUrl, 10000)]);

      const fromData = JSON.parse(fromRes.body);
      const toData = JSON.parse(toRes.body);

      if (fromData.length === 0) return { success: false, error: `Starting location not found: ${from}` };
      if (toData.length === 0) return { success: false, error: `Destination not found: ${to}` };

      const fromCoords = `${fromData[0].lon},${fromData[0].lat}`;
      const toCoords = `${toData[0].lon},${toData[0].lat}`;

      const modeMap: Record<string, string> = { drive: 'car', walk: 'foot', bicycle: 'bike' };
      const osrmMode = modeMap[mode] || 'car';

      const routeUrl = `https://router.project-osrm.org/route/v1/${osrmMode}/${fromCoords};${toCoords}?overview=full&geometries=geojson&steps=true`;
      const routeRes = await fetchUrl(routeUrl, 15000);

      if (routeRes.statusCode !== 200) {
        return { success: false, error: `Routing failed (HTTP ${routeRes.statusCode})` };
      }

      const routeData = JSON.parse(routeRes.body);

      if (!routeData.routes || routeData.routes.length === 0) {
        return { success: false, error: 'No route found' };
      }

      const route = routeData.routes[0];
      const distance = (route.distance / 1000).toFixed(1);
      const durationMin = Math.round(route.duration / 60);
      const hours = Math.floor(durationMin / 60);
      const mins = durationMin % 60;
      const durationStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

      return {
        success: true,
        data: {
          from: fromData[0].display_name,
          to: toData[0].display_name,
          mode,
          distance: `${distance} km`,
          duration: durationStr,
          distanceMeters: route.distance,
          durationSeconds: route.duration,
        },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: maps.distance
// ---------------------------------------------------------------------------
export class MapsDistanceTool implements Tool {
  name = 'maps.distance';
  description = 'Calculate the distance between two coordinates';
  category = 'maps';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'lat1', type: 'number' as const, description: 'First point latitude', required: true },
    { name: 'lon1', type: 'number' as const, description: 'First point longitude', required: true },
    { name: 'lat2', type: 'number' as const, description: 'Second point latitude', required: true },
    { name: 'lon2', type: 'number' as const, description: 'Second point longitude', required: true },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const lat1 = params.lat1 as number;
    const lon1 = params.lon1 as number;
    const lat2 = params.lat2 as number;
    const lon2 = params.lon2 as number;

    const km = haversineDistance(lat1, lon1, lat2, lon2);
    const miles = km * 0.621371;

    return {
      success: true,
      data: {
        distance: { km: Math.round(km * 100) / 100, miles: Math.round(miles * 100) / 100 },
        from: { lat: lat1, lon: lon1 },
        to: { lat: lat2, lon: lon2 },
      },
    };
  }
}

/**
 * Create all Maps tools
 */
export function createMapsTools(): Tool[] {
  return [
    new MapsGeocodeTool(),
    new MapsReverseGeocodeTool(),
    new MapsNearbyTool(),
    new MapsDirectionsTool(),
    new MapsDistanceTool(),
  ];
}
