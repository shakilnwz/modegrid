export type DeviceCategory = 'phone' | 'tablet' | 'laptop' | 'desktop';

export type InputMode = 'touch' | 'mouse';

export type FrameStyle =
  | 'phone-island'
  | 'phone-classic'
  | 'tablet'
  | 'laptop'
  | 'desktop';

export interface DeviceSpec {
  id: string;
  name: string;
  category: DeviceCategory;
  width: number;
  height: number;
  frameStyle: FrameStyle;
  custom?: boolean;
}

export interface ActiveDevice {
  instanceId: string;
  deviceId: string;
  rotated: boolean;
  customWidth?: number;
  customHeight?: number;
  inputMode?: InputMode;
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  mode: 'single' | 'multi';
  deviceIds: string[];
}

export interface FrameChromeDimensions {
  top: number;
  right: number;
  bottom: number;
  left: number;
  chinHeight: number;
  outerRadius: number;
  innerRadius: number;
}

export const DEVICE_CATALOG: DeviceSpec[] = [
  // Phones
  {
    id: 'iphone-16-pro',
    name: 'iPhone 16 Pro',
    category: 'phone',
    width: 393,
    height: 852,
    frameStyle: 'phone-island',
  },
  {
    id: 'iphone-16-pro-max',
    name: 'iPhone 16 Pro Max',
    category: 'phone',
    width: 430,
    height: 932,
    frameStyle: 'phone-island',
  },
  {
    id: 'iphone-15',
    name: 'iPhone 15',
    category: 'phone',
    width: 390,
    height: 844,
    frameStyle: 'phone-island',
  },
  {
    id: 'iphone-13-mini',
    name: 'iPhone 13 Mini',
    category: 'phone',
    width: 375,
    height: 812,
    frameStyle: 'phone-island',
  },
  {
    id: 'iphone-se',
    name: 'iPhone SE',
    category: 'phone',
    width: 375,
    height: 667,
    frameStyle: 'phone-classic',
  },
  {
    id: 'pixel-9',
    name: 'Pixel 9',
    category: 'phone',
    width: 412,
    height: 915,
    frameStyle: 'phone-island',
  },
  {
    id: 'pixel-5',
    name: 'Pixel 5',
    category: 'phone',
    width: 393,
    height: 851,
    frameStyle: 'phone-island',
  },
  {
    id: 'galaxy-s24',
    name: 'Galaxy S24',
    category: 'phone',
    width: 360,
    height: 780,
    frameStyle: 'phone-island',
  },
  {
    id: 'galaxy-z-fold-5',
    name: 'Galaxy Z Fold 5',
    category: 'phone',
    width: 344,
    height: 882,
    frameStyle: 'phone-island',
  },
  {
    id: 'compact-320',
    name: 'Compact 320',
    category: 'phone',
    width: 320,
    height: 568,
    frameStyle: 'phone-classic',
  },

  // Tablets
  {
    id: 'ipad-mini',
    name: 'iPad Mini',
    category: 'tablet',
    width: 744,
    height: 1133,
    frameStyle: 'tablet',
  },
  {
    id: 'ipad-air',
    name: 'iPad Air 11"',
    category: 'tablet',
    width: 820,
    height: 1180,
    frameStyle: 'tablet',
  },
  {
    id: 'ipad-pro-13',
    name: 'iPad Pro 13"',
    category: 'tablet',
    width: 1032,
    height: 1376,
    frameStyle: 'tablet',
  },
  {
    id: 'galaxy-tab-s9',
    name: 'Galaxy Tab S9',
    category: 'tablet',
    width: 800,
    height: 1280,
    frameStyle: 'tablet',
  },
  {
    id: 'surface-pro-7',
    name: 'Surface Pro 7',
    category: 'tablet',
    width: 912,
    height: 1368,
    frameStyle: 'tablet',
  },

  // Laptops & Desktop
  {
    id: 'laptop-1366',
    name: 'Laptop 1366',
    category: 'laptop',
    width: 1366,
    height: 768,
    frameStyle: 'laptop',
  },
  {
    id: 'macbook-air-13',
    name: 'MacBook Air 13"',
    category: 'laptop',
    width: 1280,
    height: 832,
    frameStyle: 'laptop',
  },
  {
    id: 'macbook-air-15',
    name: 'MacBook Air 15"',
    category: 'laptop',
    width: 1440,
    height: 900,
    frameStyle: 'laptop',
  },
  {
    id: 'macbook-pro-14',
    name: 'MacBook Pro 14"',
    category: 'laptop',
    width: 1512,
    height: 982,
    frameStyle: 'laptop',
  },
  {
    id: 'macbook-pro-16',
    name: 'MacBook Pro 16"',
    category: 'laptop',
    width: 1728,
    height: 1117,
    frameStyle: 'laptop',
  },
  {
    id: 'desktop-1080p',
    name: 'Desktop 1080p',
    category: 'desktop',
    width: 1920,
    height: 1080,
    frameStyle: 'desktop',
  },
  {
    id: 'desktop-1440p',
    name: 'Desktop 1440p',
    category: 'desktop',
    width: 2560,
    height: 1440,
    frameStyle: 'desktop',
  },
];

