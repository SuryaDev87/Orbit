// =============================================================================
// ORBIT CONFIGURATION
// Local configuration management with .env support and secure settings
// =============================================================================

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import dotenv from 'dotenv';
import { OrbitConfig, ModelProvider } from '../core/types';

const DEFAULT_CONFIG: OrbitConfig = {
  defaultProvider: 'openai',
  defaultModel: 'gpt-4o-mini',
  apiKeys: {},
  vaultPath: '',
  memoryPath: '',
  autoApproveLow: true,
  confirmMedium: true,
  confirmHigh: true,
  verbose: false,
  theme: 'auto',
  offlineMode: false,
  enabledTools: [],
  disabledTools: [],
};

const CONFIG_DIR = path.join(os.homedir(), '.orbit');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
const ENV_FILE = path.join(CONFIG_DIR, '.env');

export class Config {
  private config: OrbitConfig;
  private configPath: string;

  constructor(configPath?: string) {
    this.configPath = configPath || CONFIG_FILE;
    this.config = { ...DEFAULT_CONFIG };
  }

  /**
   * Initialize configuration from files and environment
   */
  async init(): Promise<void> {
    // Load .env from home config dir
    if (fs.existsSync(ENV_FILE)) {
      dotenv.config({ path: ENV_FILE });
    }

    // Also load from project root if exists
    if (fs.existsSync('.env')) {
      dotenv.config();
    }

    // Load saved config
    if (fs.existsSync(this.configPath)) {
      try {
        const saved = JSON.parse(fs.readFileSync(this.configPath, 'utf-8'));
        this.config = { ...DEFAULT_CONFIG, ...saved };
      } catch (error) {
        console.warn('Warning: Could not parse config file, using defaults');
      }
    }

    // Set vault/memory paths from config or default
    if (!this.config.vaultPath) {
      // Default to orbit-memory in current directory for MVP
      this.config.vaultPath = path.resolve('orbit-memory');
    }
    if (!this.config.memoryPath) {
      this.config.memoryPath = path.join(this.config.vaultPath, 'Memory');
    }

    // Override API keys from environment
    if (process.env.OPENAI_API_KEY) {
      this.config.apiKeys.openai = process.env.OPENAI_API_KEY;
    }
    if (process.env.GEMINI_API_KEY) {
      this.config.apiKeys.gemini = process.env.GEMINI_API_KEY;
    }
    if (process.env.ANTHROPIC_API_KEY) {
      this.config.apiKeys.anthropic = process.env.ANTHROPIC_API_KEY;
    }

    // Ensure directories exist
    this.ensureDirectories();
  }

  /**
   * Get the full configuration
   */
  getAll(): OrbitConfig {
    return { ...this.config };
  }

  /**
   * Get a specific config value
   */
  get<K extends keyof OrbitConfig>(key: K): OrbitConfig[K] {
    return this.config[key];
  }

  /**
   * Set a config value
   */
  set<K extends keyof OrbitConfig>(key: K, value: OrbitConfig[K]): void {
    this.config[key] = value;
  }

  /**
   * Save configuration to file
   */
  async save(): Promise<void> {
    const dir = path.dirname(this.configPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Don't save API keys to JSON file
    const configToSave = { ...this.config };
    configToSave.apiKeys = {}; // Keys are in .env

    fs.writeFileSync(this.configPath, JSON.stringify(configToSave, null, 2), 'utf-8');
  }

  /**
   * Get API key for a provider
   */
  getApiKey(provider: ModelProvider): string | undefined {
    switch (provider) {
      case 'openai':
        return this.config.apiKeys.openai;
      case 'gemini':
        return this.config.apiKeys.gemini;
      case 'anthropic':
        return this.config.apiKeys.anthropic;
      default:
        return undefined;
    }
  }

  /**
   * Set API key for a provider (saves to .env file)
   */
  setApiKey(provider: ModelProvider, key: string): void {
    switch (provider) {
      case 'openai':
        this.config.apiKeys.openai = key;
        break;
      case 'gemini':
        this.config.apiKeys.gemini = key;
        break;
      case 'anthropic':
        this.config.apiKeys.anthropic = key;
        break;
    }

    // Update .env file
    this.updateEnvFile(provider, key);
  }

  /**
   * Update the .env file with a new API key
   */
  private updateEnvFile(provider: ModelProvider, key: string): void {
    const envKey = `${provider.toUpperCase()}_API_KEY`; // eslint-disable-line
    const dir = path.dirname(ENV_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    let content = '';
    if (fs.existsSync(ENV_FILE)) {
      content = fs.readFileSync(ENV_FILE, 'utf-8');
    }

    // Replace or add the key
    const regex = new RegExp(`^${envKey}=.*$`, 'm');
    if (regex.test(content)) {
      content = content.replace(regex, `${envKey}=${key}`);
    } else {
      content = content.trim() + `\n${envKey}=${key}\n`;
    }

    fs.writeFileSync(ENV_FILE, content, 'utf-8');
  }

  /**
   * Get vault path
   */
  getVaultPath(): string {
    return this.config.vaultPath;
  }

  /**
   * Get memory path
   */
  getMemoryPath(): string {
    return this.config.memoryPath;
  }

  /**
   * Ensure required directories exist
   */
  private ensureDirectories(): void {
    const dirs = [
      this.config.vaultPath,
      this.config.memoryPath,
      path.join(this.config.memoryPath, 'People'),
      path.join(this.config.memoryPath, 'Preferences'),
      path.join(this.config.memoryPath, 'Projects'),
      path.join(this.config.memoryPath, 'Important'),
      path.join(this.config.vaultPath, 'Tasks'),
      path.join(this.config.vaultPath, 'Knowledge'),
      path.join(this.config.vaultPath, 'Conversations'),
      path.join(this.config.vaultPath, 'System'),
    ];

    for (const dir of dirs) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
  }

  /**
   * Reset config to defaults
   */
  reset(): void {
    this.config = { ...DEFAULT_CONFIG };
  }
}
