type Result = { data: unknown; error: { code?: string; message?: string; details?: string } | null };
type RpcHandler = (args: Record<string, unknown>) => Result | Promise<Result>;

/** 可設定回應的假 Supabase client，記錄每次 rpc 呼叫 */
export function createFakeDb() {
  const handlers = new Map<string, RpcHandler>();
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const tableCalls: Array<{ table: string; op: string; values?: unknown; filters: unknown[] }> = [];
  let tableResult: Result = { data: null, error: null };

  const client = {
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
      builder.single = () => Promise.resolve(tableResult);
      builder.maybeSingle = () => Promise.resolve(tableResult);
      return builder;
    },
  };

  return {
    client,
    calls,
    tableCalls,
    on(fn: string, handler: RpcHandler | Result) {
      handlers.set(fn, typeof handler === "function" ? handler : () => handler);
    },
    setTableResult(result: Result) {
      tableResult = result;
    },
    reset() {
      handlers.clear();
      calls.length = 0;
      tableCalls.length = 0;
      tableResult = { data: null, error: null };
    },
  };
}

export const fake = createFakeDb();

export const ok = (data: unknown): Result => ({ data, error: null });
export const dbError = (message: string, code = "P0001", details?: string): Result => ({
  data: null,
  error: { code, message, details },
});
