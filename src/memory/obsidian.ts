// =============================================================================
// OBSIDIAN MEMORY
// Primary human-readable memory system using Markdown files
// =============================================================================

import * as fs from 'fs';
import * as path from 'path';
import {
  MemoryNote,
  MemorySearchResult,
} from '../core/types';

export interface ObsidianConfig {
  vaultPath: string;
  memoryPath: string;
}

export class ObsidianMemory {
  private vaultPath: string;
  private memoryPath: string;

  constructor(config: ObsidianConfig) {
    this.vaultPath = config.vaultPath;
    this.memoryPath = config.memoryPath;
  }

  /**
   * Read a note by path (relative to vault)
   */
  readNote(relativePath: string): MemoryNote | null {
    const fullPath = path.join(this.vaultPath, relativePath);

    if (!fs.existsSync(fullPath)) {
      return null;
    }

    const content = fs.readFileSync(fullPath, 'utf-8');
    const stats = fs.statSync(fullPath);

    return this.parseNote(fullPath, content, stats.mtime);
  }

  /**
   * Create a new note
   */
  createNote(
    relativePath: string,
    content: string,
    tags: string[] = []
  ): MemoryNote {
    const fullPath = path.join(this.vaultPath, relativePath);
    const dir = path.dirname(fullPath);

    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Build the note content with YAML frontmatter
    const frontmatter = this.buildFrontmatter(tags);
    const fullContent = frontmatter + '\n' + content;

    fs.writeFileSync(fullPath, fullContent, 'utf-8');

    const stats = fs.statSync(fullPath);
    return this.parseNote(fullPath, fullContent, stats.mtime);
  }

  /**
   * Update an existing note
   */
  updateNote(relativePath: string, content: string): MemoryNote | null {
    const fullPath = path.join(this.vaultPath, relativePath);

    if (!fs.existsSync(fullPath)) {
      return null;
    }

    // Preserve existing frontmatter
    const existing = fs.readFileSync(fullPath, 'utf-8');
    const frontmatterMatch = existing.match(/^---\n[\s\S]*?\n---\n/);
    const frontmatter = frontmatterMatch ? frontmatterMatch[0] : '';

    const fullContent = frontmatter + content;
    fs.writeFileSync(fullPath, fullContent, 'utf-8');

    const stats = fs.statSync(fullPath);
    return this.parseNote(fullPath, fullContent, stats.mtime);
  }

  /**
   * Delete a note
   */
  deleteNote(relativePath: string): boolean {
    const fullPath = path.join(this.vaultPath, relativePath);

    if (!fs.existsSync(fullPath)) {
      return false;
    }

    fs.unlinkSync(fullPath);
    return true;
  }

