// =============================================================================
// VOICE INTERFACE
// Speech-to-text and text-to-speech for Orbit
// Uses platform-native APIs where possible, falls back to available tools
// =============================================================================

import { execSync, exec } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { Tool, PermissionLevel, ToolResult } from '../core/types';

/**
 * Voice configuration
 */
export interface VoiceConfig {
  enabled: boolean;
  sttEngine: 'whisper' | 'google' | 'windows' | 'macos' | 'none';
  ttsEngine: 'edge-tts' | 'google' | 'windows' | 'macos' | 'none';
  voice?: string;
  language: string;
}

/**
 * Detect available voice engines on the system
 */
export function detectVoiceEngines(): { stt: string[]; tts: string[] } {
  const platform = process.platform;
  const stt: string[] = [];
  const tts: string[] = [];

  // Check for whisper (Python)
  try {
    execSync('python -c "import whisper"', { stdio: 'ignore', windowsHide: true });
    stt.push('whisper');
  } catch { /* not available */ }

  // Check for edge-tts (Python)
  try {
    execSync('pip show edge-tts', { stdio: 'ignore', windowsHide: true });
    tts.push('edge-tts');
  } catch { /* not available */ }

  // Platform-native engines
  if (platform === 'win32') {
    tts.push('windows'); // Windows SAPI
    stt.push('windows'); // Windows Speech Recognition
  } else if (platform === 'darwin') {
    tts.push('macos'); // macOS say command
    stt.push('macos'); // macOS dictation
  }

  // Google TTS (always available via web)
  tts.push('google');

  return { stt, tts };
}

/**
 * Text-to-speech using available engine
 */
export async function textToSpeech(
  text: string,
  config: VoiceConfig,
  outputPath?: string
): Promise<{ success: boolean; audioPath?: string; error?: string }> {
  const engine = config.ttsEngine;

  if (engine === 'none') {
    return { success: false, error: 'TTS not configured' };
  }

  const outFile = outputPath || path.join(os.tmpdir(), `orbit-tts-${Date.now()}.mp3`);

  try {
    if (engine === 'windows') {
      // Use Windows PowerShell SAPI
      const safeText = text.replace(/'/g, "''").replace(/"/g, '""');
      execSync(
        `powershell -Command "Add-Type -AssemblyName System.Speech; $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer; $synth.Speak('${safeText}')"`,
        { windowsHide: true, timeout: 30000 }
      );
      return { success: true };
    }

    if (engine === 'macos') {
      execSync(`say "${text.replace(/"/g, '\\"')}"`, { windowsHide: true, timeout: 30000 });
      return { success: true };
    }

    if (engine === 'edge-tts') {
      const voice = config.voice || 'en-US-AriaNeural';
      execSync(
        `edge-tts --voice "${voice}" --text "${text.replace(/"/g, '\\"')}" --write-media "${outFile}"`,
        { windowsHide: true, timeout: 30000 }
      );
      return { success: true, audioPath: outFile };
    }

    if (engine === 'google') {
      // Use Google Translate TTS (unofficial, simple)
      const encoded = encodeURIComponent(text);
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encoded}&tl=${config.language}&client=tw-ob`;
      return { success: false, error: 'Google TTS requires web fetch. Use web.fetch tool.' };
    }

    return { success: false, error: `Unknown TTS engine: ${engine}` };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

/**
 * Speech-to-text using available engine
 */
export async function speechToText(
  audioPath: string,
  config: VoiceConfig
): Promise<{ success: boolean; text?: string; error?: string }> {
  const engine = config.sttEngine;

  if (engine === 'none') {
    return { success: false, error: 'STT not configured' };
  }

  if (!fs.existsSync(audioPath)) {
    return { success: false, error: `Audio file not found: ${audioPath}` };
  }

  try {
    if (engine === 'whisper') {
      const result = execSync(
        `python -c "import whisper; model = whisper.load_model('base'); result = model.transcribe('${audioPath.replace(/\\/g, '\\\\')}'); print(result['text'])"`,
        { encoding: 'utf-8', windowsHide: true, timeout: 60000 }
      );
      return { success: true, text: result.trim() };
    }

    if (engine === 'windows') {
      // Windows Speech Recognition - would need COM automation
      return { success: false, error: 'Windows STT requires COM automation (not yet implemented)' };
    }

    if (engine === 'macos') {
      // macOS dictation
      return { success: false, error: 'macOS STT requires Accessibility permissions' };
    }

    return { success: false, error: `Unknown STT engine: ${engine}` };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

// ---------------------------------------------------------------------------
// Tool: voice.speak
// ---------------------------------------------------------------------------
export class VoiceSpeakTool implements Tool {
  name = 'voice.speak';
  description = 'Convert text to speech and play it';
  category = 'voice';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'text',
      type: 'string' as const,
      description: 'Text to speak',
      required: true,
    },
    {
      name: 'voice',
      type: 'string' as const,
      description: 'Voice name (optional)',
      required: false,
    },
  ];

  private config: VoiceConfig;

  constructor(config: VoiceConfig) {
    this.config = config;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const text = params.text as string;
    const voiceConfig = { ...this.config };
    if (params.voice) voiceConfig.voice = params.voice as string;

    const result = await textToSpeech(text, voiceConfig);

    return {
      success: result.success,
      data: { text, spoken: result.success },
      error: result.error,
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: voice.listen
// ---------------------------------------------------------------------------
export class VoiceListenTool implements Tool {
  name = 'voice.listen';
  description = 'Listen for voice input and convert to text (requires audio recording)';
  category = 'voice';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'audioPath',
      type: 'string' as const,
      description: 'Path to audio file to transcribe',
      required: true,
    },
  ];

  private config: VoiceConfig;

  constructor(config: VoiceConfig) {
    this.config = config;
  }

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const audioPath = params.audioPath as string;
    const result = await speechToText(audioPath, this.config);

    return {
      success: result.success,
      data: { text: result.text },
      error: result.error,
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: voice.status
// ---------------------------------------------------------------------------
export class VoiceStatusTool implements Tool {
  name = 'voice.status';
  description = 'Check available voice engines and configuration';
  category = 'voice';
  permissionLevel = PermissionLevel.LOW;

  parameters = [];

  private config: VoiceConfig;

  constructor(config: VoiceConfig) {
    this.config = config;
  }

  async execute(): Promise<ToolResult> {
    const engines = detectVoiceEngines();

    return {
      success: true,
      data: {
        config: this.config,
        available: engines,
        sttReady: engines.stt.includes(this.config.sttEngine),
        ttsReady: engines.tts.includes(this.config.ttsEngine),
      },
    };
  }
}

/**
 * Create all voice tools
 */
export function createVoiceTools(config: VoiceConfig): Tool[] {
  return [
    new VoiceSpeakTool(config),
    new VoiceListenTool(config),
    new VoiceStatusTool(config),
  ];
}
