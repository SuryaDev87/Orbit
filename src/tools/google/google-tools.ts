// =============================================================================
// GOOGLE SERVICES TOOLS
// Tools for interacting with Google services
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

// ---------------------------------------------------------------------------
// Tool: google.search
// ---------------------------------------------------------------------------
export class GoogleSearchTool implements Tool {
  name = 'google.search';
  description = 'Search Google and return results with titles, URLs, and snippets';
  category = 'google';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'query', type: 'string' as const, description: 'Search query', required: true },
    { name: 'maxResults', type: 'number' as const, description: 'Max results (default 5)', required: false, default: 5 },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const query = params.query as string;
    const max = (params.maxResults as number) || 5;

    try {
      const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
      const res = await fetchUrl(url, 15000);

      const results: Array<{ title: string; url: string; snippet: string }> = [];
      const regex = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
      let match;
      while ((match = regex.exec(res.body)) && results.length < max) {
        const title = (match[2] || '').replace(/<[^>]+>/g, '').trim();
        const snippet = (match[3] || '').replace(/<[^>]+>/g, '').trim();
        if (title) results.push({ title, url: match[1] || '', snippet });
      }

      return { success: true, data: { query, results, count: results.length } };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: google.translate
// ---------------------------------------------------------------------------
export class GoogleTranslateTool implements Tool {
  name = 'google.translate';
  description = 'Translate text between languages using Google Translate';
  category = 'google';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'text', type: 'string' as const, description: 'Text to translate', required: true },
    { name: 'targetLang', type: 'string' as const, description: 'Target language code (e.g., "es", "fr", "de")', required: true },
    { name: 'sourceLang', type: 'string' as const, description: 'Source language code (auto-detect if omitted)', required: false, default: 'auto' },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const text = params.text as string;
    const target = params.targetLang as string;
    const source = (params.sourceLang as string) || 'auto';

    try {
      // Use Google Translate unofficial API
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${source}&tl=${target}&dt=t&q=${encodeURIComponent(text)}`;
      const res = await fetchUrl(url, 10000);

      if (res.statusCode !== 200) {
        return { success: false, error: `Translation failed (HTTP ${res.statusCode})` };
      }

      const data = JSON.parse(res.body);
      const translated = data[0]?.map((s: any[]) => s[0]).join('') || '';

      return {
        success: true,
        data: {
          original: text,
          translated,
          sourceLang: data[2] || source,
          targetLang: target,
        },
      };
    } catch (error) {
      return { success: false, error: `Translation failed: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: google.news
// ---------------------------------------------------------------------------
export class GoogleNewsTool implements Tool {
  name = 'google.news';
  description = 'Search for recent news articles';
  category = 'google';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'query', type: 'string' as const, description: 'News search query', required: true },
    { name: 'maxResults', type: 'number' as const, description: 'Max results (default 5)', required: false, default: 5 },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const query = params.query as string;
    const max = (params.maxResults as number) || 5;

    try {
      const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&iar=news&ia=news`;
      const res = await fetchUrl(url, 15000);

      const results: Array<{ title: string; url: string; snippet: string; source: string }> = [];
      // Parse news results
      const regex = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
      let match;
      while ((match = regex.exec(res.body)) && results.length < max) {
        const title = (match[2] || '').replace(/<[^>]+>/g, '').trim();
        if (title) results.push({ title, url: match[1] || '', snippet: '', source: 'web' });
      }

      return { success: true, data: { query, results, count: results.length } };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: google.suggest
// ---------------------------------------------------------------------------
export class GoogleSuggestTool implements Tool {
  name = 'google.suggest';
  description = 'Get autocomplete suggestions for a search query';
  category = 'google';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    { name: 'query', type: 'string' as const, description: 'Partial search query', required: true },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const query = params.query as string;

    try {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(query)}`;
      const res = await fetchUrl(url, 5000);

      if (res.statusCode !== 200) {
        return { success: false, error: `Suggest failed (HTTP ${res.statusCode})` };
      }

      const data = JSON.parse(res.body);
      const suggestions = data[1] || [];

      return { success: true, data: { query, suggestions } };
    } catch (error) {
      return { success: false, error: String(error) };
    }
  }
}

/**
 * Create all Google tools
 */
export function createGoogleTools(): Tool[] {
  return [
    new GoogleSearchTool(),
    new GoogleTranslateTool(),
    new GoogleNewsTool(),
    new GoogleSuggestTool(),
  ];
}