  /**
   * Search notes by query string
   */
  search(query: string, maxResults: number = 10): MemorySearchResult[] {
    const results: MemorySearchResult[] = [];
    const lowerQuery = query.toLowerCase();

    this.walkDirectory(this.memoryPath, (filePath, content) => {
      const lowerContent = content.toLowerCase();

      if (lowerContent.includes(lowerQuery)) {
        // Calculate a simple relevance score
        const occurrences = (lowerContent.match(new RegExp(lowerQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
        const score = Math.min(occurrences / 10, 1.0);

        // Extract snippet around first match
        const index = lowerContent.indexOf(lowerQuery);
        const start = Math.max(0, index - 100);
        const end = Math.min(content.length, index + query.length + 100);
        const snippet = (start > 0 ? '...' : '') +
          content.substring(start, end).trim() +
          (end < content.length ? '...' : '');

        const relativePath = path.relative(this.vaultPath, filePath);
        const note = this.parseNote(filePath, content, fs.statSync(filePath).mtime);

        results.push({ note, score, snippet });
      }
    });

    // Sort by score descending
    results.sort((a, b) => b.score - a.score);

    return results.slice(0, maxResults);
  }

  /**
   * Search by tags
   */
  searchByTag(tag: string, maxResults: number = 10): MemoryNote[] {
    const results: MemoryNote[] = [];

    this.walkDirectory(this.memoryPath, (filePath, content) => {
      const note = this.parseNote(filePath, content, fs.statSync(filePath).mtime);
      if (note.tags.includes(tag)) {
        results.push(note);
      }
    });

    return results.slice(0, maxResults);
  }

  /**
   * Get all notes in a directory
   */
  listNotes(subDir: string = ''): MemoryNote[] {
    const dirPath = subDir
      ? path.join(this.memoryPath, subDir)
      : this.memoryPath;

    if (!fs.existsSync(dirPath)) {
      return [];
    }

    const notes: MemoryNote[] = [];
    this.walkDirectory(dirPath, (filePath, content) => {
      const note = this.parseNote(filePath, content, fs.statSync(filePath).mtime);
      notes.push(note);
    });

    return notes;
  }

  /**
   * Get all tags used in the vault
   */
  getAllTags(): string[] {
    const tags = new Set<string>();

    this.walkDirectory(this.memoryPath, (_filePath, content) => {
      const tagMatches = content.match(/#([a-zA-Z][a-zA-Z0-9_-]*)/g);
      if (tagMatches) {
        tagMatches.forEach((tag) => tags.add(tag.substring(1)));
      }
    });

    return Array.from(tags).sort();
  }

  /**
   * Create a note from user memory (high-level API)
   */
  remember(key: string, content: string, tags: string[] = ['memory']): MemoryNote {
    const safeName = key.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const relativePath = `Memory/Important/${safeName}.md`;

    return this.createNote(relativePath, `# ${key}\n\n${content}`, tags);
  }

  /**
   * Retrieve a memory by key
   */
  recall(key: string): MemoryNote | null {
    const safeName = key.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const relativePath = `Memory/Important/${safeName}.md`;

    return this.readNote(relativePath);
  }

  /**
   * Store a project note
   */
  storeProject(name: string, details: string, tags: string[] = ['project']): MemoryNote {
    const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const relativePath = `Memory/Projects/${safeName}.md`;

    return this.createNote(relativePath, `# ${name}\n\n${details}`, tags);
  }

  /**
   * Store a preference
   */
  storePreference(key: string, value: string): MemoryNote {
    const safeName = key.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    const relativePath = `Memory/Preferences/${safeName}.md`;

    return this.createNote(relativePath, `# Preference: ${key}\n\n${value}`, ['preference']);
  }

  /**
   * Get vault statistics
   */
  getStats(): { totalNotes: number; totalSize: number; tags: number } {
    let totalNotes = 0;
    let totalSize = 0;

    this.walkDirectory(this.memoryPath, (filePath) => {
      totalNotes++;
      totalSize += fs.statSync(filePath).size;
    });

    return {
      totalNotes,
      totalSize,
      tags: this.getAllTags().length,
    };
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  /**
   * Parse a markdown file into a MemoryNote
   */
  private parseNote(filePath: string, content: string, modified: Date): MemoryNote {
    const relativePath = path.relative(this.vaultPath, filePath);
    const title = path.basename(filePath, '.md');

    // Extract YAML frontmatter
    const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    let tags: string[] = [];
    let metadata: Record<string, unknown> = {};
    let bodyContent = content;

    if (frontmatterMatch) {
      const frontmatter = frontmatterMatch[1];
      bodyContent = frontmatterMatch[2];

      // Parse simple YAML (tags, etc.)
      const tagMatch = frontmatter.match(/tags:\s*\n((?:\s*-\s*.+\n?)*)/);
      if (tagMatch) {
        tags = tagMatch[1]
          .split('\n')
          .map((line) => line.replace(/^\s*-\s*/, '').trim())
          .filter(Boolean);
      }
    }

    // Extract wiki-style links [[Link]]
    const links = (bodyContent.match(/\[\[([^\]]+)\]\]/g) || []).map((link) =>
      link.substring(2, link.length - 2)
    );

    // Also extract #tags from content
    const inlineTags = (bodyContent.match(/#([a-zA-Z][a-zA-Z0-9_-]*)/g) || []).map((tag) =>
      tag.substring(1)
    );
    tags = [...new Set([...tags, ...inlineTags])];

    return {
      path: relativePath,
      title,
      content: bodyContent.trim(),
      tags,
      links,
      created: modified, // Using mtime as approximation
      modified,
      metadata,
    };
  }

  /**
   * Build YAML frontmatter
   */
  private buildFrontmatter(tags: string[]): string {
    if (tags.length === 0) return '';
    return `---\ntags:\n${tags.map((t) => `  - ${t}`).join('\n')}\n---`;
  }

  /**
   * Recursively walk a directory and process .md files
   */
  private walkDirectory(dir: string, callback: (filePath: string, content: string) => void): void {
    if (!fs.existsSync(dir)) return;

    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        this.walkDirectory(fullPath, callback);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const content = fs.readFileSync(fullPath, 'utf-8');
        callback(fullPath, content);
      }
    }
  }
}
