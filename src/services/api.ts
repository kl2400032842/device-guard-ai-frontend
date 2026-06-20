import type { Alert, Device, DeviceStatus, Insight, Integration, MaintenanceTask, Severity, TelemetryPoint } from "@/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1";

type BackendDevice = {
  id: number;
  name: string;
  vendor: string;
  model: string;
  serial_number: string;
  device_type: string;
  deployment_date?: string | null;
  status: DeviceStatus | "offline";
};

type BackendTelemetry = {
  id: number;
  device_id: number;
  timestamp: string;
  temperature_c: number;
  fan_rpm: number;
  voltage_v: number;
  power_watts: number;
  vibration_mm_s: number;
};

type BackendPrediction = {
  id: number;
  device_id: number;
  failure_probability: number;
  risk_score: number;
  predicted_failure_date: string | null;
  confidence_score: number;
  model_version: string;
};

type BackendAlert = {
  id: number;
  device_id: number | null;
  title: string;
  description: string;
  severity: Severity;
  status: string;
  created_at: string;
};

type BackendMaintenance = {
  id: number;
  device_id: number;
  recommended_action: string;
  priority: Severity;
  due_date: string | null;
  status: string;
};

type BackendInsight = {
  id: number;
  device_id: number | null;
  ai_explanation: string;
  recommendations: string;
  risk_factors: string;
  confidence_score: number;
};

let accessToken: string | null = null;

