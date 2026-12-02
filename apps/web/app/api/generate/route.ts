import { createGenerateHandler } from "@/lib/api/generate-handler";
import { getDb } from "@/lib/db/client";

export async function POST(request: Request): Promise<Response> {
  return createGenerateHandler({ db: getDb() })(request);
}
