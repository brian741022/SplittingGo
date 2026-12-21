type Result = { data: unknown; error: { code?: string; message?: string; details?: string } | null };
type RpcHandler = (args: Record<string, unknown>) => Result | Promise<Result>;

/** 可設定回應的假 Supabase client，記錄每次 rpc 呼叫 */
export function createFakeDb() {
  const handlers = new Map<string, RpcHandler>();
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const tableCalls: Array<{ table: string; op: string; values?: unknown; filters: unknown[] }> = [];
  let tableResult: Result = { data: null, error: null };
  const storageCalls: Array<{ op: string; args: unknown[] }> = [];
  const uploaded = new Set<string>();
  let bucketResult: Result = { data: { id: "bill-images" }, error: null };

  const storage = {
    async getBucket(id: string) {
      storageCalls.push({ op: "getBucket", args: [id] });
      return bucketResult;
    },
    from(_bucket: string) {
      const record = (op: string, args: unknown[]) => storageCalls.push({ op, args });
      return {
        async createSignedUploadUrl(path: string) {
          record("createSignedUploadUrl", [path]);
          return { data: { path, signedUrl: `https://storage.test/upload/${path}?token=t`, token: "t" }, error: null };
        },
        async exists(path: string) {
          record("exists", [path]);
          return uploaded.has(path) ? { data: true, error: null } : { data: false, error: { status: 404 } };
        },
        async createSignedUrls(paths: string[], ttl: number) {
          record("createSignedUrls", [paths, ttl]);
          return { data: paths.map((path) => ({ path, signedUrl: `https://storage.test/sign/${path}`, error: null })), error: null };
        },
        async remove(paths: string[]) {
          record("remove", [paths]);
          return { data: [], error: null };
        },
      };
    },
  };

  const client = {
    storage,
    rpc(fn: string, args: Record<string, unknown>) {
      calls.push({ fn, args });
      const handler = handlers.get(fn);
      if (!handler) throw new Error(`unexpected rpc ${fn}`);
      return Promise.resolve(handler(args));
    },
    from(table: string) {
      const entry = { table, op: "", values: undefined as unknown, filters: [] as unknown[] };
      tableCalls.push(entry);
      const builder: Record<string, unknown> = {};
      for (const op of ["update", "insert", "upsert", "delete"]) {
        builder[op] = (values?: unknown) => {
          entry.op = op;
          entry.values = values;
          return builder;
        };
      }
      for (const f of ["eq", "select", "order", "limit"]) {
        builder[f] = (...args: unknown[]) => {
          entry.filters.push([f, ...args]);
          return builder;
        };
      }
      // 不呼叫 single() 直接 await 查詢時，回傳 tableResult
      builder.then = (resolve: (r: Result) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve(tableResult).then(resolve, reject);
      builder.single = () => Promise.resolve(tableResult);
      builder.maybeSingle = () => Promise.resolve(tableResult);
      return builder;
    },
  };

  return {
    client,
    calls,
    tableCalls,
    storageCalls,
    uploaded,
    on(fn: string, handler: RpcHandler | Result) {
      handlers.set(fn, typeof handler === "function" ? handler : () => handler);
    },
    setBucketResult(result: Result) {
      bucketResult = result;
    },
    setTableResult(result: Result) {
      tableResult = result;
    },
    reset() {
      handlers.clear();
      calls.length = 0;
      tableCalls.length = 0;
      tableResult = { data: null, error: null };
      storageCalls.length = 0;
      uploaded.clear();
      bucketResult = { data: { id: "bill-images" }, error: null };
    },
  };
}

export const fake = createFakeDb();

export const ok = (data: unknown): Result => ({ data, error: null });
export const dbError = (message: string, code = "P0001", details?: string): Result => ({
  data: null,
  error: { code, message, details },
});