export const PRESETS: Preset[] = [
  {
    id: 'phone-laptop',
    name: 'Phone + Laptop',
    description: 'iPhone 16 Pro & MacBook Air 13"',
    mode: 'multi',
    deviceIds: ['iphone-16-pro', 'macbook-air-13'],
  },
  {
    id: 'responsive-trio',
    name: 'Responsive Trio',
    description: 'Phone, Tablet & MacBook Pro 14"',
    mode: 'multi',
    deviceIds: ['iphone-16-pro', 'ipad-air', 'macbook-pro-14'],
  },
  {
    id: 'mobile-pair',
    name: 'Mobile Pair',
    description: 'iPhone SE & iPhone 16 Pro Max',
    mode: 'multi',
    deviceIds: ['iphone-se', 'iphone-16-pro-max'],
  },
  {
    id: 'single-phone',
    name: 'Single Phone',
    description: 'Focused iPhone 16 Pro viewport',
    mode: 'single',
    deviceIds: ['iphone-16-pro'],
  },
];

export function findDeviceSpec(
  deviceId: string,
  customDevices: DeviceSpec[] = []
): DeviceSpec | undefined {
  return (
    DEVICE_CATALOG.find((item) => item.id === deviceId) ??
    customDevices.find((item) => item.id === deviceId)
  );
}

export function getEffectiveDimensions(
  device: DeviceSpec,
  active: ActiveDevice
): { width: number; height: number } {
  const baseWidth = active.customWidth ?? device.width;
  const baseHeight = active.customHeight ?? device.height;

  if (active.rotated) {
    return { width: baseHeight, height: baseWidth };
  }
  return { width: baseWidth, height: baseHeight };
}

let instanceCounter = 0;

export function createActiveDevice(deviceId: string): ActiveDevice {
  instanceCounter += 1;
  return {
    instanceId: `${deviceId}-${Date.now().toString(36)}-${instanceCounter}`,
    deviceId,
    rotated: false,
  };
}

export function defaultFrameStyleForCategory(category: DeviceCategory): FrameStyle {
  switch (category) {
    case 'phone':
      return 'phone-island';
    case 'tablet':
      return 'tablet';
    case 'laptop':
      return 'laptop';
    case 'desktop':
      return 'desktop';
  }
}

export function defaultInputModeForCategory(category: DeviceCategory): InputMode {
  return category === 'phone' || category === 'tablet' ? 'touch' : 'mouse';
}

export function getEffectiveInputMode(device: DeviceSpec, active: ActiveDevice): InputMode {
  if (active.inputMode === 'touch' || active.inputMode === 'mouse') {
    return active.inputMode;
  }
  return defaultInputModeForCategory(device.category);
}

export function getFrameChromeDimensions(
  frameStyle: FrameStyle,
  showFrames: boolean
): FrameChromeDimensions {
  if (!showFrames) {
    return {
      top: 1,
      right: 1,
      bottom: 1,
      left: 1,
      chinHeight: 0,
      outerRadius: 12,
      innerRadius: 11,
    };
  }

  switch (frameStyle) {
    case 'phone-island':
      return {
        top: 16,
        right: 12,
        bottom: 16,
        left: 12,
        chinHeight: 0,
        outerRadius: 46,
        innerRadius: 34,
      };
    case 'phone-classic':
      return {
        top: 44,
        right: 12,
        bottom: 48,
        left: 12,
        chinHeight: 0,
        outerRadius: 38,
        innerRadius: 6,
      };
    case 'tablet':
      return {
        top: 20,
        right: 20,
        bottom: 20,
        left: 20,
        chinHeight: 0,
        outerRadius: 28,
        innerRadius: 14,
      };
    case 'laptop':
      return {
        top: 22,
        right: 14,
        bottom: 16,
        left: 14,
        chinHeight: 22,
        outerRadius: 18,
        innerRadius: 8,
      };
    case 'desktop':
      return {
        top: 14,
        right: 14,
        bottom: 14,
        left: 14,
        chinHeight: 28,
        outerRadius: 14,
        innerRadius: 6,
      };
  }
}

export function getTotalVisualSize(
  viewport: { width: number; height: number },
  frameStyle: FrameStyle,
  showFrames: boolean
): { width: number; height: number } {
  const chrome = getFrameChromeDimensions(frameStyle, showFrames);
  return {
    width: viewport.width + chrome.left + chrome.right,
    height: viewport.height + chrome.top + chrome.bottom + chrome.chinHeight,
  };
}
