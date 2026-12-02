import {
  createDeletePickHandler,
  createListPicksHandler,
  createSavePicksHandler,
} from "@/lib/api/picks-handler";
import { getDb } from "@/lib/db/client";

export async function GET(): Promise<Response> {
  return createListPicksHandler(getDb())();
}

export async function POST(request: Request): Promise<Response> {
  return createSavePicksHandler(getDb())(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return createDeletePickHandler(getDb())(request);
}
