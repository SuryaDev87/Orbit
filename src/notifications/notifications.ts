// =============================================================================
// NOTIFICATION TOOLS
// System notifications for Orbit
// =============================================================================

import { execSync } from 'child_process';
import { Tool, PermissionLevel, ToolResult } from '../core/types';

/**
 * Send a system notification
 */
function sendNotification(title: string, body: string): boolean {
  const platform = process.platform;

  try {
    if (platform === 'win32') {
      // Windows toast notification via PowerShell
      const safeTitle = title.replace(/'/g, "''");
      const safeBody = body.replace(/'/g, "''");
      execSync(
        `powershell -Command "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null; [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null; $template = '<toast><visual><binding template=ToastGeneric><text>${safeTitle}</text><text>${safeBody}</text></binding></visual></toast>'; $xml = New-Object Windows.Data.Xml.Dom.XmlDocument; $xml.LoadXml($xml_text = $template); $toast = [Windows.UI.Notifications.ToastNotification]::new($xml); [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Orbit').Show($toast)"`,
        { windowsHide: true, stdio: 'ignore' }
      );
      return true;
    }

    if (platform === 'darwin') {
      execSync(
        `osascript -e 'display notification "${body.replace(/"/g, '\\"')}" with title "${title.replace(/"/g, '\\"')}"'`,
        { windowsHide: true, stdio: 'ignore' }
      );
      return true;
    }

    // Linux
    execSync(`notify-send "${title}" "${body}"`, { windowsHide: true, stdio: 'ignore' });
    return true;
  } catch {
    // Fallback: just print to console
    console.log(`\n🔔 ${title}: ${body}\n`);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Tool: notify.send
// ---------------------------------------------------------------------------
export class NotifySendTool implements Tool {
  name = 'notify.send';
  description = 'Send a system notification';
  category = 'notifications';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'title',
      type: 'string' as const,
      description: 'Notification title',
      required: true,
    },
    {
      name: 'body',
      type: 'string' as const,
      description: 'Notification body text',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const title = params.title as string;
    const body = params.body as string;

    const sent = sendNotification(title, body);

    return {
      success: true,
      data: { title, body, sent, platform: process.platform },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: notify.task_reminder
// ---------------------------------------------------------------------------
export class NotifyTaskReminderTool implements Tool {
  name = 'notify.task_reminder';
  description = 'Send a task reminder notification';
  category = 'notifications';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'taskTitle',
      type: 'string' as const,
      description: 'Task title to remind about',
      required: true,
    },
    {
      name: 'message',
      type: 'string' as const,
      description: 'Custom reminder message (optional)',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const taskTitle = params.taskTitle as string;
    const message = (params.message as string) || `Reminder: ${taskTitle}`;

    const sent = sendNotification('📋 Orbit Task Reminder', message);

    return {
      success: true,
      data: { taskTitle, message, sent },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: notify.status
// ---------------------------------------------------------------------------
export class NotifyStatusTool implements Tool {
  name = 'notify.status';
  description = 'Check notification system status';
  category = 'notifications';
  permissionLevel = PermissionLevel.LOW;

  parameters = [];

  async execute(): Promise<ToolResult> {
    const platform = process.platform;
    let available = false;

    try {
      if (platform === 'win32') {
        execSync('powershell -Command "Get-Command New-BurntToastNotification -ErrorAction SilentlyContinue"', {
          stdio: 'ignore', windowsHide: true,
        });
        available = true;
      } else if (platform === 'darwin') {
        execSync('which osascript', { stdio: 'ignore', windowsHide: true });
        available = true;
      } else {
        execSync('which notify-send', { stdio: 'ignore', windowsHide: true });
        available = true;
      }
    } catch {
      available = false;
    }

    return {
      success: true,
      data: {
        platform,
        notificationsAvailable: available,
        note: available ? 'System notifications available' : 'Console fallback will be used',
      },
    };
  }
}

/**
 * Create all notification tools
 */
export function createNotificationTools(): Tool[] {
  return [
    new NotifySendTool(),
    new NotifyTaskReminderTool(),
    new NotifyStatusTool(),
  ];
}
