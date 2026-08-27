// =============================================================================
// ADVANCED WEB TOOLS
// Web scraping, bookmarking, RSS, and content extraction tools
// =============================================================================

import * as fs from 'fs';
import * as path from 'path';
import https from 'https';
import http from 'http';
import { Tool, PermissionLevel, ToolResult } from '../../core/types';

/**
 * Helper to fetch a URL
 */
function fetchUrl(url: string, timeout: number = 10000): Promise<{ body: string; statusCode: number; headers: Record<string, string> }> {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const req = protocol.get(url, { timeout }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        fetchUrl(res.headers.location, timeout).then(resolve).catch(reject);
        return;
      }
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ body, statusCode: res.statusCode || 200, headers: res.headers as Record<string, string> }));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
  });
}

/**
 * Strip HTML tags
 */
function stripHtml(html: string): string {
  let text = html.replace(/<script[\s\S]*?<\/script>/gi, '');
  text = text.replace(/<style[\s\S]*?<\/style>/gi, '');
  text = text.replace(/<[^>]+>/g, ' ');
  text = text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  text = text.replace(/\s+/g, ' ').trim();
  return text;
}

// ---------------------------------------------------------------------------
// Tool: web.scrape
// ---------------------------------------------------------------------------
export class WebScrapeTool implements Tool {
  name = 'web.scrape';
  description = 'Scrape a web page and extract structured content (links, images, text)';
  category = 'web';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'url', type: 'string' as const, description: 'URL to scrape', required: true },
    { name: 'extract', type: 'string' as const, description: 'What to extract: text, links, images, all', required: false, default: 'text', enum: ['text', 'links', 'images', 'all'] },
    { name: 'selector', type: 'string' as const, description: 'CSS-like selector for content (basic matching)', required: false },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const url = params.url as string;
    const extract = (params.extract as string) || 'text';

    try {
      const res = await fetchUrl(url, 15000);
      if (res.statusCode !== 200) {
        return { success: false, error: `HTTP ${res.statusCode}` };
      }

      const html = res.body;
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const title = titleMatch?.[1]?.trim() || '';

      const data: Record<string, unknown> = { url, title };

      if (extract === 'text' || extract === 'all') {
        data.text = stripHtml(html).substring(0, 10000);
      }

      if (extract === 'links' || extract === 'all') {
        const links: Array<{ text: string; href: string }> = [];
        const linkRegex = /<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
        let match;
        while ((match = linkRegex.exec(html)) && links.length < 50) {
          const text = stripHtml(match[2] || '').trim();
          if (text && match[1] && !match[1].startsWith('#') && !match[1].startsWith('javascript:')) {
            links.push({ text, href: match[1] });
          }
        }
        data.links = links;
      }

      if (extract === 'images' || extract === 'all') {
        const images: Array<{ src: string; alt: string }> = [];
        const imgRegex = /<img[^>]*src="([^"]*)"[^>]*(?:alt="([^"]*)")?[^>]*>/gi;
        let match;
        while ((match = imgRegex.exec(html)) && images.length < 30) {
          images.push({ src: match[1], alt: match[2] || '' });
        }
        data.images = images;
      }

      return { success: true, data };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: web.rss
