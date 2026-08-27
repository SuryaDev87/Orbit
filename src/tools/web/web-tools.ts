// =============================================================================
// WEB TOOLS
// Tools for web search, URL fetching, and page reading
// =============================================================================

import https from 'https';
import http from 'http';
import { Tool, PermissionLevel, ToolResult } from '../../core/types';

/**
 * Helper to fetch a URL and return the response body
 */
function fetchUrl(url: string, timeout: number = 10000): Promise<{ body: string; statusCode: number; headers: Record<string, string> }> {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;

    const req = protocol.get(url, { timeout }, (res) => {
      // Handle redirects
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        fetchUrl(res.headers.location, timeout).then(resolve).catch(reject);
        return;
      }

      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        resolve({
          body,
          statusCode: res.statusCode || 200,
          headers: res.headers as Record<string, string>,
        });
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timed out'));
    });
  });
}

/**
 * Strip HTML tags and extract text content (simple)
 */
function stripHtml(html: string): string {
  // Remove scripts and styles
  let text = html.replace(/<script[\s\S]*?<\/script>/gi, '');
  text = text.replace(/<style[\s\S]*?<\/style>/gi, '');
  text = text.replace(/<nav[\s\S]*?<\/nav>/gi, '');
  text = text.replace(/<footer[\s\S]*?<\/footer>/gi, '');
  text = text.replace(/<header[\s\S]*?<\/header>/gi, '');

  // Replace block elements with newlines
  text = text.replace(/<(br|hr|p|div|h[1-6]|li|tr)[^>]*>/gi, '\n');

  // Remove remaining tags
  text = text.replace(/<[^>]+>/g, '');

  // Decode HTML entities
  text = text.replace(/&amp;/g, '&');
  text = text.replace(/&lt;/g, '<');
  text = text.replace(/&gt;/g, '>');
  text = text.replace(/&quot;/g, '"');
  text = text.replace(/&#39;/g, "'");
  text = text.replace(/&nbsp;/g, ' ');

  // Collapse whitespace
  text = text.replace(/[ \t]+/g, ' ');
  text = text.replace(/\n\s*\n/g, '\n\n');

  return text.trim();
}

/**
 * Extract title from HTML
 */
function extractTitle(html: string): string {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match?.[1]?.trim() || '';
}

/**
 * Extract meta description from HTML
 */
function extractMetaDescription(html: string): string {
  const match = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
  return match?.[1]?.trim() || '';
}

// ---------------------------------------------------------------------------
// Tool: web.search
// ---------------------------------------------------------------------------
export class WebSearchTool implements Tool {
  name = 'web.search';
  description = 'Search the web using a search engine. Returns search results with titles, URLs, and snippets.';
  category = 'web';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'query',
      type: 'string' as const,
      description: 'Search query',
      required: true,
    },
    {
      name: 'maxResults',
      type: 'number' as const,
      description: 'Maximum number of results (default: 5)',
      required: false,
      default: 5,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const query = params.query as string;
    const maxResults = (params.maxResults as number) || 5;

    try {
      // Use DuckDuckGo HTML search as a simple fallback
      const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
      const response = await fetchUrl(searchUrl, 15000);

      if (response.statusCode !== 200) {
        return { success: false, error: `Search failed with status ${response.statusCode}` };
      }

      // Parse results from DuckDuckGo HTML
      const results: Array<{ title: string; url: string; snippet: string }> = [];
      const resultRegex = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

      let match;
      while ((match = resultRegex.exec(response.body)) && results.length < maxResults) {
        const url = match[1] || '';
        const title = stripHtml(match[2] || '');
        const snippet = stripHtml(match[3] || '');

        if (title && url) {
          results.push({ title, url, snippet });
        }
      }

      // Fallback: try different regex if no results
      if (results.length === 0) {
        const linkRegex = /<a[^>]*rel="nofollow"[^>]*href="([^"]*)"[^>]*class="result__a"[^>]*>([^<]*)<\/a>/gi;
        while ((match = linkRegex.exec(response.body)) && results.length < maxResults) {
          results.push({
            title: stripHtml(match[2] || ''),
            url: match[1] || '',
            snippet: '',
          });
        }
      }

      return {
        success: true,
        data: {
          query,
          results,
          count: results.length,
          note: results.length === 0 ? 'No results found. Try web.fetch to access a specific URL.' : undefined,
        },
      };
    } catch (error) {
      return { success: false, error: `Search failed: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: web.fetch
// ---------------------------------------------------------------------------
export class WebFetchTool implements Tool {
  name = 'web.fetch';
  description = 'Fetch and extract readable text from a web page URL';
  category = 'web';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'url',
      type: 'string' as const,
      description: 'URL to fetch',
      required: true,
    },
    {
      name: 'maxChars',
      type: 'number' as const,
      description: 'Maximum characters to return (default: 5000)',
      required: false,
      default: 5000,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const url = params.url as string;
    const maxChars = (params.maxChars as number) || 5000;

    try {
      const response = await fetchUrl(url, 15000);

      if (response.statusCode !== 200) {
        return { success: false, error: `HTTP ${response.statusCode}` };
      }

      const contentType = response.headers['content-type'] || '';
      const title = extractTitle(response.body);
      const description = extractMetaDescription(response.body);
      const text = stripHtml(response.body);

      // Truncate if needed
      const truncatedText = text.length > maxChars
        ? text.substring(0, maxChars) + '\n\n[Content truncated...]'
        : text;

      return {
        success: true,
        data: {
          url,
          title,
          description,
          text: truncatedText,
          fullLength: text.length,
          contentType,
        },
      };
    } catch (error) {
      return { success: false, error: `Fetch failed: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: web.read_url
// ---------------------------------------------------------------------------
export class WebReadUrlTool implements Tool {
  name = 'web.read_url';
  description = 'Read the content of a specific URL and return a clean text version';
  category = 'web';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'url',
      type: 'string' as const,
      description: 'URL to read',
      required: true,
    },
    {
      name: 'extract',
      type: 'string' as const,
      description: 'What to extract: "text" (default), "title", "links", "all"',
      required: false,
      default: 'text',
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const url = params.url as string;
    const extract = (params.extract as string) || 'text';

    try {
      const response = await fetchUrl(url, 15000);

      if (response.statusCode !== 200) {
        return { success: false, error: `HTTP ${response.statusCode}` };
      }

      const html = response.body;
      const title = extractTitle(html);
      const description = extractMetaDescription(html);

      let data: Record<string, unknown> = { url, title, description };

      if (extract === 'title') {
        data.title = title;
      } else if (extract === 'links') {
        // Extract links
        const links: Array<{ text: string; href: string }> = [];
        const linkRegex = /<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
        let match;
        while ((match = linkRegex.exec(html)) && links.length < 50) {
          const href = match[1] || '';
          const text = stripHtml(match[2] || '').trim();
          if (text && href && !href.startsWith('#') && !href.startsWith('javascript:')) {
            links.push({ text, href });
          }
        }
        data.links = links;
        data.linkCount = links.length;
      } else if (extract === 'all') {
        data.text = stripHtml(html).substring(0, 10000);
        const links: Array<{ text: string; href: string }> = [];
        const linkRegex = /<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
        let match;
        while ((match = linkRegex.exec(html)) && links.length < 30) {
          const href = match[1] || '';
          const text = stripHtml(match[2] || '').trim();
          if (text && href && !href.startsWith('#') && !href.startsWith('javascript:')) {
            links.push({ text, href });
          }
        }
        data.links = links;
      } else {
        data.text = stripHtml(html).substring(0, 10000);
      }

      return { success: true, data };
    } catch (error) {
      return { success: false, error: `Failed to read URL: ${String(error)}` };
    }
  }
}

/**
 * Create all web tools
 */
export function createWebTools(): Tool[] {
  return [
    new WebSearchTool(),
    new WebFetchTool(),
    new WebReadUrlTool(),
  ];
}
