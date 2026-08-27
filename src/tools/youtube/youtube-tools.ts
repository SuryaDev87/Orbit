// =============================================================================
// YOUTUBE TOOLS
// Tools for searching and getting information from YouTube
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
 * Parse duration string (PT1H2M3S -> 1:02:03)
 */
function parseDuration(duration: string): string {
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return duration;
  const h = match[1] ? `${match[1]}:` : '';
  const m = match[2] ? match[2].padStart(2, '0') : '00';
  const s = match[3] ? match[3].padStart(2, '0') : '00';
  return `${h}${m}:${s}`;
}

/**
 * Format view count
 */
function formatViews(count: string): string {
  const n = parseInt(count);
  if (isNaN(n)) return count;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return count;
}

// ---------------------------------------------------------------------------
// Tool: youtube.search
// ---------------------------------------------------------------------------
export class YoutubeSearchTool implements Tool {
  name = 'youtube.search';
  description = 'Search YouTube videos';
  category = 'youtube';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'query', type: 'string' as const, description: 'Search query', required: true },
    { name: 'maxResults', type: 'number' as const, description: 'Max results (default 5)', required: false, default: 5 },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const query = params.query as string;
    const max = (params.maxResults as number) || 5;

    try {
      // Use YouTube's search results page
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      const res = await fetchUrl(url, 15000);

      if (res.statusCode !== 200) {
        return { success: false, error: `YouTube search failed (HTTP ${res.statusCode})` };
      }

      // Extract video data from page
      const results: Array<{ title: string; videoId: string; url: string; channel: string; views: string; duration: string }> = [];

      // Find ytInitialData
      const dataMatch = res.body.match(/var ytInitialData = ({[\s\S]*?});<\/script>/);
      if (dataMatch) {
        try {
          const data = JSON.parse(dataMatch[1]);
          const contents = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents || [];

          for (const item of contents) {
            if (item.videoRenderer && results.length < max) {
              const v = item.videoRenderer;
              results.push({
                title: v.title?.runs?.[0]?.text || '',
                videoId: v.videoId || '',
                url: `https://www.youtube.com/watch?v=${v.videoId}`,
                channel: v.ownerText?.runs?.[0]?.text || '',
                views: formatViews(v.viewCountText?.simpleText || ''),
                duration: parseDuration(v.lengthText?.simpleText || ''),
              });
            }
          }
        } catch { /* JSON parse failed, fall back to regex */ }
      }

      // Fallback: regex extraction
      if (results.length === 0) {
        const videoRegex = /"videoId":"([^"]+)"[\s\S]*?"title":\{"runs":\[\{"text":"([^"]+)"/g;
        let match;
        while ((match = videoRegex.exec(res.body)) && results.length < max) {
          results.push({
            title: match[2],
            videoId: match[1],
            url: `https://www.youtube.com/watch?v=${match[1]}`,
            channel: '',
            views: '',
            duration: '',
          });
        }
      }

      return { success: true, data: { query, results, count: results.length } };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: youtube.get_info
// ---------------------------------------------------------------------------
export class YoutubeGetInfoTool implements Tool {
  name = 'youtube.get_info';
  description = 'Get detailed information about a YouTube video';
  category = 'youtube';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'videoId', type: 'string' as const, description: 'YouTube video ID or URL', required: true },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    let videoId = params.videoId as string;

    // Extract video ID from URL if needed
    const urlMatch = videoId.match(/[?&]v=([^&]+)/) || videoId.match(/youtu\.be\/([^?]+)/);
    if (urlMatch) videoId = urlMatch[1];

    try {
      const url = `https://www.youtube.com/watch?v=${videoId}`;
      const res = await fetchUrl(url, 15000);

      if (res.statusCode !== 200) {
        return { success: false, error: `Failed to fetch video info (HTTP ${res.statusCode})` };
      }

      // Extract metadata from page
      const titleMatch = res.body.match(/<title>([^<]+)<\/title>/);
      const descMatch = res.body.match(/"shortDescription":"([^"]*?)"/);
      const channelMatch = res.body.match(/"ownerChannelName":"([^"]+)"/);
      const viewsMatch = res.body.match(/"viewCount":"(\d+)"/);
      const dateMatch = res.body.match(/"publishDate":"([^"]+)"/);
      const durationMatch = res.body.match(/"lengthSeconds":"(\d+)"/);

      const title = titleMatch?.[1]?.replace(' - YouTube', '') || '';
      const description = descMatch?.[1]?.replace(/\\n/g, '\n').substring(0, 1000) || '';
      const channel = channelMatch?.[1] || '';
      const views = viewsMatch?.[1] ? formatViews(viewsMatch[1]) : '';
      const publishDate = dateMatch?.[1] || '';
      const durationSec = durationMatch?.[1] ? parseInt(durationMatch[1]) : 0;
      const duration = durationSec ? `${Math.floor(durationSec / 60)}:${(durationSec % 60).toString().padStart(2, '0')}` : '';

      return {
        success: true,
        data: {
          videoId,
          title,
          channel,
          views,
          duration,
          publishDate,
          description,
          url: `https://www.youtube.com/watch?v=${videoId}`,
        },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: youtube.trending
// ---------------------------------------------------------------------------
export class YoutubeTrendingTool implements Tool {
  name = 'youtube.trending';
  description = 'Get trending videos on YouTube';
  category = 'youtube';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'category', type: 'string' as const, description: 'Category: general, music, gaming, movies', required: false, default: 'general', enum: ['general', 'music', 'gaming', 'movies'] },
    { name: 'maxResults', type: 'number' as const, description: 'Max results (default 5)', required: false, default: 5 },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const max = (params.maxResults as number) || 5;

    try {
      const url = 'https://www.youtube.com/feed/trending';
      const res = await fetchUrl(url, 15000);

      const results: Array<{ title: string; videoId: string; url: string; channel: string }> = [];

      // Extract trending videos
      const videoRegex = /"videoId":"([^"]+)"[\s\S]*?"title":\{"runs":\[\{"text":"([^"]+)"/g;
      let match;
      while ((match = videoRegex.exec(res.body)) && results.length < max) {
        results.push({
          title: match[2],
          videoId: match[1],
          url: `https://www.youtube.com/watch?v=${match[1]}`,
          channel: '',
        });
      }

      return { success: true, data: { results, count: results.length } };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Create all YouTube tools
 */
export function createYoutubeTools(): Tool[] {
  return [
    new YoutubeSearchTool(),
    new YoutubeGetInfoTool(),
    new YoutubeTrendingTool(),
  ];
}
