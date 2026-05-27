const API_BASE = process.env.EXPO_PUBLIC_BACKEND_URL + '/api';

async function request(method: string, path: string, body?: any) {
  const options: RequestInit = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (body) options.body = JSON.stringify(body);
  const res = await fetch(`${API_BASE}${path}`, options);
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`API ${res.status}: ${error}`);
  }
  return res.json();
}

export const api = {
  getProjects: () => request('GET', '/projects'),
  getProject: (id: string) => request('GET', `/projects/${id}`),
  createProject: (data: { name: string; description?: string }) => request('POST', '/projects', data),
  deleteProject: (id: string) => request('DELETE', `/projects/${id}`),
  uploadFloorPlan: (projectId: string, data: { floor_plan_base64: string; floor_plan_width: number; floor_plan_height: number }) =>
    request('PUT', `/projects/${projectId}/floor-plan`, data),
  getReadings: (projectId: string) => request('GET', `/projects/${projectId}/readings`),
  createReading: (projectId: string, data: any) => request('POST', `/projects/${projectId}/readings`, data),
  deleteReading: (id: string) => request('DELETE', `/readings/${id}`),
  getStats: (projectId: string) => request('GET', `/projects/${projectId}/stats`),
  exportPDF: (projectId: string) => request('GET', `/projects/${projectId}/export`),
  // Signal feed - for external sources (iOS Shortcuts, scripts, routers)
  postSignalFeed: (data: { rssi: number; ssid?: string; bssid?: string; source?: string }) =>
    request('POST', '/signal-feed', data),
  getSignalFeed: (limit = 60) => request('GET', `/signal-feed?limit=${limit}`),
};
