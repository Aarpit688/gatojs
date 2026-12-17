import type { NextRequest } from "next/server";

export interface ProxyHooks {
  before?: (
    request: NextRequest,
  ) => Response | undefined | Promise<Response | undefined>;
  after?: (request: NextRequest, response: Response) => void | Promise<void>;
}

export function defineProxyHooks(hooks: ProxyHooks): ProxyHooks {
  return hooks;
}
