// =============================================================================
// ORBIT PERMISSION SYSTEM
// Controls tool execution safety with configurable permission levels
// =============================================================================

import * as readline from 'readline';
import {
  PermissionLevel,
  ToolDefinition,
  AuditEntry,
} from './types';

export interface PermissionConfig {
  autoApproveLow: boolean;
  confirmMedium: boolean;
  confirmHigh: boolean;
}

export class PermissionSystem {
  private config: PermissionConfig;
  private auditLog: AuditEntry[] = [];
  private trustedTools: Set<string> = new Set();

  constructor(config?: Partial<PermissionConfig>) {
    this.config = {
      autoApproveLow: true,
      confirmMedium: true,
      confirmHigh: true,
      ...config,
    };
  }

  /**
   * Check if a tool execution is allowed
   */
  async checkPermission(tool: ToolDefinition): Promise<boolean> {
    const level = tool.permissionLevel;

    // Auto-approve LOW if configured
    if (level === PermissionLevel.LOW && this.config.autoApproveLow) {
      this.logAudit(tool.name, 'success');
      return true;
    }

    // Check trusted tools
    if (this.trustedTools.has(tool.name)) {
      this.logAudit(tool.name, 'success');
      return true;
    }

    // For HIGH, always confirm
    if (level === PermissionLevel.HIGH && this.config.confirmHigh) {
      return this.requestConfirmation(tool, '⚠️  HIGH risk action');
    }

    // For MEDIUM, confirm if configured
    if (level === PermissionLevel.MEDIUM && this.config.confirmMedium) {
      return this.requestConfirmation(tool, '🟡 Medium risk action');
    }

    // Auto-approve if not configured to confirm
    this.logAudit(tool.name, 'success');
    return true;
  }

  /**
   * Request user confirmation via CLI
   */
  private async requestConfirmation(tool: ToolDefinition, prefix: string): Promise<boolean> {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    return new Promise((resolve) => {
      const question = `\n${prefix}\n  Tool: ${tool.name}\n  Description: ${tool.description}\n  Permission: ${tool.permissionLevel}\n\n  Allow execution? (y/N): `;

      rl.question(question, (answer: string) => {
        rl.close();
        const allowed = answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes';
        this.logAudit(tool.name, allowed ? 'success' : 'denied');
        resolve(allowed);
      });
    });
  }

  /**
   * Mark a tool as trusted (auto-approves)
   */
  trustTool(toolName: string): void {
    this.trustedTools.add(toolName);
  }

  /**
   * Remove a tool from trusted list
   */
  untrustTool(toolName: string): void {
    this.trustedTools.delete(toolName);
  }

  /**
   * Update permission configuration
   */
  updateConfig(config: Partial<PermissionConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current config
   */
  getConfig(): PermissionConfig {
    return { ...this.config };
  }

  /**
   * Log an audit entry
   */
  private logAudit(toolName: string, result: 'success' | 'error' | 'denied'): void {
    this.auditLog.push({
      timestamp: new Date(),
      action: 'tool_execute',
      tool: toolName,
      result,
    });
  }

  /**
   * Get audit log
   */
  getAuditLog(count: number = 100): AuditEntry[] {
    return this.auditLog.slice(-count);
  }

  /**
   * Get audit log for a specific tool
   */
  getAuditLogForTool(toolName: string, count: number = 50): AuditEntry[] {
    return this.auditLog
      .filter((e) => e.tool === toolName)
      .slice(-count);
  }

  /**
   * Clear audit log
   */
  clearAuditLog(): void {
    this.auditLog = [];
  }
}