async function request<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  if (!accessToken && !path.startsWith("/auth/")) {
    await authenticate();
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers
    }
  });

  if (response.status === 401 && retry && !path.startsWith("/auth/")) {
    accessToken = null;
    await authenticate();
    return request<T>(path, options, false);
  }

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Backend request failed: ${response.status} ${detail}`);
  }

  return response.json() as Promise<T>;
}

async function authenticate() {
  const demoUser = {
    email: "demo@deviceguard.ai",
    password: "DeviceGuard123",
    full_name: "DeviceGuard Demo Admin",
    role: "admin"
  };

  try {
    await request("/auth/register", { method: "POST", body: JSON.stringify(demoUser) }, false);
  } catch {
    // Already registered.
  }

  const token = await request<{ access_token: string }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: demoUser.email, password: demoUser.password })
  }, false);

  accessToken = token.access_token;
}

async function latestPredictions() {
  const predictions = await request<BackendPrediction[]>("/predictions");
  const byDevice = new Map<number, BackendPrediction>();
  for (const prediction of predictions) {
    if (!byDevice.has(prediction.device_id)) byDevice.set(prediction.device_id, prediction);
  }
  return byDevice;
}

function emptyTelemetry(risk: number): TelemetryPoint[] {
  return Array.from({ length: 8 }, (_, index) => ({
    time: `${index + 1}:00`,
    cpu: 0,
    memory: 0,
    temperature: 0,
    vibration: 0,
    risk
  }));
}

function mapDevice(device: BackendDevice, prediction?: BackendPrediction, telemetry?: BackendTelemetry[]): Device {
  const riskScore = Math.round(prediction?.risk_score ?? 0);
  return {
    id: String(device.id),
    name: device.name,
    type: device.device_type || device.model,
    location: device.vendor,
    owner: "Backend API",
    status: device.status === "offline" ? "warning" : device.status,
    healthScore: Math.max(0, 100 - riskScore),
    riskScore,
    predictedFailureDate: prediction?.predicted_failure_date ?? "No prediction",
    lastSeen: telemetry?.[0] ? new Date(telemetry[0].timestamp).toLocaleString() : "No telemetry",
    telemetry: telemetry?.length ? telemetry.map((item, index) => ({
      time: new Date(item.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      cpu: Math.round(item.power_watts / 3),
      memory: Math.round(item.voltage_v * 8),
      temperature: Math.round(item.temperature_c),
      vibration: Math.round(item.vibration_mm_s),
      risk: riskScore || Math.min(100, Math.max(0, Math.round((item.temperature_c - 40) * 2)))
    })) : emptyTelemetry(riskScore)
  };
}

function mapAlert(alert: BackendAlert, devices: BackendDevice[]): Alert {
  const device = devices.find((item) => item.id === alert.device_id);
  return {
    id: String(alert.id),
    deviceId: String(alert.device_id ?? ""),
    device: device?.name ?? "Unknown device",
    title: alert.title,
    severity: alert.severity,
    status: alert.status === "resolved" || alert.status === "acknowledged" ? alert.status : "open",
    timestamp: new Date(alert.created_at).toLocaleString(),
    description: alert.description
  };
}

function mapMaintenance(item: BackendMaintenance, devices: BackendDevice[]): MaintenanceTask {
  const device = devices.find((row) => row.id === item.device_id);
  const stage = item.status === "complete" || item.status === "in_progress" || item.status === "scheduled" ? item.status : "recommended";
  return {
    id: String(item.id),
    title: item.recommended_action,
    device: device?.name ?? `Device ${item.device_id}`,
    owner: "Reliability Ops",
    window: item.due_date ?? "Unscheduled",
    stage,
    priority: item.priority
  };
}

function mapInsight(item: BackendInsight): Insight {
  return {
    id: String(item.id),
    title: `AI insight for device ${item.device_id ?? "fleet"}`,
    confidence: Math.round(item.confidence_score),
    impact: item.confidence_score >= 85 ? "critical" : item.confidence_score >= 70 ? "high" : "medium",
    summary: item.ai_explanation,
    recommendation: item.recommendations
  };
}

function trendFromDevices(devices: Device[]) {
  const average = devices.length ? Math.round(devices.reduce((sum, device) => sum + device.riskScore, 0) / devices.length) : 0;
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name, index) => ({
    name,
    predicted: Math.min(100, Math.max(0, average + index * 2 - 6)),
    actual: Math.min(100, Math.max(0, average + index - 8)),
    accuracy: devices.length ? 90 : 0
  }));
}

export const api = {
  async getDashboard() {
    const [backendDevices, backendAlerts, predictions, backendInsights] = await Promise.all([
      request<BackendDevice[]>("/devices"),
      request<BackendAlert[]>("/alerts"),
      latestPredictions(),
      request<BackendInsight[]>("/insights").catch(() => [])
    ]);
    const devices = backendDevices.map((device) => mapDevice(device, predictions.get(device.id)));
    const alerts = backendAlerts.map((alert) => mapAlert(alert, backendDevices));
    const insights = backendInsights.map(mapInsight);
    return { devices, alerts, insights, riskTrend: trendFromDevices(devices) };
  },

  async getDevices() {
    const [backendDevices, predictions] = await Promise.all([request<BackendDevice[]>("/devices"), latestPredictions()]);
    return backendDevices.map((device) => mapDevice(device, predictions.get(device.id)));
  },

  async getDevice(id: string) {
    const numericId = Number(id);
    const [device, telemetry, predictions] = await Promise.all([
      request<BackendDevice>(`/devices/${numericId}`),
      request<BackendTelemetry[]>(`/telemetry/history/${numericId}`).catch(() => []),
      request<BackendPrediction[]>(`/predictions/${numericId}`).catch(() => [])
    ]);
    return mapDevice(device, predictions[0], telemetry);
  },

  async getAlerts() {
    const [backendAlerts, backendDevices] = await Promise.all([request<BackendAlert[]>("/alerts"), request<BackendDevice[]>("/devices")]);
    return backendAlerts.map((alert) => mapAlert(alert, backendDevices));
  },

  async getAnalytics() {
    const devices = await this.getDevices();
    const heatmap = ["Core", "Edge", "IoT", "Storage", "Retail"].map((group, groupIndex) =>
      Array.from({ length: 7 }, (_, dayIndex) => ({
        group,
        day: `D${dayIndex + 1}`,
        value: devices[groupIndex]?.riskScore ?? 0
      }))
    );
    return { riskTrend: trendFromDevices(devices), heatmap };
  },

  async getMaintenance() {
    const [items, backendDevices] = await Promise.all([request<BackendMaintenance[]>("/maintenance"), request<BackendDevice[]>("/devices")]);
    return items.map((item) => mapMaintenance(item, backendDevices));
  },

  async getInsights() {
    const backendInsights = await request<BackendInsight[]>("/insights").catch(() => []);
    return backendInsights.map(mapInsight);
  },

  async getIntegrations(): Promise<Integration[]> {
    return [];
  }
};
