// =============================================================================
// ANDROID TOOLS
// Tool abstractions for Android device interaction
// These are the interfaces; actual implementation requires the Android client
// =============================================================================

import { Tool, PermissionLevel, ToolResult } from '../core/types';

/**
 * Android tool base - provides common functionality for Android tools
 * Note: Actual Android tools require the Orbit Android client to be running
 * and connected via the cross-device communication layer
 */
abstract class AndroidToolBase implements Tool {
  abstract name: string;
  abstract description: string;
  category = 'android';
  abstract permissionLevel: PermissionLevel;
  abstract parameters: Tool['parameters'];
  abstract execute(params: Record<string, unknown>): Promise<ToolResult>;

  /**
   * Check if Android client is connected
   */
  protected async checkAndroidConnection(): Promise<boolean> {
    // In the future, this will check if the Android client is connected
    // via WebSocket or other communication channel
    return false;
  }

  protected notConnected(): ToolResult {
    return {
      success: false,
      error: 'Android client not connected. Install Orbit on your Android device and connect it to use Android tools.',
      data: {
        requiredAction: 'Install Orbit Android client and establish connection',
        alternative: 'Use browser.open to open apps on Android via deep links',
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: android.open_app
// ---------------------------------------------------------------------------
export class AndroidOpenAppTool extends AndroidToolBase {
  name = 'android.open_app';
  description = 'Open an app on the connected Android device';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'packageName',
      type: 'string' as const,
      description: 'Android package name (e.g., "com.whatsapp") or common name',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    if (!await this.checkAndroidConnection()) {
      return this.notConnected();
    }
    // Future: Send command to Android client
    return { success: true, data: { packageName: params.packageName } };
  }
}

// ---------------------------------------------------------------------------
// Tool: android.send_sms
// ---------------------------------------------------------------------------
export class AndroidSendSmsTool extends AndroidToolBase {
  name = 'android.send_sms';
  description = 'Send an SMS message from the Android device';
  permissionLevel = PermissionLevel.HIGH;

  parameters = [
    {
      name: 'phoneNumber',
      type: 'string' as const,
      description: 'Phone number to send SMS to',
      required: true,
    },
    {
      name: 'message',
      type: 'string' as const,
      description: 'SMS message content',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    if (!await this.checkAndroidConnection()) {
      return this.notConnected();
    }
    return {
      success: true,
      data: {
        phoneNumber: params.phoneNumber,
        message: params.message,
        note: 'Requires Android client connection and SMS permission',
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: android.make_call
// ---------------------------------------------------------------------------
export class AndroidMakeCallTool extends AndroidToolBase {
  name = 'android.make_call';
  description = 'Initiate a phone call on the Android device';
  permissionLevel = PermissionLevel.HIGH;

  parameters = [
    {
      name: 'phoneNumber',
      type: 'string' as const,
      description: 'Phone number to call',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    if (!await this.checkAndroidConnection()) {
      return this.notConnected();
    }
    return {
      success: true,
      data: {
        phoneNumber: params.phoneNumber,
        note: 'Requires Android client connection and CALL_PHONE permission',
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: android.get_contacts
// ---------------------------------------------------------------------------
export class AndroidGetContactsTool extends AndroidToolBase {
  name = 'android.get_contacts';
  description = 'Get contacts from the Android device';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'query',
      type: 'string' as const,
      description: 'Search query to filter contacts',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    if (!await this.checkAndroidConnection()) {
      return this.notConnected();
    }
    return {
      success: true,
      data: {
        query: params.query,
        note: 'Requires Android client connection and READ_CONTACTS permission',
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: android.get_notifications
// ---------------------------------------------------------------------------
export class AndroidGetNotificationsTool extends AndroidToolBase {
  name = 'android.get_notifications';
  description = 'Get recent notifications from the Android device';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [];

  async execute(): Promise<ToolResult> {
    if (!await this.checkAndroidConnection()) {
      return this.notConnected();
    }
    return {
      success: true,
      data: {
        note: 'Requires Android client connection and notification listener permission',
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: android.open_settings
// ---------------------------------------------------------------------------
export class AndroidOpenSettingsTool extends AndroidToolBase {
  name = 'android.open_settings';
  description = 'Open Android system settings';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'setting',
      type: 'string' as const,
      description: 'Specific setting to open (wifi, bluetooth, display, etc.)',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    if (!await this.checkAndroidConnection()) {
      return this.notConnected();
    }
    return {
      success: true,
      data: { setting: params.setting || 'main' },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: android.get_location
// ---------------------------------------------------------------------------
export class AndroidGetLocationTool extends AndroidToolBase {
  name = 'android.get_location';
  description = 'Get the current GPS location from the Android device';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [];

  async execute(): Promise<ToolResult> {
    if (!await this.checkAndroidConnection()) {
      return this.notConnected();
    }
    return {
      success: true,
      data: {
        note: 'Requires Android client connection and ACCESS_FINE_LOCATION permission',
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: android.take_photo
// ---------------------------------------------------------------------------
export class AndroidTakePhotoTool extends AndroidToolBase {
  name = 'android.take_photo';
  description = 'Take a photo using the Android device camera';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'camera',
      type: 'string' as const,
      description: 'Camera to use: front or back (default: back)',
      required: false,
      default: 'back',
      enum: ['front', 'back'],
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    if (!await this.checkAndroidConnection()) {
      return this.notConnected();
    }
    return {
      success: true,
      data: {
        camera: params.camera || 'back',
        note: 'Requires Android client connection and CAMERA permission',
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Tool: android.set_alarm
// ---------------------------------------------------------------------------
export class AndroidSetAlarmTool extends AndroidToolBase {
  name = 'android.set_alarm';
  description = 'Set an alarm on the Android device';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'time',
      type: 'string' as const,
      description: 'Alarm time in HH:MM format (24h)',
      required: true,
    },
    {
      name: 'label',
      type: 'string' as const,
      description: 'Alarm label',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    if (!await this.checkAndroidConnection()) {
      return this.notConnected();
    }
    return {
      success: true,
      data: {
        time: params.time,
        label: params.label,
        note: 'Requires Android client connection',
      },
    };
  }
}

/**
 * Create all Android tools
 */
export function createAndroidTools(): Tool[] {
  return [
    new AndroidOpenAppTool(),
    new AndroidSendSmsTool(),
    new AndroidMakeCallTool(),
    new AndroidGetContactsTool(),
    new AndroidGetNotificationsTool(),
    new AndroidOpenSettingsTool(),
    new AndroidGetLocationTool(),
    new AndroidTakePhotoTool(),
    new AndroidSetAlarmTool(),
  ];
}