// ---------------------------------------------------------------------------
export class WebRssTool implements Tool {
  name = 'web.rss';
  description = 'Parse an RSS/Atom feed and return its items';
  category = 'web';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'url', type: 'string' as const, description: 'RSS/Atom feed URL', required: true },
    { name: 'maxItems', type: 'number' as const, description: 'Max items to return (default 10)', required: false, default: 10 },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const url = params.url as string;
    const max = (params.maxItems as number) || 10;

    try {
      const res = await fetchUrl(url, 10000);
      if (res.statusCode !== 200) {
        return { success: false, error: `Feed fetch failed (HTTP ${res.statusCode})` };
      }

      const xml = res.body;
      const items: Array<{ title: string; link: string; description: string; pubDate: string }> = [];

      // Parse RSS items
      const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
      let match;
      while ((match = itemRegex.exec(xml)) && items.length < max) {
        const itemXml = match[1];
        const title = itemXml.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/)?.[1]?.trim() || '';
        const link = itemXml.match(/<link[^>]*>([^<]+)<\/link>/)?.[1]?.trim() || '';
        const description = stripHtml(itemXml.match(/<description[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/)?.[1] || '').substring(0, 500);
        const pubDate = itemXml.match(/<pubDate[^>]*>([^<]+)<\/pubDate>/)?.[1]?.trim() || '';

        if (title) items.push({ title, link, description, pubDate });
      }

      // Try Atom format if no RSS items found
      if (items.length === 0) {
        const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
        while ((match = entryRegex.exec(xml)) && items.length < max) {
          const entryXml = match[1];
          const title = entryXml.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/)?.[1]?.trim() || '';
          const link = entryXml.match(/<link[^>]*href="([^"]*)"/)?.[1] || entryXml.match(/<link[^>]*>([^<]+)<\/link>/)?.[1]?.trim() || '';
          const description = stripHtml(entryXml.match(/<summary[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/summary>/)?.[1] || entryXml.match(/<content[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/content>/)?.[1] || '').substring(0, 500);
          const pubDate = entryXml.match(/<updated[^>]*>([^<]+)<\/updated>/)?.[1]?.trim() || '';

          if (title) items.push({ title, link, description, pubDate });
        }
      }

      return {
        success: true,
        data: { url, items, count: items.length },
      };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: web.bookmark
// ---------------------------------------------------------------------------
export class WebBookmarkTool implements Tool {
  name = 'web.bookmark';
  description = 'Save a URL as a bookmark with title and tags';
  category = 'web';
  permissionLevel = PermissionLevel.LOW;

  private bookmarksPath: string;
  private bookmarks: Array<{ url: string; title: string; tags: string[]; savedAt: string }> = [];

  constructor(vaultPath: string) {
    this.bookmarksPath = path.join(vaultPath, 'Knowledge', 'bookmarks.json');
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(this.bookmarksPath)) {
        this.bookmarks = JSON.parse(fs.readFileSync(this.bookmarksPath, 'utf-8'));
      }
    } catch { this.bookmarks = []; }
  }

  private save(): void {
    const dir = path.dirname(this.bookmarksPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.bookmarksPath, JSON.stringify(this.bookmarks, null, 2), 'utf-8');
  }

  parameters = [
    { name: 'url', type: 'string' as const, description: 'URL to bookmark', required: true },
    { name: 'title', type: 'string' as const, description: 'Bookmark title', required: false },
    { name: 'tags', type: 'array' as const, description: 'Tags for the bookmark', required: false, default: [] },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const url = params.url as string;
    const tags = (params.tags as string[]) || [];
    let title = params.title as string | undefined;

    // Auto-fetch title if not provided
    if (!title) {
      try {
        const res = await fetchUrl(url, 5000);
        const titleMatch = res.body.match(/<title[^>]*>([^<]+)<\/title>/i);
        title = titleMatch?.[1]?.trim() || url;
      } catch {
        title = url;
      }
    }

    const bookmark = { url, title, tags, savedAt: new Date().toISOString() };
    this.bookmarks.push(bookmark);
    this.save();

    return { success: true, data: bookmark };
  }

  /**
   * Get all bookmarks
   */
  listBookmarks(): Array<{ url: string; title: string; tags: string[]; savedAt: string }> {
    return this.bookmarks;
  }

  /**
   * Search bookmarks
   */
  searchBookmarks(query: string): Array<{ url: string; title: string; tags: string[]; savedAt: string }> {
    const lower = query.toLowerCase();
    return this.bookmarks.filter(
      (b) => b.title.toLowerCase().includes(lower) || b.url.toLowerCase().includes(lower) || b.tags.some((t) => t.toLowerCase().includes(lower))
    );
  }
}

// Shared instance
let bookmarkTool: WebBookmarkTool | null = null;

/**
 * Create all advanced web tools
 */
export function createAdvancedWebTools(vaultPath: string): Tool[] {
  if (!bookmarkTool) bookmarkTool = new WebBookmarkTool(vaultPath);

  return [
    new WebScrapeTool(),
    new WebRssTool(),
    bookmarkTool,
  ];
}
