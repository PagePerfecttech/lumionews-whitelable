import { mock } from "bun:test";

export class MockHeaders {
  private map = new Map<string, string>();
  constructor(init?: Record<string, string> | Headers) {
    if (init instanceof Headers || init instanceof MockHeaders) {
      (init as any).forEach((v: string, k: string) => this.map.set(k.toLowerCase(), v));
    } else if (init) {
      for (const [k, v] of Object.entries(init)) {
        this.map.set(k.toLowerCase(), v);
      }
    }
  }
  get(key: string): string | null {
    return this.map.get(key.toLowerCase()) ?? null;
  }
  set(key: string, value: string) {
    this.map.set(key.toLowerCase(), value);
  }
  has(key: string): boolean {
    return this.map.has(key.toLowerCase());
  }
  forEach(cb: (v: string, k: string) => void) {
    this.map.forEach(cb);
  }
}

export class MockNextRequest {
  public url: string;
  public nextUrl: URL;
  public headers: MockHeaders;
  public method: string;
  public body: any;
  public cookies: {
    has: (name: string) => boolean;
    get: (name: string) => { name: string; value: string } | undefined;
  };

  constructor(url: string, init?: { method?: string; headers?: Record<string, string>; body?: any }) {
    this.url = url;
    this.nextUrl = new URL(url);
    this.headers = new MockHeaders(init?.headers);
    this.method = init?.method || "GET";
    this.body = init?.body;

    const cookieHeader = this.headers.get("cookie") || "";
    const parsedCookies = new Map<string, string>();
    cookieHeader.split(";").forEach((pair) => {
      const [k, v] = pair.trim().split("=");
      if (k) parsedCookies.set(k, v || "");
    });

    this.cookies = {
      has: (name: string) => parsedCookies.has(name),
      get: (name: string) => (parsedCookies.has(name) ? { name, value: parsedCookies.get(name)! } : undefined),
    };
  }

  async formData() {
    return new FormData();
  }

  async json() {
    return typeof this.body === "string" ? JSON.parse(this.body) : (this.body || {});
  }
}

export class MockNextResponse {
  public status: number;
  public headers: MockHeaders;
  public body: any;

  constructor(body?: any, init?: { status?: number; headers?: Record<string, string> | MockHeaders }) {
    this.status = init?.status ?? 200;
    this.headers = init?.headers instanceof MockHeaders ? init.headers : new MockHeaders(init?.headers as any);
    this.body = body;
  }

  async json() {
    return typeof this.body === "string" ? JSON.parse(this.body) : this.body;
  }

  static next(opts?: { request?: { headers?: MockHeaders } }) {
    const res = new MockNextResponse(null, { status: 200 });
    if (opts?.request?.headers) {
      opts.request.headers.forEach((v, k) => res.headers.set(k, v));
    }
    return res;
  }

  static redirect(url: string | URL, status = 307) {
    const res = new MockNextResponse(null, { status });
    res.headers.set("location", url.toString());
    return res;
  }

  static json(body: any, init?: { status?: number; headers?: Record<string, string> }) {
    const res = new MockNextResponse(body, init);
    res.headers.set("content-type", "application/json");
    return res;
  }
}

mock.module("next/server", () => ({
  NextRequest: MockNextRequest,
  NextResponse: MockNextResponse,
}));

mock.module("next-auth/jwt", () => ({
  getToken: async ({ req }: any) => {
    const raw = req?.cookies?.get?.("authjs.session-token")?.value
      || req?.cookies?.get?.("__Secure-authjs.session-token")?.value
      || req?.cookies?.get?.("next-auth.session-token")?.value
      || req?.cookies?.get?.("__Secure-next-auth.session-token")?.value;
    if (!raw) return null;
    if (raw.startsWith("role:")) {
      return { role: raw.split(":")[1], id: "mock-id-" + raw.split(":")[1] };
    }
    if (raw.startsWith("json:")) {
      try {
        return JSON.parse(decodeURIComponent(raw.slice(5)));
      } catch {
        return null;
      }
    }
    return null;
  },
}));

mock.module("@azure/storage-blob", () => ({
  BlobServiceClient: {
    fromConnectionString: () => ({
      getContainerClient: () => ({
        createIfNotExists: async () => {},
        getBlockBlobClient: () => ({
          uploadData: async () => {},
          url: "https://mock.blob.core.windows.net/uploads/mock.jpg",
        }),
      }),
    }),
  },
  StorageSharedKeyCredential: class {},
  generateBlobSASQueryParameters: () => ({ toString: () => "mock-sas" }),
  BlobSASPermissions: { parse: () => ({}) },
  SASProtocol: { Https: "https" },
}));

const sharpFn = () => ({
  metadata: async () => ({ width: 100, height: 100 }),
  resize: () => sharpFn(),
  webp: () => sharpFn(),
  toBuffer: async () => Buffer.from("mock-image"),
});

mock.module("sharp", () => ({
  default: sharpFn,
}));
