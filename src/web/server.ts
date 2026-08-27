// =============================================================================
// WEB SERVER
// Serves a mobile-friendly chat interface for Orbit
// =============================================================================

import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import { Orbit } from '../core/orbit';

export class WebServer {
  private server: http.Server | null = null;
  private orbit: Orbit;
  private port: number;

  constructor(orbit: Orbit, port: number = 3000) {
    this.orbit = orbit;
    this.port = port;
  }

  /**
   * Start the web server
   */
  async start(): Promise<void> {
    this.server = http.createServer((req, res) => {
      this.handleRequest(req, res);
    });

    this.server.listen(this.port, () => {
      console.log(`\n  🌐 Orbit Web UI running at:`);
      console.log(`     http://localhost:${this.port}`);
      console.log(`\n  📱 Access from your phone:`);
      console.log(`     http://<your-ip>:${this.port}`);
      console.log(`\n  Press Ctrl+C to stop.\n`);
    });
  }

  /**
   * Handle HTTP requests
   */
  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = req.url || '/';

    // API endpoints
    if (url === '/api/chat' && req.method === 'POST') {
      await this.handleChat(req, res);
      return;
    }

    if (url === '/api/status') {
      this.handleStatus(res);
      return;
    }

    if (url === '/api/tasks') {
      await this.handleTasks(res);
      return;
    }

    // Serve static files
    if (url === '/' || url === '/index.html') {
      this.serveFile(res, 'index.html', 'text/html');
      return;
    }

    if (url === '/style.css') {
      this.serveFile(res, 'style.css', 'text/css');
      return;
    }

    if (url === '/app.js') {
      this.serveFile(res, 'app.js', 'text/javascript');
      return;
    }

    // 404
    res.writeHead(404);
    res.end('Not found');
  }

  /**
   * Handle chat messages
   */
  private async handleChat(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    try {
      const body = await this.readBody(req);
      const { message } = JSON.parse(body);

      const response = await this.orbit.chat(message);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ response }));
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: msg }));
    }
  }

  /**
   * Handle status requests
   */
  private handleStatus(res: http.ServerResponse): void {
    const status = this.orbit.getStatus();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(status));
  }

  /**
   * Handle task requests
   */
  private async handleTasks(res: http.ServerResponse): Promise<void> {
    try {
      const result = await this.orbit.tools.execute('tasks.list', {});
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to load tasks' }));
    }
  }

  /**
   * Serve static files from web directory
   */
  private serveFile(res: http.ServerResponse, filename: string, contentType: string): void {
    const webDir = path.join(__dirname, 'public');
    const filePath = path.join(webDir, filename);

    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content);
    } else {
      res.writeHead(404);
      res.end('File not found');
    }
  }

  /**
   * Read request body
   */
  private readBody(req: http.IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => resolve(body));
      req.on('error', reject);
    });
  }

  /**
   * Stop the server
   */
  stop(): void {
    this.server?.close();
  }
}
