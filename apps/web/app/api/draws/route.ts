import { createDrawsHandler } from "@/lib/api/draws-handler";
import { getDb } from "@/lib/db/client";

export async function GET(request: Request): Promise<Response> {
  return createDrawsHandler(getDb())(request);
}
