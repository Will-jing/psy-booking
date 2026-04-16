"use client";

import type { ApiResponse } from "@/lib/api-response";

export class ApiClientError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export interface ApiClientResult<T> {
  data: T;
  pagination?: ApiResponse["pagination"];
}

type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

interface RequestOptions extends Omit<RequestInit, "method" | "body" | "headers"> {
  headers?: HeadersInit;
}

function buildHeaders(headers?: HeadersInit, body?: unknown): Headers {
  const mergedHeaders = new Headers(headers);

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  if (!isFormData && !mergedHeaders.has("Content-Type")) {
    mergedHeaders.set("Content-Type", "application/json");
  }

  return mergedHeaders;
}

async function parseApiPayload<T>(response: Response): Promise<ApiResponse<T>> {
  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");

  if (!isJson) {
    const text = await response.text();
    throw new ApiClientError(text || "服务返回了非 JSON 响应", response.status);
  }

  return (await response.json()) as ApiResponse<T>;
}

async function request<T>(
  method: HttpMethod,
  url: string,
  body?: unknown,
  options?: RequestOptions,
): Promise<ApiClientResult<T>> {
  const headers = buildHeaders(options?.headers, body);
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const requestBody = body === undefined ? undefined : isFormData ? (body as BodyInit) : JSON.stringify(body);

  try {
    const response = await fetch(url, {
      ...options,
      method,
      credentials: "include",
      headers,
      body: requestBody,
    });

    const payload = await parseApiPayload<T>(response);
    if (!response.ok || !payload.success) {
      throw new ApiClientError(
        payload.error || "请求失败，请稍后重试",
        response.status,
        payload.code,
      );
    }

    return {
      data: payload.data as T,
      pagination: payload.pagination,
    };
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }

    throw new ApiClientError("网络异常，请检查连接后重试", 0);
  }
}

export function get<T>(url: string, options?: RequestOptions): Promise<ApiClientResult<T>> {
  return request<T>("GET", url, undefined, options);
}

export function post<T>(url: string, body?: unknown, options?: RequestOptions): Promise<ApiClientResult<T>> {
  return request<T>("POST", url, body, options);
}

export function put<T>(url: string, body?: unknown, options?: RequestOptions): Promise<ApiClientResult<T>> {
  return request<T>("PUT", url, body, options);
}

export function del<T>(url: string, options?: RequestOptions): Promise<ApiClientResult<T>> {
  return request<T>("DELETE", url, undefined, options);
}
