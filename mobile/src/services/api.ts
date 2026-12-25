import { AxiosError, AxiosRequestConfig, create } from "axios";
import { API_BASE } from "../config";
import { getIdToken } from "./firebase";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

const http = create({
  baseURL: API_BASE,
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

http.interceptors.request.use(async (config) => {
  try {
    const token = await getIdToken();
    if (token) {
      config.headers = config.headers ?? {};
      (config.headers as any).Authorization = `Bearer ${token}`;
    }
  } catch {
    // ignore
  }
  return config;
});

// H?m apiFetch: th?c hi?n "apiFetch" (xem tham s?, gi? tr? tr? v? v? t?c d?ng ph? trong th?n h?m).
export async function apiFetch<T>(path: string, options: { method?: AxiosRequestConfig["method"]; body?: unknown } = {}): Promise<T> {
  const { method = "GET", body } = options;
  try {
    const res = await http.request({ url: path, method, data: body });
    const json = res.data as any;
    if (json && typeof json === "object" && "success" in json) {
      if (json.success === false) {
        const code = json.error?.code ?? `HTTP_${res.status}`;
        const message = json.error?.message ?? "Lỗi máy chủ";
        throw new ApiError(res.status, code, message);
      }
      return (json.data !== undefined ? json.data : json) as T;
    }
    return json as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    const err = e as AxiosError<any>;
    if (!err.response) {
      throw new ApiError(0, "NETWORK_ERROR", `Không kết nối được máy chủ (${API_BASE}). Kiểm tra backend đang chạy, IP LAN trong extra.API_BASE_URL, và chạy lại với npx expo start -c.`);
    }
    const json = err.response.data;
    const code = json?.error?.code ?? `HTTP_${err.response.status}`;
    const message = json?.error?.message ?? "Lỗi máy chủ";
    throw new ApiError(err.response.status, code, message);
  }
}
